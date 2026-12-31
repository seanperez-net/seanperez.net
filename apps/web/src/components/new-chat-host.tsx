import {
  $,
  component$,
  isBrowser,
  useContext,
  useSignal,
  useTask$,
} from "@qwik.dev/core";
import { useNavigate } from "@qwik.dev/router";
import { useSnackbar } from "@seanperez/ui";
import {
  ChatNewChat,
  type ChatRecipient,
  type ChatSuggestion,
} from "@seanperez/chat";
import {
  THREADS,
  localMessagesHref,
  messagesHref,
} from "../content/conversations";
import { loadBook } from "../contacts/local-book-store";
import { liveContacts } from "../contacts/local-book";
import { ACCOUNTS } from "../content/accounts";
import { MAX_MEMBERS, type LocalMember } from "../messages/conversations-local";
import {
  NewChatOpenContext,
  startConversation,
} from "../messages/use-local-conversations";

/** A site conversation's suggestion id: picking it alone opens that conversation. */
const SITE_PREFIX = "thread:";

/** The site's own one-to-one conversations (Sean, your notes, the assistant in WIP builds). */
const SITE_SUGGESTIONS: ChatSuggestion[] = THREADS.filter(
  (t) => t.kind === "direct" || t.kind === "self" || t.kind === "assistant",
).map((t) => ({
  ...t.person,
  id: `${SITE_PREFIX}${t.id}`,
  name:
    t.kind === "self" ? `${t.person.name} (notes to yourself)` : t.person.name,
  presence: null,
}));

/** The site accounts' contact ids (a local contact with one of these as `siteId` edits it). */
const ACCOUNT_CONTACTS = new Set(
  ACCOUNTS.map((a) => a.contactId).filter((id): id is string => !!id),
);

/** Saving failed (no storage, or it is full). */
const NOT_SAVED = "This browser couldn't save the chat.";

/**
 * Messages' New chat (2026-12-30): the `@seanperez/chat` dialog, filled with this visitor's people
 * and started here. One per page (the root layout's `AppDrawer`), opened from the drawer's create
 * button or the list pane's (`NewChatOpenContext`).
 *
 * Who is suggested: the site's conversations (Sean, your own notes, the assistant) and the
 * contacts in THIS browser's book (`contacts.local`, read when the dialog opens; a contact that
 * edits a site account is that account). Starting (plan "Revised v1 scope"): Sean or your notes alone opens that
 * conversation; one other person opens your existing chat with them or a new one; two or more
 * make a group. Nothing is sent anywhere (`conversations-local.ts`).
 */
export const NewChatHost = component$(() => {
  const open = useContext(NewChatOpenContext);
  const nav = useNavigate();
  const { showSnackbar$ } = useSnackbar();
  const people = useSignal<ChatSuggestion[]>(SITE_SUGGESTIONS);

  // The book is read when the dialog opens (browser only), so a contact added since shows.
  useTask$(async ({ track }) => {
    if (!track(open) || !isBrowser) return;
    const book = await loadBook();
    const contacts: ChatSuggestion[] = liveContacts(book)
      // A contact that edits a site account (Sean, the assistant) is that account's row above.
      .filter((c) => !(c.siteId && ACCOUNT_CONTACTS.has(c.siteId)) && c.name.trim())
      .map((c) => ({
        id: c.id,
        name: c.name,
        email: c.emails[0]?.value || undefined,
      }));
    people.value = [...SITE_SUGGESTIONS, ...contacts];
  });

  const start$ = $(async (picked: ChatRecipient[]) => {
    // Your own notes only make sense alone.
    const others =
      picked.length > 1
        ? picked.filter((p) => p.id !== `${SITE_PREFIX}you`)
        : picked;
    const only = others.length === 1 ? others[0] : null;
    if (only?.id?.startsWith(SITE_PREFIX)) {
      await nav(messagesHref(only.id.slice(SITE_PREFIX.length)));
      return;
    }
    const members: LocalMember[] = others.map((p) => ({
      ...(p.id ? { id: p.id } : {}),
      name: p.id?.startsWith(SITE_PREFIX)
        ? p.name.replace(/ \(notes to yourself\)$/, "")
        : p.name,
      ...(p.email ? { email: p.email } : {}),
    }));
    const id = await startConversation(members);
    if (!id) {
      await showSnackbar$({ message: NOT_SAVED });
      return;
    }
    await nav(localMessagesHref(id));
  });

  return (
    <ChatNewChat
      open={open}
      suggestions={people.value}
      max={MAX_MEMBERS}
      onStart$={start$}
    />
  );
});
