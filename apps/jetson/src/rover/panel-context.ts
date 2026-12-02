import {
  createContextId,
  useContext,
  useContextProvider,
  useStore,
} from "@qwik.dev/core";
import type { ChatMessage } from "@seanperez/chat";

/**
 * The bottom panel's state (2026-12-02, `components/workspace.tsx`), kept in the root layout so
 * it survives page changes like VS Code's panel survives switching editors: its size, its tab,
 * the Chat companion's lines for this browser tab, and the newest robot message already seen (for the pop-ups).
 */
export type PanelSize = "bar" | "open" | "max";
export type PanelTab = "messages" | "terminal";

export interface PanelState {
  size: PanelSize;
  tab: PanelTab;
  /** Chat lines per target id (`components/chat/chat-model.ts`). */
  chat: Record<string, ChatMessage[]>;
  /** The Chat companion's current target. */
  chatTarget: string;
  /** `t` of the newest robot message the owner has seen (shown or popped up); 0 = none yet. */
  seenT: number;
}

const PanelContext = createContextId<PanelState>("jetson.panel");

export function usePanelProvider(): PanelState {
  const panel = useStore<PanelState>({
    size: "bar",
    tab: "messages",
    chat: {},
    chatTarget: "rover",
    seenT: 0,
  });
  useContextProvider(PanelContext, panel);
  return panel;
}

export const usePanel = () => useContext(PanelContext);
