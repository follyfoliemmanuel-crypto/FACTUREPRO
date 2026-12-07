"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { convertDevisToFactureAction } from "@/app/(app)/actions";

export function ConvertDevisButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function onClick() {
    setPending(true);
    setError(null);
    const r = await convertDevisToFactureAction(id);
    if (r.ok) router.push(`/documents/${r.id}`);
    else setError(r.error || "Conversion impossible.");
    setPending(false);
  }

  return (
    <div className="mb-4">
      <Button type="button" onClick={onClick} loading={pending} variant="outline">
        Transformer en facture
      </Button>
      {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  );
}
