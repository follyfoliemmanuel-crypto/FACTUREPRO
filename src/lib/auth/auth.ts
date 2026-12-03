import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { headers } from "next/headers";
import { db } from "@/db";
import { authTables } from "@/db/schema";
import { appBaseUrl } from "./base-url";
import { emailConfigured, sendPasswordResetEmail } from "./email";

/**
 * Better Auth : la connexion tourne DANS l'application (aucun service externe).
 *  - e-mail + mot de passe, et « Continuer avec Google » ;
 *  - 2FA Google Authenticator (TOTP) — exigée pour l'administration ;
 *  - limitation de débit stockée dans Neon (fiable sur Vercel, multi-instances).
 * Les secrets restent côté serveur (aucune variable NEXT_PUBLIC_).
 */
const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const auth = betterAuth({
  appName: "FACTURE PRO",
  baseURL: appBaseUrl(),
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema: authTables }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    autoSignIn: true,
    resetPasswordTokenExpiresIn: 15 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: emailConfigured()
      ? async ({ user, url }) => {
          await sendPasswordResetEmail(user.email, url);
        }
      : undefined,
  },

  socialProviders: googleConfigured
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          prompt: "select_account",
        },
      }
    : {},

  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 jours
    updateAge: 60 * 60 * 24, // prolongée au plus une fois par jour
    additionalFields: {
      // Écrit uniquement par le serveur (src/lib/auth/mfa.ts), jamais saisi par le client.
      mfaVerifiedAt: { type: "date", required: false, input: false },
    },
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/social": { window: 60, max: 10 },
      "/get-session": false,
    },
  },

  plugins: [
    twoFactor({
      issuer: "FACTURE PRO",
      // Un admin connecté uniquement avec Google (sans mot de passe) peut s'enrôler.
      // Sans risque : /two-factor/* est fermé côté HTTP (route.ts) et l'action
      // serveur refuse tout ré-enrôlement d'une 2FA déjà active.
      allowPasswordless: true,
      accountLockout: { enabled: true, maxFailedAttempts: 5, durationSeconds: 15 * 60 },
    }),
    nextCookies(), // doit rester le dernier plugin
  ],
});

export type AuthSession = typeof auth.$Infer.Session;

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  /** Identifiant de session (jamais le jeton). */
  sessionId: string;
  twoFactorEnabled: boolean;
  /** Dernier code TOTP validé sur CETTE session (null si jamais). */
  mfaVerifiedAt: Date | null;
}

/** Utilisateur de la session courante (cookie vérifié en base par Better Auth), ou null. */
export async function readSessionUser(): Promise<SessionUser | null> {
  const data = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  if (!data?.user || !data.session) return null;
  const s = data.session as typeof data.session & { mfaVerifiedAt?: Date | string | null };
  const u = data.user as typeof data.user & { twoFactorEnabled?: boolean | null };
  return {
    id: u.id,
    email: u.email,
    name: u.name || null,
    sessionId: s.id,
    twoFactorEnabled: u.twoFactorEnabled === true,
    mfaVerifiedAt: s.mfaVerifiedAt ? new Date(s.mfaVerifiedAt) : null,
  };
}

export function googleEnabled(): boolean {
  return googleConfigured;
}

export function passwordResetEnabled(): boolean {
  return emailConfigured();
}
