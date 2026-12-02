import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { CompanyForm } from "@/components/company/company-form";
import { PhotoGallery, type GalleryPhoto } from "@/components/company/photo-gallery";
import { requireAccess } from "@/lib/auth/guards";
import { dbRows } from "@/lib/db/server";
import { mediaUrl } from "@/lib/cloudinary/server";

export const metadata: Metadata = { title: "Mon entreprise" };
export const dynamic = "force-dynamic";

const MAX_PHOTOS = 20;

export default async function CompanyPage() {
  const { user } = await requireAccess("/entreprise");
  let photos: GalleryPhoto[] = [];
  try {
    const rows = await dbRows<{ id: string; public_id: string; version: number | null }>(
      { userId: user.id },
      "app.my_media",
      ["photo"],
    );
    photos = rows.map((r) => ({
      id: r.id,
      thumbUrl: mediaUrl(r.public_id, r.version, "photoThumb"),
      fullUrl: mediaUrl(r.public_id, r.version, "photoFull"),
    }));
  } catch (e) {
    console.error("[entreprise] photos", e);
  }
  return (
    <div className="container max-w-6xl space-y-5 py-6 lg:py-10">
      <PageHeader title="Mon entreprise" description="Votre identité sur chaque devis et facture." />
      <CompanyForm />
      <div className="lg:max-w-[calc(100%-360px)]">
        <PhotoGallery photos={photos} max={MAX_PHOTOS} />
      </div>
    </div>
  );
}
