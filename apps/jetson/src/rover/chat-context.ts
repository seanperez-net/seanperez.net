import {
  createContextId,
  useContext,
  useContextProvider,
  useStore,
} from "@qwik.dev/core";
import type { ChatMessage } from "@seanperez/chat";

/**
 * The Chat companion's state, kept in the root layout so a conversation survives page changes
 * (for this browser tab only; nothing is stored).
 */
export interface ChatState {
  /** Chat lines per target id (`components/chat/chat-model.ts`). */
  chat: Record<string, ChatMessage[]>;
  /** The current target. */
  chatTarget: string;
}

const ChatContext = createContextId<ChatState>("jetson.chat");

export function useChatProvider(): ChatState {
  const state = useStore<ChatState>({ chat: {}, chatTarget: "rover" });
  useContextProvider(ChatContext, state);
  return state;
}

export const useChat = () => useContext(ChatContext);
