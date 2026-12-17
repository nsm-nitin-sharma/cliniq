import "server-only";
import type { Prisma } from "@prisma/client";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { hashIp } from "@/lib/crypto";

interface RateBucket {
  count: number;
  resetAt: number;
}

const RATE_STORE_LIMIT = 10_000;
const rateBuckets = new Map<string, RateBucket>();

/**
 * Sliding fixed-window rate limiter keyed per route + caller fingerprint.
 */
export function checkRateLimit(options: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = rateBuckets.get(options.key);

  if (!existing || existing.resetAt <= now) {
    if (rateBuckets.size >= RATE_STORE_LIMIT) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.resetAt <= now) rateBuckets.delete(k);
      }
      if (rateBuckets.size >= RATE_STORE_LIMIT) {
        rateBuckets.clear();
      }
    }
    const fresh: RateBucket = { count: 1, resetAt: now + options.windowMs };
    rateBuckets.set(options.key, fresh);
    return { allowed: true, remaining: options.limit - 1, resetAt: fresh.resetAt };
  }

  if (existing.count >= options.limit) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, options.limit - existing.count),
    resetAt: existing.resetAt,
  };
}

/**
 * Derives a hashed client IP and short user agent from Next.js request headers.
 */
export async function getRequestContextMeta(): Promise<{
  ipHash: string | null;
  userAgent: string | null;
}> {
  const hdrs = await headers();
  const forwarded = hdrs.get("x-forwarded-for");
  const rawIp =
    forwarded?.split(",")[0]?.trim() ||
    hdrs.get("x-real-ip")?.trim() ||
    "unknown";
  const ua = hdrs.get("user-agent")?.slice(0, 240) ?? null;

  let ipHash: string | null = null;
  try {
    ipHash = rawIp === "unknown" ? null : hashIp(rawIp);
  } catch {
    ipHash = null;
  }
  return { ipHash, userAgent: ua };
}

/**
 * Appends an immutable audit entry for security, clinical, and billing operations.
 */
export async function recordAuditLog(params: {
  clinicId?: string | null;
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  details?: Prisma.InputJsonValue;
}): Promise<void> {
  try {
    const meta = await getRequestContextMeta();
    await prisma.auditLog.create({
      data: {
        clinicId: params.clinicId ?? null,
        actorUserId: params.actorUserId ?? null,
        action: params.action,
        resourceType: params.resourceType,
        resourceId: params.resourceId ?? null,
        ipHash: meta.ipHash,
        userAgent: meta.userAgent,
        details: params.details,
      },
    });
  } catch (err) {
    // Audit persistence should log server-side diagnostics without leaking PHI/secrets.
    console.error("[audit_log] write failed:", err instanceof Error ? err.message : "unknown");
  }
}
