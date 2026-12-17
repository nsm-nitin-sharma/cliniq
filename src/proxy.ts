import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

const PROTECTED_PREFIXES = [
  "/app",
  "/onboarding",
  "/dashboard",
  "/staff",
  "/profile",
  "/bookings",
  "/admin",
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export const proxy = auth((req) => {
  const { pathname, search } = req.nextUrl;

  if (isProtectedPath(pathname) && !req.auth?.user) {
    const signInUrl = new URL("/signin", req.url);
    signInUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}) as unknown as (request: NextRequest) => ReturnType<typeof NextResponse.next>;

export const config = {
  matcher: [
    "/((?!api/auth|_next/static|_next/image|favicon.ico|icon.png|manifest.webmanifest|sw.js|brand/|icons/|mascot/).*)",
  ],
};
