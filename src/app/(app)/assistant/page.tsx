import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { BusinessAssistant } from "@/components/assistant/business-assistant";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireAccess } from "@/lib/auth/session";
import { listConversations, listMessages } from "@/lib/data/ai";
import { checkAiQuota } from "@/lib/ai/limits";

export const metadata: Metadata = { title: "Assistant IA" };
export const dynamic = "force-dynamic";

const SUGGESTIONS = [
  "Combien ai-je encaissé ce mois-ci ?",
  "Quels clients me doivent encore de l'argent ?",
  "Fais-moi un bilan de mes ventes.",
  "Quels produits sont les plus vendus ?",
  "Compare ce mois avec le mois dernier.",
];

export default async function AssistantPage() {
  const { user } = await requireAccess("/assistant");
  const [quota, conversations] = await Promise.all([checkAiQuota(user.id), listConversations(user.id, "business")]);

  if (!quota.allowed) {
    return (
      <div className="container max-w-3xl space-y-5 py-6 lg:py-10">
        <PageHeader title="Assistant IA" description="Votre copilote commercial, branché sur vos données réelles." />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TriangleAlert className="size-4 text-warning" /> Assistant indisponible
            </CardTitle>
            <CardDescription>{quota.message}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Vos devis, factures, clients, dépenses et exports restent entièrement disponibles. Vous pouvez aussi
              utiliser les rapports et les relances sans l&apos;assistant.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/rapports">Voir les rapports</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/tableau-de-bord">Tableau de bord</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const latest = conversations[0];
  const messages = latest ? await listMessages(latest.id, 40) : [];

  return (
    <div className="container max-w-6xl space-y-5 py-5 lg:py-8">
      <PageHeader
        title="Assistant IA"
        description={
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="size-4 text-primary" />
            Montants et listes calculés en base pour votre entreprise uniquement.
          </span>
        }
      />
      <BusinessAssistant
        suggestions={SUGGESTIONS}
        conversations={conversations.map((c) => ({ id: c.id, title: c.title }))}
        initialConversationId={latest?.id ?? null}
        initialMessages={messages.map((m) => ({ role: m.role, content: m.content }))}
        initialQuota={{ usedToday: quota.usedToday, dailyLimit: quota.dailyLimit, remaining: quota.remaining }}
      />
    </div>
  );
}
