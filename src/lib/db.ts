import "server-only";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __cliniqPrisma?: PrismaClient;
};

/**
 * PgBouncer-compatible Prisma client singleton safe across Next.js hot reloads.
 */
export const prisma: PrismaClient =
  globalForPrisma.__cliniqPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__cliniqPrisma = prisma;
}
