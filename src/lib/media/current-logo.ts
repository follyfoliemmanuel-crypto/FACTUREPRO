import "server-only";
import { dbJson } from "@/lib/db/server";
import { logoRef } from "./service";
import type { ServerLogo } from "@/lib/workspace/workspace-context";

/** Logo actif de l'utilisateur (référence Neon -> URLs Cloudinary optimisées). */
export async function currentLogo(userId: string): Promise<ServerLogo | null> {
  try {
    const row = await dbJson<{ public_id: string; version: number | null } | null>({ userId }, "app.media_current_logo");
    if (!row) return null;
    const ref = logoRef(row.public_id, row.version);
    return { pdfUrl: ref.pdfUrl, displayUrl: ref.displayUrl };
  } catch (e) {
    // Cloudinary non configuré ou base indisponible : l'application reste utilisable sans logo.
    console.error("[media] logo courant", e);
    return null;
  }
}
