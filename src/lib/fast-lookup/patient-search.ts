import "server-only";
import { decryptPhi, hashPhone } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import type { PatientSummaryDTO } from "@/lib/doctor-types";
import {
  BloomFilter,
  extractPrefixTokens,
} from "@/lib/fast-lookup/bloom-filter";
import { ShardedLRUCache } from "@/lib/fast-lookup/sharded-cache";

interface IndexedClinicPatients {
  bloom: BloomFilter;
  patients: PatientSummaryDTO[];
  searchTokens: string[];
  phoneHashes: Array<string | null>;
}

const globalForPatientIndex = globalThis as unknown as {
  __cliniqClinicPatientIndex?: ShardedLRUCache<IndexedClinicPatients>;
};

const clinicPatientIndexCache =
  globalForPatientIndex.__cliniqClinicPatientIndex ??
  new ShardedLRUCache<IndexedClinicPatients>({ shardCount: 16, maxEntries: 512 });
if (!globalForPatientIndex.__cliniqClinicPatientIndex) {
  globalForPatientIndex.__cliniqClinicPatientIndex = clinicPatientIndexCache;
}

function safeDecryptPhoneMask(phoneEnc: string | null): string | null {
  if (!phoneEnc) return null;
  try {
    const raw = decryptPhi(phoneEnc);
    if (raw.length <= 4) return raw;
    return `•••• ${raw.slice(-4)}`;
  } catch {
    return null;
  }
}

function computeAgeYears(dob: Date | null): number | null {
  if (!dob) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

async function loadClinicPatientIndex(
  clinicId: string
): Promise<IndexedClinicPatients> {
  const rows = await prisma.clinicPatient.findMany({
    where: { clinicId, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    take: 5000,
    select: {
      id: true,
      patientCode: true,
      fullName: true,
      email: true,
      phoneHash: true,
      phoneEncrypted: true,
      dateOfBirth: true,
      sex: true,
      bloodGroup: true,
      allergies: true,
      chronicConditions: true,
      pastSurgeries: true,
      updatedAt: true,
    },
  });

  const bloom = new BloomFilter({
    expectedItems: Math.max(512, rows.length * 10),
    falsePositiveRate: 0.001,
  });
  const patients: PatientSummaryDTO[] = [];
  const searchTokens: string[] = [];
  const phoneHashes: Array<string | null> = [];

  for (const row of rows) {
    const masked = safeDecryptPhoneMask(row.phoneEncrypted);
    const last4 = masked ? masked.slice(-4) : "";
    const dto: PatientSummaryDTO = {
      id: row.id,
      patientCode: row.patientCode,
      fullName: row.fullName,
      email: row.email,
      phoneMasked: masked,
      sex: row.sex,
      bloodGroup: row.bloodGroup,
      ageYears: computeAgeYears(row.dateOfBirth),
      dateOfBirth: row.dateOfBirth
        ? row.dateOfBirth.toISOString().slice(0, 10)
        : null,
      allergies: row.allergies,
      chronicConditions: row.chronicConditions,
      pastSurgeries: row.pastSurgeries,
      lastVisitAt: row.updatedAt.toISOString(),
    };

    const searchable = [
      row.fullName,
      row.patientCode ?? "",
      row.email ?? "",
      last4,
      row.bloodGroup ?? "",
      ...row.allergies,
      ...row.chronicConditions,
    ]
      .join(" ")
      .toLowerCase();

    bloom.addMany(extractPrefixTokens(searchable));
    if (row.phoneHash) bloom.add(row.phoneHash);

    patients.push(dto);
    searchTokens.push(searchable);
    phoneHashes.push(row.phoneHash);
  }

  return { bloom, patients, searchTokens, phoneHashes };
}

export function invalidateClinicPatientIndex(clinicId: string): void {
  clinicPatientIndexCache.delete(`patients:${clinicId}`);
}

export async function searchClinicPatientsFast(params: {
  clinicId: string;
  query: string;
  limit?: number;
}): Promise<{
  items: PatientSummaryDTO[];
  bloomRejected: boolean;
  totalIndexed: number;
}> {
  const index = await clinicPatientIndexCache.getOrLoad(
    `patients:${params.clinicId}`,
    () => loadClinicPatientIndex(params.clinicId),
    3 * 60 * 1000
  );

  const q = params.query.trim().toLowerCase();
  const limit = Math.min(50, Math.max(1, params.limit ?? 25));

  if (!q) {
    return {
      items: index.patients.slice(0, limit),
      bloomRejected: false,
      totalIndexed: index.patients.length,
    };
  }

  const normalizedDigits = q.replace(/\D/g, "");
  let queryPhoneHash: string | null = null;
  if (normalizedDigits.length >= 10) {
    queryPhoneHash = hashPhone(q);
  }

  if (q.length >= 2) {
    const queryWords = q.split(/\s+/).filter((w) => w.length >= 2);
    const phoneMatchPossible = queryPhoneHash
      ? index.bloom.mightContain(queryPhoneHash)
      : false;
    if (
      !phoneMatchPossible &&
      queryWords.length > 0 &&
      queryWords.some((word) => !index.bloom.mightContain(word.slice(0, 18)))
    ) {
      return {
        items: [],
        bloomRejected: true,
        totalIndexed: index.patients.length,
      };
    }
  }

  const results: PatientSummaryDTO[] = [];
  for (let i = 0; i < index.patients.length; i++) {
    const tokenString = index.searchTokens[i];
    const hashMatch =
      queryPhoneHash !== null && index.phoneHashes[i] === queryPhoneHash;
    if (hashMatch || tokenString.includes(q)) {
      results.push(index.patients[i]);
      if (results.length >= limit) break;
    }
  }

  return {
    items: results,
    bloomRejected: false,
    totalIndexed: index.patients.length,
  };
}
