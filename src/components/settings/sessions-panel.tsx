import { Monitor } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { deviceLabel, type ActiveSession } from "@/lib/auth/sessions";
import { cn } from "@/lib/utils";
import { RevokeSessionButton } from "./settings-forms";

/** Liste des sessions ouvertes ; la session courante est signalée. */
export function SessionsPanel({ sessions, currentId }: { sessions: ActiveSession[]; currentId: string }) {
  if (sessions.length === 0) {
    return <p className="text-sm text-muted-foreground">Aucune session active.</p>;
  }
  return (
    <ul className="divide-y">
      {sessions.map((s) => {
        const current = s.id === currentId;
        return (
          <li key={s.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Monitor className="size-4" />
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {deviceLabel(s.userAgent)}
                {current && (
                  <span className="rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                    Cet appareil
                  </span>
                )}
              </p>
              <p className={cn("text-xs text-muted-foreground")}>
                {s.ipAddress ? `IP ${s.ipAddress} · ` : ""}connecté le {formatDate(s.createdAt, true)}
              </p>
              <p className="text-xs text-muted-foreground">
                {current ? "Reste connecté jusqu’au" : "Expire le"} {formatDate(s.expiresAt, true)}
                {current ? " (prolongé à chaque visite)" : ""}
              </p>
            </div>
            {!current && <RevokeSessionButton sessionId={s.id} />}
          </li>
        );
      })}
    </ul>
  );
}
