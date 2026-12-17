import "server-only";
import { prisma } from "@/lib/db";
import {
  BloomFilter,
  extractPrefixTokens,
} from "@/lib/fast-lookup/bloom-filter";
import { ShardedLRUCache } from "@/lib/fast-lookup/sharded-cache";

export interface DoctorSearchHit {
  id: string;
  name: string;
  specialty: string;
  clinic: string;
  clinicSlug: string | null;
  doctorSlug: string | null;
  badge: string | null;
}

interface RegistryIndexState {
  clinicSlugBloom: BloomFilter;
  doctorSlugBloom: BloomFilter;
  searchTokenBloom: BloomFilter;
  expiresAt: number;
}

const REGISTRY_TTL_MS = 5 * 60 * 1000;
const SEARCH_RESULT_TTL_MS = 30 * 1000;
const SLUG_CACHE_TTL_MS = 2 * 60 * 1000;

const globalRegistry = globalThis as unknown as {
  __cliniqSearchRegistry?: RegistryIndexState | null;
  __cliniqRegistryBuildPromise?: Promise<RegistryIndexState> | null;
  __cliniqSearchCache?: ShardedLRUCache<DoctorSearchHit[]>;
  __cliniqSlugCache?: ShardedLRUCache<boolean>;
};

const searchCache =
  globalRegistry.__cliniqSearchCache ??
  new ShardedLRUCache<DoctorSearchHit[]>({ shardCount: 32, maxEntries: 4096 });
globalRegistry.__cliniqSearchCache = searchCache;

const slugTakenCache =
  globalRegistry.__cliniqSlugCache ??
  new ShardedLRUCache<boolean>({ shardCount: 32, maxEntries: 8192 });
globalRegistry.__cliniqSlugCache = slugTakenCache;

async function rebuildRegistryIndex(): Promise<RegistryIndexState> {
  const [clinics, doctors] = await Promise.all([
    prisma.clinic.findMany({
      where: { deletedAt: null },
      select: { slug: true, name: true, city: true, isPubliclyListed: true },
    }),
    prisma.doctorProfile.findMany({
      where: { deletedAt: null },
      select: {
        slug: true,
        displayName: true,
        specialty: true,
        isAcceptingBookings: true,
      },
    }),
  ]);

  const clinicSlugBloom = new BloomFilter({
    expectedItems: Math.max(512, clinics.length * 4),
    falsePositiveRate: 0.0005,
  });
  const doctorSlugBloom = new BloomFilter({
    expectedItems: Math.max(512, doctors.length * 4),
    falsePositiveRate: 0.0005,
  });
  const searchTokenBloom = new BloomFilter({
    expectedItems: Math.max(4096, (clinics.length + doctors.length) * 32),
    falsePositiveRate: 0.001,
  });

  for (const c of clinics) {
    clinicSlugBloom.add(c.slug);
    if (c.isPubliclyListed) {
      searchTokenBloom.addMany(extractPrefixTokens(c.name));
      if (c.city) searchTokenBloom.addMany(extractPrefixTokens(c.city));
    }
  }

  for (const d of doctors) {
    doctorSlugBloom.add(d.slug);
    if (d.isAcceptingBookings) {
      searchTokenBloom.addMany(extractPrefixTokens(d.displayName));
      searchTokenBloom.addMany(extractPrefixTokens(d.specialty));
    }
  }

  const nextState: RegistryIndexState = {
    clinicSlugBloom,
    doctorSlugBloom,
    searchTokenBloom,
    expiresAt: Date.now() + REGISTRY_TTL_MS,
  };
  globalRegistry.__cliniqSearchRegistry = nextState;
  return nextState;
}

async function ensureRegistryIndex(): Promise<RegistryIndexState> {
  const existing = globalRegistry.__cliniqSearchRegistry;
  if (existing && existing.expiresAt > Date.now()) {
    return existing;
  }
  if (globalRegistry.__cliniqRegistryBuildPromise) {
    return globalRegistry.__cliniqRegistryBuildPromise;
  }
  const promise = rebuildRegistryIndex().finally(() => {
    globalRegistry.__cliniqRegistryBuildPromise = null;
  });
  globalRegistry.__cliniqRegistryBuildPromise = promise;
  return promise;
}

/**
 * Checks clinic slug availability at sub-millisecond speed:
 * 1. Bloom Filter check -> guaranteed false means 100% available without hitting DB.
 * 2. Sharded LRU Cache -> serves repeated checks from RAM.
 * 3. Singleflight DB verify -> resolves Bloom false positives cleanly.
 */
export async function checkClinicSlugFast(rawSlug: string): Promise<{
  slug: string;
  available: boolean;
  source: "bloom" | "cache" | "db";
}> {
  const slug = rawSlug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  if (slug.length < 2) {
    return { slug, available: false, source: "cache" };
  }

  const cached = slugTakenCache.get(slug);
  if (cached.found) {
    return { slug, available: !cached.value, source: "cache" };
  }

  const registry = await ensureRegistryIndex();
  if (!registry.clinicSlugBloom.mightContain(slug)) {
    // Guaranteed unused in database -> zero Postgres round-trip!
    slugTakenCache.set(slug, false, 30_000);
    return { slug, available: true, source: "bloom" };
  }

  const taken = await slugTakenCache.getOrLoad(
    slug,
    async () => {
      const existing = await prisma.clinic.findUnique({
        where: { slug },
        select: { id: true },
      });
      return Boolean(existing);
    },
    SLUG_CACHE_TTL_MS
  );

  return { slug, available: !taken, source: "db" };
}

/**
 * Synchronizes newly onboarded clinics/doctors into Bloom + sharded caches in 0ms.
 */
export function registerClinicInFastLookup(params: {
  clinicSlug: string;
  clinicName: string;
  city?: string | null;
  doctorSlug?: string | null;
  doctorName?: string | null;
  specialty?: string | null;
}): void {
  slugTakenCache.set(params.clinicSlug.toLowerCase(), true, SLUG_CACHE_TTL_MS);

  const reg = globalRegistry.__cliniqSearchRegistry;
  if (reg) {
    reg.clinicSlugBloom.add(params.clinicSlug);
    reg.searchTokenBloom.addMany(extractPrefixTokens(params.clinicName));
    if (params.city) reg.searchTokenBloom.addMany(extractPrefixTokens(params.city));
    if (params.doctorSlug) reg.doctorSlugBloom.add(params.doctorSlug);
    if (params.doctorName) reg.searchTokenBloom.addMany(extractPrefixTokens(params.doctorName));
    if (params.specialty) reg.searchTokenBloom.addMany(extractPrefixTokens(params.specialty));
  }
  searchCache.clear();
}

export async function getSponsoredPlacementsFast(): Promise<DoctorSearchHit[]> {
  return searchCache.getOrLoad(
    "__sponsored__",
    async () => {
      const now = new Date();
      const sponsored = await prisma.sponsoredPlacement.findMany({
        where: {
          isActive: true,
          startsAt: { lte: now },
          endsAt: { gte: now },
          clinic: { deletedAt: null, isPubliclyListed: true },
        },
        orderBy: [{ priorityWeight: "desc" }, { createdAt: "desc" }],
        take: 5,
        select: {
          id: true,
          headline: true,
          subtitle: true,
          badgeLabel: true,
          clinic: { select: { name: true, slug: true, city: true } },
          doctor: { select: { displayName: true, specialty: true, slug: true } },
        },
      });

      return sponsored.map((item) => ({
        id: item.id,
        name: item.doctor?.displayName ?? item.headline,
        specialty: item.doctor?.specialty ?? item.subtitle ?? "Featured Clinic",
        clinic: item.clinic.city
          ? `${item.clinic.name}, ${item.clinic.city}`
          : item.clinic.name,
        clinicSlug: item.clinic.slug,
        doctorSlug: item.doctor?.slug ?? null,
        badge: item.badgeLabel,
      }));
    },
    SEARCH_RESULT_TTL_MS
  );
}

/**
 * Multi-tier Global Doctor/Clinic Search:
 * Sharded LRU Cache -> Prefix Bloom Filter -> Singleflight Postgres Query.
 */
export async function searchDoctorsFast(
  rawQuery: string
): Promise<{ results: DoctorSearchHit[]; tier: "cache" | "bloom-miss" | "db" }> {
  const q = rawQuery.trim().toLowerCase().slice(0, 80);
  if (!q) {
    const sponsored = await getSponsoredPlacementsFast();
    return { results: sponsored, tier: "cache" };
  }

  const cacheKey = `q:${q}`;
  const cached = searchCache.get(cacheKey);
  if (cached.found) {
    return { results: cached.value, tier: "cache" };
  }

  const queryTokens = q
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2);
  if (queryTokens.length > 0) {
    const registry = await ensureRegistryIndex();
    const anyTokenMatches = queryTokens.some((tok) =>
      registry.searchTokenBloom.mightContain(tok.slice(0, 18))
    );
    if (!anyTokenMatches) {
      // Negative cache + Bloom miss avoids hitting Supabase completely on bogus searches.
      searchCache.set(cacheKey, [], 15_000);
      return { results: [], tier: "bloom-miss" };
    }
  }

  const results = await searchCache.getOrLoad(
    cacheKey,
    async () => {
      const doctors = await prisma.doctorProfile.findMany({
        where: {
          deletedAt: null,
          isAcceptingBookings: true,
          clinicAssignments: {
            some: {
              isActive: true,
              clinic: { isPubliclyListed: true, deletedAt: null },
            },
          },
          OR: [
            { displayName: { contains: q, mode: "insensitive" } },
            { specialty: { contains: q, mode: "insensitive" } },
            {
              clinicAssignments: {
                some: {
                  isActive: true,
                  clinic: {
                    OR: [
                      { name: { contains: q, mode: "insensitive" } },
                      { city: { contains: q, mode: "insensitive" } },
                    ],
                  },
                },
              },
            },
          ],
        },
        take: 12,
        orderBy: [{ googleRating: "desc" }, { displayName: "asc" }],
        select: {
          id: true,
          slug: true,
          displayName: true,
          qualifications: true,
          specialty: true,
          googleRating: true,
          clinicAssignments: {
            where: { isActive: true, clinic: { deletedAt: null } },
            orderBy: { isPrimaryClinic: "desc" },
            take: 1,
            select: {
              clinic: { select: { name: true, slug: true, city: true } },
            },
          },
        },
      });

      return doctors.map((doc) => {
        const clinic = doc.clinicAssignments[0]?.clinic;
        return {
          id: doc.id,
          name: doc.qualifications
            ? `${doc.displayName}, ${doc.qualifications}`
            : doc.displayName,
          specialty: doc.specialty,
          clinic: clinic
            ? clinic.city
              ? `${clinic.name}, ${clinic.city}`
              : clinic.name
            : "Cliniq Clinic",
          clinicSlug: clinic?.slug ?? null,
          doctorSlug: doc.slug,
          badge: doc.googleRating ? `${doc.googleRating.toFixed(1)}★` : null,
        };
      });
    },
    SEARCH_RESULT_TTL_MS
  );

  return { results, tier: "db" };
}
