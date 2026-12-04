import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { defaultBrandSettings, parseBrandSettings, type BrandSettings } from "@/lib/brand";
import { deliveryUrl } from "@/lib/cloudinary/rules";
import { sanitizeCompany, validateCompany, type CompanyErrors } from "@/lib/company";
import type { CompanyInfo } from "@/lib/documents/types";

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
export function companyOf(p: Profile, cloudName = process.env.CLOUDINARY_CLOUD_NAME): CompanyInfo {
  const logo = p.logoPublicId && cloudName
    ? {
        logoUrl: deliveryUrl(cloudName, p.logoPublicId, p.logoVersion, "logoPdf"),
        logoThumbUrl: deliveryUrl(cloudName, p.logoPublicId, p.logoVersion, "logoDisplay"),
      }
    : { logoUrl: null, logoThumbUrl: null };
  return {
    name: p.companyName,
    phone: p.phone,
    neighborhood: p.neighborhood,
    city: p.city,
    floozNumber: p.floozNumber,
    tmoneyNumber: p.tmoneyNumber,
    slogan: p.slogan,
    ...logo,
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

/** Enregistre le nouveau logo ; renvoie l'ancien public_id (à supprimer ensuite chez Cloudinary). */
export async function setLogo(userId: string, publicId: string | null, version: number | null): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [old] = await tx
      .select({ id: profiles.logoPublicId })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    await tx
      .update(profiles)
      .set({ logoPublicId: publicId, logoVersion: version, updatedAt: sql`now()` })
      .where(eq(profiles.userId, userId));
    return old?.id && old.id !== publicId ? old.id : null;
  });
}
