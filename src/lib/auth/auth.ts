import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { db } from "@/db";
import { authTables, profiles } from "@/db/schema";
import { appBaseUrl } from "./base-url";
import { emailConfigured, sendPasswordResetEmail } from "./email";
import { createAdminNotification } from "@/lib/data/notifications";

/**
 * Better Auth : la connexion tourne DANS l'application (aucun service externe).
 *  - e-mail + mot de passe, et « Continuer avec Google » (si configuré) ;
 *  - 2FA Google Authenticator (TOTP), exigée pour l'administration ;
 *  - limitation des tentatives stockée dans Neon (fiable sur Vercel).
 * Tous les secrets restent côté serveur.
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
          clientId: process.env.GOOGLE_CLIENT_ID as string,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
          prompt: "select_account",
        },
      }
    : {},

  /**
   * Session glissante : 30 jours d'INACTIVITÉ maximum.
   * Tant que l'utilisateur revient, la session (base) ET le cookie (navigateur)
   * sont prolongés de 30 jours, au plus une fois par jour, par
   * GET /api/auth/get-session (src/components/auth/session-keepalive.tsx).
   * Les pages serveur lisent la session sans la prolonger (disableRefresh,
   * src/lib/auth/session.ts) : un composant serveur ne peut pas réécrire le
   * cookie, la base et le cookie divergeraient.
   */
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    additionalFields: {
      // Écrit uniquement par le serveur (src/lib/auth/mfa.ts), jamais saisi par le client.
      mfaVerifiedAt: { type: "date", required: false, input: false },
    },
  },

  // Profil applicatif créé dès l'inscription (e-mail ou Google).
  databaseHooks: {
    user: {
      create: {
        after: async (created) => {
          await db.insert(profiles).values({ userId: created.id }).onConflictDoNothing();
          try {
            await createAdminNotification({
              type: "user_created",
              title: "Nouveau client inscrit",
              body: `${created.name || "Utilisateur"} (${created.email || "sans email"}) vient de créer un compte.`,
              href: "/admin/utilisateurs",
              metadata: { userId: created.id, email: created.email ?? null, name: created.name ?? null },
            });
          } catch {
            /* ne pas bloquer l'inscription */
          }
        },
      },
    },
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 3600, max: 10 },
      "/request-password-reset": { window: 3600, max: 5 },
      "/reset-password": { window: 600, max: 10 },
      "/sign-in/social": { window: 60, max: 10 },
    },
  },

  // Les échecs de retour OAuth (Google) reviennent sur notre page de connexion,
  // qui traduit le code d'erreur en message français.
  onAPIError: { errorURL: "/connexion" },

  plugins: [
    twoFactor({
      issuer: "FACTURE PRO",
      // Un admin connecté uniquement avec Google peut s'enrôler. Sans risque :
      // /two-factor/* est fermé côté navigateur (route.ts) et l'action serveur
      // refuse tout ré-enrôlement d'une 2FA déjà active.
      allowPasswordless: true,
      accountLockout: { enabled: true, maxFailedAttempts: 5, durationSeconds: 15 * 60 },
    }),
    nextCookies(), // doit rester le dernier plugin
  ],
});

export function googleEnabled(): boolean {
  return googleConfigured;
}

export function passwordResetEnabled(): boolean {
  return emailConfigured();
}
