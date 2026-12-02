import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPublicId,
  checkUpload,
  deliveryUrl,
  isTrustedLogoUrl,
  ownsPublicId,
  sniffFormat,
} from "../src/lib/cloudinary/rules";
import { clientIp, isCredentialError, parseUserAgent, sessionRef } from "../src/lib/security/request-info";
import { TEST_LOGOS, toPng } from "./fixtures/logos";
import sharp from "sharp";

const headers = (h: Record<string, string>) => ({ get: (n: string) => h[n.toLowerCase()] ?? null });

describe("Validation des fichiers (contenu réel)", () => {
  it("PNG, JPEG et WebP réels acceptés pour un logo", async () => {
    const png = await toPng(TEST_LOGOS[1]);
    const jpg = await sharp(png).jpeg().toBuffer();
    const webp = await sharp(png).webp().toBuffer();
    assert.deepEqual(checkUpload("logo", "logo.png", "image/png", png), { ok: true, format: "png", mime: "image/png" });
    assert.equal(checkUpload("logo", "logo.jpeg", "image/jpeg", jpg).ok, true);
    assert.equal(checkUpload("logo", "logo.JPG", "image/jpeg", jpg).ok, true);
    assert.equal(checkUpload("logo", "logo.webp", "image/webp", webp).ok, true);
  });

  it("refus : faux PNG (contenu texte), extension trompeuse, type annoncé incohérent", async () => {
    const png = await toPng(TEST_LOGOS[0]);
    const fake = new TextEncoder().encode("<?php system($_GET['x']); ?>");
    assert.equal(checkUpload("logo", "logo.png", "image/png", fake).ok, false);
    assert.equal(checkUpload("logo", "logo.jpg", "image/jpeg", png).ok, false);
    assert.equal(checkUpload("logo", "logo.png", "image/gif", png).ok, false);
  });

  it("refus : SVG, GIF, PDF comme logo, fichier vide, trop lourd", () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0]);
    const pdf = new TextEncoder().encode("%PDF-1.7\n...");
    assert.equal(checkUpload("logo", "a.svg", "image/svg+xml", svg).ok, false);
    assert.equal(checkUpload("logo", "a.gif", "image/gif", gif).ok, false);
    assert.equal(checkUpload("logo", "a.pdf", "application/pdf", pdf).ok, false);
    assert.equal(checkUpload("payment_proof", "recu.pdf", "application/pdf", pdf).ok, true);
    assert.equal(checkUpload("logo", "a.png", "image/png", new Uint8Array()).ok, false);
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.match((checkUpload("logo", "a.png", "image/png", big) as { error: string }).error, /trop lourd/);
  });

  it("signatures binaires", () => {
    assert.equal(sniffFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "jpg");
    assert.equal(sniffFormat(new Uint8Array([1, 2, 3])), null);
  });
});

describe("Chemins Cloudinary et isolement des utilisateurs", () => {
  it("dossiers facture-pro/users/{id}/logos|photos", () => {
    assert.equal(buildPublicId("u_123", "logo", "a1b2c3d4e5").publicId, "facture-pro/users/u_123/logos/a1b2c3d4e5");
    assert.equal(buildPublicId("u_123", "photo", "a1b2c3d4e5").folder, "facture-pro/users/u_123/photos");
  });
  it("identifiants dangereux refusés (traversée, slash, vide)", () => {
    assert.throws(() => buildPublicId("../admin", "logo", "a1b2c3d4e5"));
    assert.throws(() => buildPublicId("u1/x", "logo", "a1b2c3d4e5"));
    assert.throws(() => buildPublicId("u1", "logo", "../x"));
  });
  it("un utilisateur ne « possède » jamais le fichier d'un autre", () => {
    assert.equal(ownsPublicId("u1", "logo", "facture-pro/users/u1/logos/abcdefgh12"), true);
    assert.equal(ownsPublicId("u1", "logo", "facture-pro/users/u12/logos/abcdefgh12"), false);
    assert.equal(ownsPublicId("u1", "logo", "facture-pro/users/u1/photos/abcdefgh12"), false);
    assert.equal(ownsPublicId("u1", "logo", "facture-pro/users/u1/logos/../u2/abcdefgh"), false);
  });
});

describe("Optimisation des images", () => {
  it("affichage : f_auto, q_auto, c_limit ; PDF : PNG limité (compatible @react-pdf)", () => {
    assert.equal(
      deliveryUrl("demo", "facture-pro/users/u1/logos/abc12345", 1700000000, "logoDisplay"),
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_320,h_320/v1700000000/facture-pro/users/u1/logos/abc12345",
    );
    assert.match(deliveryUrl("demo", "x/y12345678", 1, "logoPdf"), /\/f_png,c_limit,w_600,h_600\/v1\//);
  });
  it("seules les URL de notre compte Cloudinary sont acceptées comme logo", () => {
    assert.equal(isTrustedLogoUrl("https://res.cloudinary.com/demo/image/upload/f_png/v1/a", "demo"), true);
    assert.equal(isTrustedLogoUrl("https://res.cloudinary.com/autre/image/upload/v1/a", "demo"), false);
    assert.equal(isTrustedLogoUrl("https://evil.example/logo.png", "demo"), false);
    assert.equal(isTrustedLogoUrl("javascript:alert(1)"), false);
  });
});

describe("Informations de connexion", () => {
  it("IP : ignorée hors Vercel (falsifiable), lue sur Vercel, validée", () => {
    const h = headers({ "x-forwarded-for": "41.207.1.2, 10.0.0.1" });
    assert.equal(clientIp(h, {}), null);
    assert.equal(clientIp(h, { VERCEL: "1" }), "41.207.1.2");
    assert.equal(clientIp(headers({ "x-forwarded-for": "pas-une-ip" }), { VERCEL: "1" }), null);
    assert.equal(clientIp(headers({ "x-forwarded-for": "2001:db8::1" }), { VERCEL: "1" }), "2001:db8::1");
  });
  it("navigateur, système et appareil", () => {
    assert.deepEqual(
      parseUserAgent("Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"),
      { browser: "Chrome", os: "Android", device: "mobile" },
    );
    assert.deepEqual(
      parseUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Safari/604.1"),
      { browser: "Safari", os: "iOS", device: "tablet" },
    );
    assert.deepEqual(
      parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0"),
      { browser: "Edge", os: "Windows", device: "desktop" },
    );
    assert.equal(parseUserAgent("curl/8.4.0").device, "bot");
    assert.equal(parseUserAgent(null).device, "unknown");
  });
  it("session : empreinte stable, jamais l'identifiant en clair", async () => {
    const a = await sessionRef("sess_123");
    assert.equal(a, await sessionRef("sess_123"));
    assert.equal(a?.length, 40);
    assert.ok(!a?.includes("sess_123"));
    assert.equal(await sessionRef(null), null);
  });
  it("erreurs Neon Auth : identifiants refusés vs incident technique", () => {
    assert.equal(isCredentialError({ code: "INVALID_EMAIL_OR_PASSWORD" }), true);
    assert.equal(isCredentialError({ status: 401 }), true);
    assert.equal(isCredentialError({ status: 503, message: "Upstream unavailable" }), false);
  });
});
