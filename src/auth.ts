import "server-only";
import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import type { Adapter } from "next-auth/adapters";
import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/db";
import { getServerEnv } from "@/lib/env";

// Ensure server secrets are validated when auth initializes on Node runtime.
const serverEnv = getServerEnv();

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  secret: serverEnv.AUTH_SECRET,
  adapter: PrismaAdapter(prisma) as Adapter,
  events: {
    async signIn({ user }) {
      if (!user.id) return;
      try {
        await prisma.$transaction(async (tx) => {
          const existingProfile = await tx.patientProfile.findUnique({
            where: { userId: user.id },
            select: { id: true },
          });
          if (!existingProfile && user.name) {
            await tx.patientProfile.create({
              data: {
                userId: user.id,
                fullName: user.name,
                email: user.email ?? null,
              },
            });
          }
          await tx.auditLog.create({
            data: {
              actorUserId: user.id,
              action: "AUTH_GOOGLE_SIGN_IN",
              resourceType: "User",
              resourceId: user.id,
            },
          });
        });
      } catch (err) {
        console.error(
          "[auth] post-signin profile/audit sync failed:",
          err instanceof Error ? err.message : "unknown"
        );
      }
    },
  },
});
