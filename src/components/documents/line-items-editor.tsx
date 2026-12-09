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
  reference?: string;
  description: string;
  details?: string;
  qty: string;
  unit?: string;
  price: string;
  discount?: string; // line discount FCFA
}

interface Props {
  lines: LineInput[];
  lineTotals: Map<string, number>;
  errors: Record<string, string | undefined>;
  onChange: (id: string, patch: Partial<LineInput>) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  unitOptions?: { value: string; label: string }[];
}

export function LineItemsEditor({ lines, lineTotals, errors, onChange, onAdd, onRemove, unitOptions = [] }: Props) {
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
                <div data-guide={i === 0 ? "document-line-fields" : undefined} className="min-w-0 flex-1 space-y-3">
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
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <Label htmlFor={`ref-${line.id}`} className="text-xs text-muted-foreground">
                        Référence <span className="font-normal">(facultative)</span>
                      </Label>
                      <Input
                        id={`ref-${line.id}`}
                        maxLength={80}
                        className="mt-1"
                        value={line.reference ?? ""}
                        onChange={(ev) => onChange(line.id, { reference: ev.target.value })}
                      />
                      {e("reference") && <p className="mt-1 text-[13px] text-destructive">{e("reference")}</p>}
                    </div>
                    <div>
                      <Label htmlFor={`details-${line.id}`} className="text-xs text-muted-foreground">
                        Description <span className="font-normal">(facultative)</span>
                      </Label>
                      <Input
                        id={`details-${line.id}`}
                        maxLength={1000}
                        className="mt-1"
                        value={line.details ?? ""}
                        onChange={(ev) => onChange(line.id, { details: ev.target.value })}
                      />
                      {e("details") && <p className="mt-1 text-[13px] text-destructive">{e("details")}</p>}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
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
                      <Label htmlFor={`unit-${line.id}`} className="text-xs text-muted-foreground">
                        Unité
                      </Label>
                      <Input
                        id={`unit-${line.id}`}
                        list={`unit-options-${line.id}`}
                        maxLength={40}
                        className="mt-1"
                        value={line.unit ?? "u"}
                        invalid={!!e("unit")}
                        onChange={(ev) => onChange(line.id, { unit: ev.target.value })}
                      />
                      <datalist id={`unit-options-${line.id}`}>
                        {unitOptions.map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.label}
                          </option>
                        ))}
                        <option value="Autre">Autre</option>
                      </datalist>
                      {e("unit") && <p className="mt-1 text-[13px] text-destructive">{e("unit")}</p>}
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
                    <div>
                      <Label htmlFor={`line-discount-${line.id}`} className="text-xs text-muted-foreground">
                        Remise (FCFA) <span className="font-normal">(facultative)</span>
                      </Label>
                      <Input
                        id={`line-discount-${line.id}`}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="0"
                        className="tabular mt-1 text-right"
                        value={line.discount ?? ""}
                        invalid={!!e("lineDiscount")}
                        onChange={(ev) => onChange(line.id, { discount: ev.target.value })}
                      />
                      {e("lineDiscount") && <p className="mt-1 text-[13px] text-destructive">{e("lineDiscount")}</p>}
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
      <Button type="button" variant="outline" className="w-full border-dashed" onClick={onAdd} data-guide="document-line-add">
        <Plus /> Ajouter une ligne
      </Button>
    </div>
  );
}
