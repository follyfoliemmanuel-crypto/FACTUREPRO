"use client";
import { AssistantChat, type ChatMsg } from "./assistant-chat";
import type { ConversationItem } from "./assistant-chat";
import { deleteBusinessConversationAction, sendBusinessMessageAction } from "@/app/(app)/assistant/actions";

export function BusinessAssistant(props: {
  suggestions: string[];
  conversations: ConversationItem[];
  initialConversationId: string | null;
  initialMessages: ChatMsg[];
  initialQuota: { usedToday: number; dailyLimit: number; remaining: number } | null;
}) {
  return (
    <AssistantChat
      scope="business"
      suggestions={props.suggestions}
      conversations={props.conversations}
      initialConversationId={props.initialConversationId}
      initialMessages={props.initialMessages}
      initialQuota={props.initialQuota}
      onSend={sendBusinessMessageAction}
      onDelete={deleteBusinessConversationAction}
    />
  );
}
