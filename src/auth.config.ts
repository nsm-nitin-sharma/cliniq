import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

const isProd = process.env.NODE_ENV === "production";

export const authConfig = {
  trustHost: true,
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      authorization: {
        params: {
          prompt: "select_account",
        },
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/signin",
    error: "/signin",
  },
  cookies: {
    sessionToken: {
      name: isProd ? "__Secure-cliniq.session-token" : "cliniq.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isProd,
      },
    },
  },
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.globalRole = user.globalRole ?? "USER";
        token.tokenVersion = user.tokenVersion ?? 1;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.globalRole = token.globalRole ?? "USER";
        session.user.tokenVersion = token.tokenVersion ?? 1;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
