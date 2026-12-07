import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { AdminTitle, Panel } from "@/components/admin/ui";
import { AdminAssistant } from "@/components/assistant/admin-assistant";
import { requireAdmin } from "@/lib/auth/session";
import { listConversations, listMessages } from "@/lib/data/ai";
import { checkAiQuota } from "@/lib/ai/limits";

export const metadata: Metadata = { title: "Assistant IA" };
export const dynamic = "force-dynamic";

const SUGGESTIONS = [
  "Fais un point sur la plateforme aujourd'hui.",
  "Combien avons-nous réellement encaissé ce mois-ci ?",
  "Quelles entreprises expirent dans les 7 jours ?",
  "Y a-t-il des anomalies dans l'usage de l'IA ?",
  "Résume les inscriptions des 30 derniers jours.",
];

export default async function AdminAssistantPage() {
  const { user } = await requireAdmin();
  const [quota, conversations] = await Promise.all([checkAiQuota(user.id), listConversations(user.id, "admin")]);

  return (
    <>
      <AdminTitle
        title="Assistant Super Admin"
        description="Analyse des données globales autorisées. Aucune action automatique."
      />

      {!quota.allowed ? (
        <Panel title="Assistant indisponible">
          <p className="p-4 text-sm text-muted-foreground">{quota.message}</p>
          <p className="px-4 pb-4 text-xs text-muted-foreground">
            Les statistiques, paiements et journaux restent consultables.{" "}
            <Link href="/admin/ia" className="font-semibold text-primary hover:underline">
              Réglages IA
            </Link>
          </p>
        </Panel>
      ) : (
        <>
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            <p>
              L&apos;assistant lit uniquement les agrégats de la plateforme. Il ne peut ni suspendre, ni rembourser, ni
              modifier un abonnement : ces actions passent par les écrans d&apos;administration, avec votre confirmation.
            </p>
          </div>
          <AdminAssistant
            suggestions={SUGGESTIONS}
            conversations={conversations.map((c) => ({ id: c.id, title: c.title }))}
            initialConversationId={conversations[0]?.id ?? null}
            initialMessages={
              conversations[0] ? (await listMessages(conversations[0].id, 40)).map((m) => ({ role: m.role, content: m.content })) : []
            }
            initialQuota={{ usedToday: quota.usedToday, dailyLimit: quota.dailyLimit, remaining: quota.remaining }}
          />
        </>
      )}
    </>
  );
}
