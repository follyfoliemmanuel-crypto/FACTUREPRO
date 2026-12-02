"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { removePhotoAction, uploadPhotoAction } from "@/app/(compte)/media-actions";

export interface GalleryPhoto {
  id: string;
  thumbUrl: string;
  fullUrl: string;
}

/** Photos de l'entreprise (réalisations, boutique…) stockées sur Cloudinary. */
export function PhotoGallery({ photos, max }: { photos: GalleryPhoto[]; max: number }) {
  const toast = useToast();
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy("upload");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await uploadPhotoAction(fd);
      if (!r.ok) toast({ kind: "error", title: "Photo refusée", description: r.error });
      else {
        toast({ kind: "success", title: "Photo ajoutée" });
        router.refresh();
      }
    } catch {
      toast({ kind: "error", title: "Envoi impossible", description: "Vérifiez votre connexion." });
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("Supprimer cette photo ?")) return;
    setBusy(id);
    const r = await removePhotoAction(id);
    setBusy(null);
    if (!r.ok) toast({ kind: "error", title: "Suppression impossible", description: r.error });
    else router.refresh();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Photos</CardTitle>
        <CardDescription>
          Réalisations, boutique, produits · PNG, JPG ou WebP, 5 Mo max · {photos.length}/{max}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {photos.length > 0 && (
          <ul className="grid grid-cols-3 gap-2">
            {photos.map((p) => (
              <li key={p.id} className="group relative aspect-square overflow-hidden rounded-lg border bg-secondary">
                <a href={p.fullUrl} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.thumbUrl} alt="Photo de l'entreprise" loading="lazy" decoding="async" className="size-full object-cover" />
                </a>
                <button
                  type="button"
                  onClick={() => remove(p.id)}
                  disabled={busy === p.id}
                  className="absolute right-1 top-1 rounded-md bg-card/90 p-1.5 text-destructive shadow-sm"
                  aria-label="Supprimer la photo"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => upload(e.target.files?.[0])}
        />
        <Button
          type="button"
          variant="outline"
          className="w-full"
          loading={busy === "upload"}
          disabled={photos.length >= max}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus /> {photos.length >= max ? "Limite atteinte" : "Ajouter une photo"}
        </Button>
      </CardContent>
    </Card>
  );
}
