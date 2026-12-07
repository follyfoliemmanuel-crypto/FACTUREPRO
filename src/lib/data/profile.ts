import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { defaultBrandSettings, parseBrandSettings, type BrandSettings } from "@/lib/brand";
import { sanitizeCompany, validateCompany, type CompanyErrors } from "@/lib/company";
import type { CompanyInfo } from "@/lib/documents/types";
import { presignGetObjectB2 } from "@/lib/storage/b2";

export type Profile = typeof profiles.$inferSelect;

/** Crée le profil s'il n'existe pas encore (premier passage après l'inscription). */
export async function ensureProfile(userId: string): Promise<Profile> {
  await db.insert(profiles).values({ userId }).onConflictDoNothing();
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  return p;
}

/** Accès à l'espace de travail : administrateur, ou abonnement en cours (compte actif). */
export function hasAccess(p: Pick<Profile, "role" | "status" | "subscriptionEndsAt">, now = new Date()): boolean {
  if (p.status !== "active") return false;
  if (p.role === "admin") return true;
  return !!p.subscriptionEndsAt && p.subscriptionEndsAt.getTime() > now.getTime();
}

/** Informations entreprise telles qu'affichées sur les documents. */
export async function companyOf(p: Profile): Promise<CompanyInfo> {
  let logoUrl: string | null = null;
  let logoThumbUrl: string | null = null;
  if (p.logoKey) {
    try {
      // Use same presigned URL for both; expiry 1h is fine for short sessions
      logoUrl = await presignGetObjectB2(p.logoKey, 3600);
      logoThumbUrl = logoUrl;
    } catch (e) {
      console.error("[logo] presign failed", e);
    }
  }
  return {
    name: p.companyName,
    phone: p.phone,
    neighborhood: p.neighborhood,
    city: p.city,
    floozNumber: p.floozNumber,
    tmoneyNumber: p.tmoneyNumber,
    slogan: p.slogan,
    logoUrl,
    logoThumbUrl,
  };
}

export function brandOf(p: Profile): BrandSettings {
  return p.brand ? parseBrandSettings(p.brand) : defaultBrandSettings();
}

export async function saveCompany(
  userId: string,
  raw: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; errors: CompanyErrors }> {
  const c = sanitizeCompany(raw);
  const errors = validateCompany(c);
  if (Object.keys(errors).length) return { ok: false, errors };
  await db
    .update(profiles)
    .set({
      companyName: c.name,
      phone: c.phone,
      neighborhood: c.neighborhood,
      city: c.city,
      floozNumber: c.floozNumber,
      tmoneyNumber: c.tmoneyNumber,
      slogan: c.slogan,
      updatedAt: sql`now()`,
    })
    .where(eq(profiles.userId, userId));
  return { ok: true };
}

/** Le design est revalidé côté serveur (valeurs inconnues remplacées par les valeurs par défaut). */
export async function saveBrand(userId: string, raw: unknown): Promise<void> {
  const brand = parseBrandSettings(raw);
  await db.update(profiles).set({ brand, updatedAt: sql`now()` }).where(eq(profiles.userId, userId));
}

/** Enregistre la nouvelle clé logo ; renvoie l'ancienne clé (à supprimer ensuite sur B2). */
export async function setLogo(userId: string, logoKey: string | null): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [old] = await tx
      .select({ key: profiles.logoKey })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    await tx
      .update(profiles)
      .set({ logoKey, updatedAt: sql`now()` })
      .where(eq(profiles.userId, userId));
    return old?.key && old.key !== logoKey ? old.key : null;
  });
}
