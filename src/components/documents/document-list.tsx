"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/toast";
import { deleteDocumentAction, setDocumentStatusAction } from "@/app/(app)/actions";
import { STATUSES_BY_TYPE, STATUS_LABEL, STATUS_TONE, type DocumentStatus } from "@/lib/documents/status";
import type { DocumentType } from "@/lib/documents/types";
import { formatFCFA } from "@/lib/format";

export interface DocumentListItem {
  id: string;
  type: DocumentType;
  numero: string;
  status: DocumentStatus;
  clientName: string;
  date: string;
  total: number;
}

function StatusSelect({ doc }: { doc: DocumentListItem }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = React.useTransition();
  return (
    <select
      aria-label={`Statut de ${doc.numero}`}
      value={doc.status}
      disabled={pending}
      onChange={(e) => {
        const status = e.target.value;
        startTransition(async () => {
          const r = await setDocumentStatusAction(doc.id, status);
          if (!r.ok) toast({ kind: "error", title: r.error ?? "Statut non modifié" });
          router.refresh();
        });
      }}
      className="h-9 rounded-lg border border-input bg-card px-2 text-sm"
    >
      {STATUSES_BY_TYPE[doc.type].map((s) => (
        <option key={s} value={s}>
          {STATUS_LABEL[s]}
        </option>
      ))}
    </select>
  );
}

function DeleteButton({ doc }: { doc: DocumentListItem }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={`Supprimer ${doc.numero}`} onClick={() => setOpen(true)}>
        <Trash2 />
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {doc.numero} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le document est supprimé définitivement. Son numéro ne sera pas réattribué.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={async (e) => {
                e.preventDefault();
                setBusy(true);
                const r = await deleteDocumentAction(doc.id);
                setBusy(false);
                setOpen(false);
                if (!r.ok) toast({ kind: "error", title: r.error ?? "Suppression impossible" });
                router.refresh();
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function DocumentList({ docs }: { docs: DocumentListItem[] }) {
  return (
    <ul data-guide="documents-list" className="divide-y rounded-xl border bg-card">
      {docs.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap sm:p-4">
          <Link href={`/documents/${d.id}`} className="min-w-0 flex-1">
            <p className="flex items-center gap-2 font-semibold">
              <span className="font-mono text-sm">{d.numero}</span>
              <Badge variant={STATUS_TONE[d.status]}>{STATUS_LABEL[d.status]}</Badge>
            </p>
            <p className="truncate text-sm text-muted-foreground">
              {d.clientName} · {d.date}
            </p>
          </Link>
          <p className="tabular w-full text-right font-display font-bold sm:w-auto">{formatFCFA(d.total)}</p>
          <div className="flex items-center gap-1">
            <StatusSelect doc={d} />
            <DeleteButton doc={d} />
          </div>
        </li>
      ))}
    </ul>
  );
}
