"use client";
import * as React from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

/** Copie un code d'activation avec repli pour les navigateurs sans Clipboard API. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* on tente le repli ci-dessous */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, area.value.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function CopyCodeButton({
  code,
  size = "sm",
  variant = "outline",
  className,
  label = "Copier le code",
}: {
  code: string;
  size?: "sm" | "default" | "lg";
  variant?: "outline" | "default" | "secondary";
  className?: string;
  label?: string;
}) {
  const [state, setState] = React.useState<"idle" | "copied" | "error">("idle");
  const toast = useToast();

  React.useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 2500);
    return () => window.clearTimeout(timer);
  }, [state]);

  return (
    <div className={cn("flex flex-col items-start gap-1", className)}>
      <Button
        type="button"
        size={size}
        variant={variant}
        onClick={async () => {
          const ok = await copyText(code);
          setState(ok ? "copied" : "error");
          toast(
            ok
              ? { title: "Code copié avec succès !", description: "Collez-le dans le champ d'activation.", kind: "success" }
              : {
                  title: "Copie impossible",
                  description: "Sélectionnez le code manuellement pour le copier.",
                  kind: "error",
                },
          );
        }}
      >
        {state === "copied" ? <Check /> : <Copy />}
        {state === "copied" ? "Code copié" : label}
      </Button>
      <span
        role="status"
        aria-live="polite"
        className={cn(
          "min-h-4 text-xs font-semibold",
          state === "copied" ? "text-success" : state === "error" ? "text-destructive" : "invisible",
        )}
      >
        {state === "copied"
          ? "Code copié avec succès"
          : state === "error"
            ? "Copie impossible : sélectionnez le code manuellement."
            : " "}
      </span>
    </div>
  );
}
