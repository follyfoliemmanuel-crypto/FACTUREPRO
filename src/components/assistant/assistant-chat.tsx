"use client";
import * as React from "react";
import { Bot, Loader2, MessageSquare, Plus, Send, Sparkles, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

export interface ConversationItem {
  id: string;
  title: string;
}

export interface SendResult {
  ok: boolean;
  answer?: string;
  conversationId?: string;
  code?: string;
  message?: string;
  quota?: { usedToday: number; dailyLimit: number; remaining: number };
}

export interface AssistantChatProps {
  scope: "business" | "admin";
  suggestions: string[];
  conversations: ConversationItem[];
  initialConversationId: string | null;
  initialMessages: ChatMsg[];
  initialQuota: { usedToday: number; dailyLimit: number; remaining: number } | null;
  /** `null` = nouvelle conversation. */
  onSend: (input: { conversationId: string | null; question: string }) => Promise<SendResult>;
  onDelete: (id: string) => Promise<{ ok: boolean }>;
}

export function AssistantChat(props: AssistantChatProps) {
  const [messages, setMessages] = React.useState<ChatMsg[]>(props.initialMessages);
  const [conversationId, setConversationId] = React.useState<string | null>(props.initialConversationId);
  const [conversations, setConversations] = React.useState<ConversationItem[]>(props.conversations);
  const [question, setQuestion] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [quota, setQuota] = React.useState(props.initialQuota);
  const [loadingConversation, setLoadingConversation] = React.useState<string | null>(null);
  const endRef = React.useRef<HTMLDivElement>(null);
  const areaRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, pending]);

  const remaining = quota ? quota.remaining : null;
  const quotaReached = remaining !== null && remaining <= 0;

  async function loadConversation(id: string) {
    if (pending || loadingConversation) return;
    setLoadingConversation(id);
    setError(null);
    try {
      const res = await fetch(`/api/assistant/conversation?id=${encodeURIComponent(id)}&scope=${props.scope}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("load");
      const data = (await res.json()) as { messages: ChatMsg[] };
      setMessages(data.messages);
      setConversationId(id);
    } catch {
      setError("Conversation impossible à charger. Réessayez.");
    } finally {
      setLoadingConversation(null);
    }
  }

  async function startNew() {
    if (pending) return;
    setConversationId(null);
    setMessages([]);
    setError(null);
    areaRef.current?.focus();
  }

  async function removeConversation(id: string) {
    if (pending) return;
    const res = await props.onDelete(id);
    if (!res.ok) return;
    setConversations((list) => list.filter((c) => c.id !== id));
    if (conversationId === id) {
      setConversationId(null);
      setMessages([]);
    }
  }

  async function send(text: string) {
    const q = text.trim();
    if (!q || pending) return;
    if (q.length > 1500) {
      setError("Question trop longue (1 500 caractères maximum).");
      return;
    }
    setPending(true);
    setError(null);
    setMessages((m) => [...m, { role: "user", content: q }]);
    setQuestion("");
    try {
      const res = await props.onSend({ conversationId, question: q });
      if (!res.ok || !res.answer) {
        setError(res.message ?? "L'assistant n'a pas pu répondre.");
        // Retire la question non traitée pour éviter un faux historique.
        setMessages((m) => m.slice(0, -1));
        setQuestion(q);
        return;
      }
      setMessages((m) => [...m, { role: "assistant", content: res.answer as string }]);
      if (res.quota) setQuota(res.quota);
      if (res.conversationId) {
        setConversationId(res.conversationId);
        setConversations((list) => {
          if (list.some((c) => c.id === res.conversationId)) {
            return list.map((c) => (c.id === res.conversationId ? { ...c, title: c.title || q.slice(0, 60) } : c));
          }
          return [{ id: res.conversationId as string, title: q.slice(0, 60) }, ...list].slice(0, 30);
        });
      }
    } catch {
      setError("Connexion perdue. La question n'a pas été envoyée.");
      setMessages((m) => m.slice(0, -1));
      setQuestion(q);
    } finally {
      setPending(false);
      areaRef.current?.focus();
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* Historique */}
      <aside className="rounded-xl border bg-card p-2" aria-label="Historique des conversations">
        <div className="flex items-center justify-between px-2 py-1.5">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Historique</p>
          <Button type="button" variant="ghost" size="icon" onClick={startNew} disabled={pending} aria-label="Nouvelle conversation">
            <Plus />
          </Button>
        </div>
        {conversations.length === 0 ? (
          <p className="px-2 pb-2 text-sm text-muted-foreground">Aucune conversation pour le moment.</p>
        ) : (
          <ul className="max-h-[320px] space-y-0.5 overflow-y-auto lg:max-h-[calc(100dvh-22rem)]">
            {conversations.map((c) => (
              <li key={c.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => loadConversation(c.id)}
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-secondary",
                    conversationId === c.id && "bg-primary/10 text-primary",
                  )}
                  disabled={pending}
                >
                  {loadingConversation === c.id ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <MessageSquare className="size-4 shrink-0" />}
                  <span className="truncate">{c.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => removeConversation(c.id)}
                  className="rounded-md p-1.5 text-muted-foreground opacity-60 hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                  aria-label={`Supprimer « ${c.title} »`}
                  disabled={pending}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {quota && (
          <p className="border-t px-2 pt-2 text-xs text-muted-foreground">
            {quota.remaining > 0
              ? `${quota.remaining} message${quota.remaining > 1 ? "s" : ""} IA restant${quota.remaining > 1 ? "s" : ""} aujourd'hui.`
              : "Quota IA du jour atteint. Retour à minuit."}
          </p>
        )}
      </aside>

      {/* Conversation */}
      <section className="flex min-h-[520px] flex-col rounded-xl border bg-card" aria-label="Conversation avec l'assistant">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold">Assistant FACTURE PRO</p>
            <p className="text-xs text-muted-foreground">
              {props.scope === "admin" ? "Analyse de la plateforme — aucune action automatique." : "Réponses calculées à partir de vos données réelles."}
            </p>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="mx-auto max-w-lg py-6 text-center">
              <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Bot className="size-6" />
              </span>
              <p className="font-display font-bold">Posez votre question</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Les montants, clients et factures sont lus en base pour votre entreprise uniquement.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {props.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    disabled={pending}
                    className="rounded-full border px-3 py-1.5 text-xs font-medium hover:border-primary/50 hover:bg-primary/5"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={cn("flex gap-2.5", m.role === "user" && "flex-row-reverse")}>
              <span
                className={cn(
                  "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
                  m.role === "user" ? "bg-secondary text-foreground" : "bg-primary/10 text-primary",
                )}
              >
                {m.role === "user" ? <UserRound className="size-4" /> : <Bot className="size-4" />}
              </span>
              <div
                className={cn(
                  "max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                  m.role === "user" ? "bg-secondary" : "bg-primary/5",
                )}
              >
                {m.content}
              </div>
            </div>
          ))}

          {pending && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="size-4 animate-spin" /> L&apos;assistant analyse vos données…
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <div ref={endRef} />
        </div>

        <form
          className="border-t p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send(question);
          }}
        >
          <div className="flex items-end gap-2">
            <Textarea
              ref={areaRef}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(question);
                }
              }}
              rows={2}
              maxLength={1500}
              placeholder={quotaReached ? "Quota du jour atteint — revenez demain." : "Ex. Combien ai-je encaissé ce mois-ci ?"}
              disabled={pending || quotaReached}
              className="min-h-[52px] resize-none"
              aria-label="Votre question"
            />
            <Button type="submit" size="icon" className="size-11 shrink-0" loading={pending} disabled={!question.trim() || quotaReached} aria-label="Envoyer">
              <Send />
            </Button>
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Entrée pour envoyer · Maj+Entrée pour une nouvelle ligne · {question.length}/1500
          </p>
        </form>
      </section>
    </div>
  );
}
