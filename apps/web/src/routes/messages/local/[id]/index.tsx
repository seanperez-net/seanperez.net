import {
  $,
  component$,
  useComputed$,
  useContext,
  useSignal,
  useTask$,
  useVisibleTask$,
  isBrowser,
} from "@qwik.dev/core";
import { useLocation, useNavigate, type DocumentHead } from "@qwik.dev/router";
import { EmptyState, Layout, LoadingIndicator } from "@seanperez/ui";
import { MessagesThread, CONVERSATION_HEADING_ID } from "../../../../components/messages-thread";
import {
  LocalConversationsContext,
  LocalConversationsReadyContext,
  loadConversationsDoc,
  toLocalThread,
} from "../../../../messages/use-local-conversations";
import {
  listedConversations,
  type LocalConversation,
} from "../../../../messages/conversations-local";

/**
 * `/messages/local/<id>/`: a conversation the visitor STARTED (New chat, 2026-12-30), kept in this
 * browser (`messages/conversations-local.ts`). No loader: the server has no such conversation, so
 * it renders the frame and the page reads the browser's copy (as `/contacts/local/<id>/`). `local`
 * is a static folder, so it wins over `[id]`; no site conversation may use the id `local`.
 *
 * A link to this page opens nothing in another browser: it says so instead of a 404.
 */
export default component$(() => {
  const loc = useLocation();
  const nav = useNavigate();
  const listed = useContext(LocalConversationsContext);
  const ready = useContext(LocalConversationsReadyContext);
  // This page's own read, for the moment before the root layout's list is read (it waits for the
  // page to be idle), keyed by the id it was read for (a client navigation reuses this component).
  const read = useSignal<{ id: string; found: LocalConversation | null } | null>(
    null,
  );
  const readFor$ = $(async (id: string) => {
    const found =
      listedConversations(await loadConversationsDoc()).find((c) => c.id === id) ??
      null;
    if (loc.params.id === id) read.value = { id, found };
  });
  // Browser only. Offline, the service worker answers every `/messages/local/<id>/` with one stored
  // page whose router state is the id it was stored for: the address bar has the right one, so go
  // there first (as Contacts' local page); the navigation's task below reads that id.
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(
    () => {
      if (location.pathname !== loc.url.pathname) {
        void nav(location.pathname + location.search, { replaceState: true });
        return;
      }
      return readFor$(loc.params.id);
    },
    { strategy: "document-ready" },
  );
  // A client navigation to another started conversation (the server render's id is read above).
  useTask$(({ track }) => {
    const id = track(() => loc.params.id);
    if (isBrowser) return readFor$(id);
  });
  const conversation = useComputed$(() => {
    const id = loc.params.id;
    // Once the shared list is read it is the truth (a delete in another tab removes it there);
    // before that, this page's read for THIS id; undefined = still loading.
    if (ready.value) return listed.value.find((c) => c.id === id) ?? null;
    return read.value?.id === id ? read.value.found : undefined;
  });
  const thread = useComputed$(() =>
    conversation.value ? toLocalThread(conversation.value) : null,
  );
  return (
    <>
      {thread.value ? (
        <MessagesThread
          key={thread.value.id}
          id={thread.value.id}
          thread={thread.value}
        />
      ) : conversation.value === undefined ? (
        <LoadingIndicator centered aria-label="Loading conversation" />
      ) : (
        <>
          <Layout.PaneHeader
            title="Conversation not found"
            titleId={CONVERSATION_HEADING_ID}
            backHref="/messages/"
            backLabel="Back to messages"
          />
          <Layout.PaneContent>
            <EmptyState
              size="sm"
              icon="chat"
              headline="This conversation isn't in this browser"
              headingLevel="h3"
              description="Chats you start are kept only in the browser you started them in."
              live={false}
            />
          </Layout.PaneContent>
        </>
      )}
    </>
  );
});

export const head: DocumentHead = {
  title: "Conversation · Messages",
  meta: [{ name: "robots", content: "noindex", key: "robots" }],
};
