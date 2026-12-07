import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isOpenAuthEndpoint } from "../src/lib/auth/http-allowlist";
import { adminMfaStep, normalizeTotpCode, ADMIN_MFA_HOURS } from "../src/lib/auth/mfa-rules";
import { appBaseUrl } from "../src/lib/auth/base-url";
import { authErrorInfo, isCredentialError } from "../src/lib/security/request-info";

describe("API Better Auth : liste blanche HTTP", () => {
  it("ouvre session, connexion/inscription e-mail, Google, déconnexion et réinitialisation", () => {
    assert.equal(isOpenAuthEndpoint("GET", "/api/auth/get-session"), true);
    assert.equal(isOpenAuthEndpoint("POST", "/api/auth/sign-in/email"), true);
    assert.equal(isOpenAuthEndpoint("POST", "/api/auth/sign-up/email"), true);
    assert.equal(isOpenAuthEndpoint("POST", "/api/auth/request-password-reset"), true);
    assert.equal(isOpenAuthEndpoint("POST", "/api/auth/reset-password"), true);
    assert.equal(isOpenAuthEndpoint("POST", "/api/auth/sign-in/social"), true);
    assert.equal(isOpenAuthEndpoint("GET", "/api/auth/callback/google"), true);
    assert.equal(isOpenAuthEndpoint("POST", "/api/auth/sign-out"), true);
    assert.equal(isOpenAuthEndpoint("GET", "/api/auth/reset-password/AbCdEf123456789"), true);
  });

  it("ferme changement de mot de passe/e-mail, sessions, suppression et 2FA (actions serveur obligatoires)", () => {
    for (const [m, p] of [
      ["POST", "change-password"], ["POST", "change-email"],
      ["POST", "update-user"], ["POST", "delete-user"], ["POST", "two-factor/enable"],
      ["POST", "two-factor/disable"], ["POST", "two-factor/verify-totp"], ["POST", "two-factor/verify-backup-code"],
      ["GET", "list-sessions"], ["POST", "revoke-sessions"], ["GET", "sign-in/social"], ["POST", "get-session"],
      ["POST", "callback/google"], ["GET", "callback/github"],
    ] as const) {
      assert.equal(isOpenAuthEndpoint(m, `/api/auth/${p}`), false, `${m} ${p} devrait être fermé`);
    }
  });

  it("résiste aux variantes de chemin", () => {
    assert.equal(isOpenAuthEndpoint("GET", "/api/auth/get-session/"), true);
    assert.equal(isOpenAuthEndpoint("POST", "/api/auth//sign-in/email"), false);
    assert.equal(isOpenAuthEndpoint("POST", "/api/auth/sign-in/social/../email"), false);
    assert.equal(isOpenAuthEndpoint("GET", "/api/authx/get-session"), false);
    assert.equal(isOpenAuthEndpoint("GET", "/api/auth/reset-password/../../x"), false);
    assert.equal(isOpenAuthEndpoint("DELETE", "/api/auth/sign-out"), false);
  });
});

describe("2FA administrateur", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);

  it("sans 2FA → configurer ; 2FA sans code sur cette session → vérifier", () => {
    assert.equal(adminMfaStep({ twoFactorEnabled: false, mfaVerifiedAt: hoursAgo(1) }, now), "configurer");
    assert.equal(adminMfaStep({ twoFactorEnabled: true, mfaVerifiedAt: null }, now), "verifier");
  });

  it(`code validé il y a moins de ${ADMIN_MFA_HOURS} h → accès ; au-delà → nouveau code`, () => {
    assert.equal(adminMfaStep({ twoFactorEnabled: true, mfaVerifiedAt: hoursAgo(11.9) }, now), "ok");
    assert.equal(adminMfaStep({ twoFactorEnabled: true, mfaVerifiedAt: hoursAgo(12) }, now), "verifier");
    assert.equal(adminMfaStep({ twoFactorEnabled: true, mfaVerifiedAt: new Date(now.getTime() + 60_000) }, now), "verifier");
    assert.equal(adminMfaStep({ twoFactorEnabled: true, mfaVerifiedAt: new Date("invalide") }, now), "verifier");
  });

  it("code saisi : 6 chiffres, espaces tolérés", () => {
    assert.equal(normalizeTotpCode("123 456"), "123456");
    assert.equal(normalizeTotpCode(" 654321 "), "654321");
    for (const bad of ["12345", "1234567", "12a456", "", null, undefined]) assert.equal(normalizeTotpCode(bad), null);
  });
});

describe("URL publique (retour Google, liens e-mail)", () => {
  it("priorité : BETTER_AUTH_URL, APP_URL, domaine de production Vercel, prévisualisation, localhost", () => {
    assert.equal(appBaseUrl({ BETTER_AUTH_URL: "https://facturepro.tg/", APP_URL: "https://x.tg" }), "https://facturepro.tg");
    assert.equal(appBaseUrl({ APP_URL: "https://x.tg" }), "https://x.tg");
    assert.equal(appBaseUrl({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "fp.vercel.app", VERCEL_URL: "fp-abc.vercel.app" }), "https://fp.vercel.app");
    assert.equal(appBaseUrl({ VERCEL_ENV: "preview", VERCEL_URL: "fp-abc.vercel.app" }), "https://fp-abc.vercel.app");
    assert.equal(appBaseUrl({}), "http://localhost:3000");
  });

  it("ignore une valeur malformée (chemin, espace, schéma inconnu)", () => {
    assert.equal(appBaseUrl({ BETTER_AUTH_URL: "https://fp.tg/chemin" }), "http://localhost:3000");
    assert.equal(appBaseUrl({ BETTER_AUTH_URL: "javascript:alert(1)" }), "http://localhost:3000");
  });
});

describe("Erreurs Better Auth", () => {
  it("identifiants refusés comptés comme échec ; incident technique non compté", () => {
    const bad = authErrorInfo({ status: "UNAUTHORIZED", statusCode: 401, body: { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" } });
    assert.deepEqual(bad, { code: "INVALID_EMAIL_OR_PASSWORD", status: 401, message: "Invalid email or password" });
    assert.equal(isCredentialError(bad), true);
    const down = authErrorInfo(new Error("connect ECONNREFUSED"));
    assert.equal(down.status, 0);
    assert.equal(isCredentialError(down), false);
    assert.equal(isCredentialError(authErrorInfo({ statusCode: 500, body: { code: "FAILED_TO_CREATE_SESSION" } })), false);
  });
});
