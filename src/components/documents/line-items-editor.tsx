"use client";
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Ligne telle que saisie (textes bruts, convertis par l'éditeur). */
export interface LineInput {
  id: string;
  description: string;
  qty: string;
  price: string;
}

interface Props {
  lines: LineInput[];
  lineTotals: Map<string, number>;
  errors: Record<string, string | undefined>;
  onChange: (id: string, patch: Partial<LineInput>) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
}

export function LineItemsEditor({ lines, lineTotals, errors, onChange, onAdd, onRemove }: Props) {
  const lastDescRef = React.useRef<HTMLInputElement>(null);
  const prevCount = React.useRef(lines.length);

  // Focus sur la nouvelle ligne ajoutée
  React.useEffect(() => {
    if (lines.length > prevCount.current) lastDescRef.current?.focus();
    prevCount.current = lines.length;
  }, [lines.length]);

  return (
    <div className="space-y-3">
      <ol className="space-y-3">
        {lines.map((line, i) => {
          const e = (f: string) => errors[`items.${i}.${f}`];
          const last = i === lines.length - 1;
          return (
            <li key={line.id} className="animate-fade-up rounded-xl border bg-card p-3 shadow-sm sm:p-4">
              <div className="flex items-start gap-2">
                <span className="mt-2.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-muted-foreground">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-3">
                  <div>
                    <Label htmlFor={`desc-${line.id}`} className="sr-only">
                      Désignation de la ligne {i + 1}
                    </Label>
                    <Input
                      id={`desc-${line.id}`}
                      ref={last ? lastDescRef : undefined}
                      placeholder="Désignation (ex. Pose de carrelage)"
                      value={line.description}
                      maxLength={300}
                      invalid={!!e("description")}
                      onChange={(ev) => onChange(line.id, { description: ev.target.value })}
                    />
                    {e("description") && <p className="mt-1 text-[13px] text-destructive">{e("description")}</p>}
                  </div>
                  <div className="grid grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)] gap-2 sm:grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)]">
                    <div>
                      <Label htmlFor={`qty-${line.id}`} className="text-xs text-muted-foreground">
                        Quantité
                      </Label>
                      <Input
                        id={`qty-${line.id}`}
                        inputMode="decimal"
                        autoComplete="off"
                        className="tabular mt-1 text-right"
                        value={line.qty}
                        invalid={!!e("quantity")}
                        onChange={(ev) => onChange(line.id, { qty: ev.target.value })}
                      />
                    </div>
                    <div>
                      <Label htmlFor={`price-${line.id}`} className="text-xs text-muted-foreground">
                        Prix unitaire (FCFA)
                      </Label>
                      <Input
                        id={`price-${line.id}`}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="0"
                        className="tabular mt-1 text-right"
                        value={line.price}
                        invalid={!!e("unitPrice")}
                        onChange={(ev) => onChange(line.id, { price: ev.target.value })}
                      />
                    </div>
                    <div className="col-span-2 flex items-center justify-between rounded-lg bg-secondary/70 px-3 py-2 sm:col-span-1 sm:mt-5 sm:flex-col sm:items-end sm:justify-center sm:py-1">
                      <span className="text-xs text-muted-foreground">Total ligne</span>
                      <span className="tabular font-bold">{formatFCFA(lineTotals.get(line.id) ?? 0)}</span>
                    </div>
                  </div>
                  {(e("quantity") || e("unitPrice")) && (
                    <p className="text-[13px] text-destructive">{e("quantity") ?? e("unitPrice")}</p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={cn("-mr-1 shrink-0 text-muted-foreground hover:text-destructive")}
                  onClick={() => onRemove(line.id)}
                  aria-label={lines.length === 1 ? "Vider la ligne" : `Supprimer la ligne ${i + 1}`}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <Button type="button" variant="outline" className="w-full border-dashed" onClick={onAdd}>
        <Plus /> Ajouter une ligne
      </Button>
    </div>
  );
}
