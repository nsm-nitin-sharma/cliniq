import type { DefaultSession } from "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      globalRole: "USER" | "SUPER_ADMIN";
      tokenVersion: number;
    } & DefaultSession["user"];
  }

  interface User {
    globalRole?: "USER" | "SUPER_ADMIN";
    tokenVersion?: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    globalRole?: "USER" | "SUPER_ADMIN";
    tokenVersion?: number;
  }
}
