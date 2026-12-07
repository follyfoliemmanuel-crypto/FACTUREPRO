"use client";
import { AssistantChat, type ChatMsg, type ConversationItem } from "./assistant-chat";
import { deleteAdminConversationAction, sendAdminMessageAction } from "@/app/admin/(secure)/assistant/actions";

export function AdminAssistant(props: {
  suggestions: string[];
  conversations: ConversationItem[];
  initialConversationId: string | null;
  initialMessages: ChatMsg[];
  initialQuota: { usedToday: number; dailyLimit: number; remaining: number } | null;
}) {
  return (
    <AssistantChat
      scope="admin"
      suggestions={props.suggestions}
      conversations={props.conversations}
      initialConversationId={props.initialConversationId}
      initialMessages={props.initialMessages}
      initialQuota={props.initialQuota}
      onSend={sendAdminMessageAction}
      onDelete={deleteAdminConversationAction}
    />
  );
}
