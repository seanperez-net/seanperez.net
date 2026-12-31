/**
 * The visitor's started conversations in the page (New chat, 2026-12-30): one signal the root
 * layout provides (`useLocalConversationsProvider`), read in the browser once the page is idle
 * and again when this tab or another one saves, so the drawer, the Messages list, the
 * conversation route and the New chat dialog all see the same list. Empty in the server HTML: the
 * server knows nothing about them. The document is `conversations-local.ts`.
 *
 * Also the dialog's open state (`NewChatOpenContext`): New chat is opened from the drawer's create
 * button (any page: the Messages card floats from every route) and from the list pane's.
 */
import {
  createContextId,
  useContextProvider,
  useSignal,
  useVisibleTask$,
  type Signal,
} from "@qwik.dev/core";
import type { ChatPerson } from "@seanperez/chat";
import { changeLocalDoc, onLocalDocChange, readLocalDoc } from "../local-store";
import { ME, findThread, type DemoThread } from "../content/conversations";
import {
  CONVERSATIONS_DOC,
  LOCAL_THREAD_PREFIX,
  addConversation,
  clampMember,
  conversationTitle,
  isNewerDoc,
  findDirect,
  listedConversations,
  parseConversationsDoc,
  setDeleted,
  type LocalConversation,
  type LocalMember,
} from "./conversations-local";

/** This tab's own saves (the seam's channel only reaches OTHER tabs). */
export const CONVERSATIONS_SAME_TAB_EVENT = "spn:conversations-local";

export const LocalConversationsContext = createContextId<
  Signal<LocalConversation[]>
>("spn.messages.local-conversations");

/** True once the browser has read the list (until then an absent conversation may still come). */
export const LocalConversationsReadyContext = createContextId<
  Signal<boolean>
>("spn.messages.local-conversations-ready");

export const NewChatOpenContext = createContextId<Signal<boolean>>(
  "spn.messages.new-chat",
);

export const loadConversationsDoc = async () =>
  parseConversationsDoc(await readLocalDoc(CONVERSATIONS_DOC));

/** For a WRITE: refuses (throws: nothing is saved) a doc that a newer version of the site wrote. */
const loadForWrite = async () => {
  const raw = await readLocalDoc(CONVERSATIONS_DOC);
  if (isNewerDoc(raw)) throw new Error("conversations.local is newer than this page");
  return parseConversationsDoc(raw);
};

const announce = () =>
  document.dispatchEvent(new CustomEvent(CONVERSATIONS_SAME_TAB_EVENT));

/**
 * The conversation to open for `members`: an existing one-to-one, else a new one saved first.
 * Returns its id, or null when the browser could not save it.
 */
export async function startConversation(
  picked: LocalMember[],
): Promise<string | null> {
  // Trimmed to what the doc keeps, so a save never fails its own read (panel 2026-12-31).
  const members = picked.map(clampMember);
  try {
    const change = await changeLocalDoc(
      CONVERSATIONS_DOC,
      loadForWrite,
      (doc, now) => {
        const existing =
          members.length === 1 ? findDirect(doc, members[0]) : null;
        if (existing) return { doc, result: existing.id };
        const id = `${LOCAL_THREAD_PREFIX}${crypto.randomUUID()}`;
        const conversation: LocalConversation = {
          id,
          kind: members.length === 1 ? "direct" : "group",
          members,
          createdAt: new Date(now).toISOString(),
        };
        return { doc: addConversation(doc, conversation, now), result: id };
      },
    );
    announce();
    return change.saved ? (change.result ?? null) : null;
  } catch {
    return null;
  }
}

/** Delete (soft) or bring back a started conversation; false when it could not be saved. */
export async function setConversationDeleted(id: string, deleted: boolean) {
  try {
    const change = await changeLocalDoc(CONVERSATIONS_DOC, loadForWrite, (doc, now) => ({
      doc: setDeleted(doc, id, deleted ? new Date(now).toISOString() : undefined, now),
    }));
    announce();
    return change.saved;
  } catch {
    return false;
  }
}

/** The root layout's: the list (browser only) and the dialog's open state, as contexts. */
export function useLocalConversationsProvider() {
  const conversations = useSignal<LocalConversation[]>([]);
  const newChatOpen = useSignal(false);
  const ready = useSignal(false);
  useContextProvider(LocalConversationsContext, conversations);
  useContextProvider(LocalConversationsReadyContext, ready);
  useContextProvider(NewChatOpenContext, newChatOpen);
  // Browser only (the document is in this browser), once idle, and on every save here or in
  // another tab; the cleanup removes the listeners.
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(
    ({ cleanup }) => {
      const read = async () => {
        conversations.value = listedConversations(await loadConversationsDoc());
        ready.value = true;
      };
      const again = () => void read();
      document.addEventListener(CONVERSATIONS_SAME_TAB_EVENT, again);
      const stop = onLocalDocChange(CONVERSATIONS_DOC, again);
      cleanup(() => {
        document.removeEventListener(CONVERSATIONS_SAME_TAB_EVENT, again);
        stop();
      });
      void read();
    },
    { strategy: "document-idle" },
  );
  return { conversations, newChatOpen };
}

/** A picked site conversation's member id (`new-chat-host.tsx`): `thread:<thread id>`. */
const SITE_MEMBER = "thread:";

/**
 * A member as the chat draws them: a site account picked from its conversation (Sean) is that
 * account (its avatar, its Contacts page); a typed person's tone is seeded by their email or name.
 */
const toPerson = (m: LocalMember): ChatPerson => {
  const site = m.id?.startsWith(SITE_MEMBER)
    ? findThread(m.id.slice(SITE_MEMBER.length))?.person
    : undefined;
  return site ?? {
    id: m.id ?? `typed:${(m.email ?? m.name).toLowerCase()}`,
    name: m.name,
  };
};

/** A started conversation as the Messages list and thread draw it (`DemoThread`, no messages). */
export function toLocalThread(c: LocalConversation): DemoThread {
  const people = c.members.map(toPerson);
  const title = conversationTitle(c);
  const group = c.kind === "group";
  return {
    id: c.id,
    kind: group ? "group" : "direct",
    person: group ? { id: c.id, name: title, icon: "groups" } : people[0],
    title,
    subtitle: group
      ? `${people.length + 1} people · in this browser`
      : (c.members[0].email ?? "In this browser"),
    members: [ME, ...people],
    unread: 0,
    messages: [],
  };
}
