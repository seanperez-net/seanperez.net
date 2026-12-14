import {
  $,
  component$,
  createContextId,
  useComputed$,
  useContext,
  type QRL,
  type Signal,
} from "@qwik.dev/core";
import {
  EmptyState,
  FullscreenButton,
  IconButton,
  Layout,
  layoutContextId,
  openCompanion,
  useSnackbar,
} from "@seanperez/ui";
import {
  ChatAvatar,
  ChatTypingIndicator,
  MessageComposer,
  MessageList,
} from "@seanperez/chat";
import { hasApp, useMyApps } from "../apps/use-my-apps";
import { OWNER_ACCOUNT } from "../content/accounts";
import { MESSAGES_SEARCH_NOTICE, findThread } from "../content/conversations";
import { DEMO } from "../demo/demo";
import { WIP } from "../demo/wip";
import { usePresence } from "../presence/use-presence";
import {
  ownThreadTitle,
  useProfileOverride,
  withOwnAccount,
} from "../profile/use-profile";
import { CONTACT_COMPANION_ID } from "./contact-panel";
import { ConfirmDialog } from "./contacts-dialogs";
import { MESSAGES_DETAILS_COMPANION } from "./messages-details";
import { SendCheck } from "./send-check";
import { useDemoThread } from "./use-demo-thread";
import { useMessagesSettings } from "./messages-settings";
import type { SiteUpdate } from "../messages/site-updates";

/** The composer's textarea id: the focus target when a conversation is opened. */
export const COMPOSER_ID = "messages-composer";

/** The detail heading (the conversation's name). */
const HEADING_ID = "messages-conversation-title";

/** A Shortcuts view's heading (Mentions, Starred): the focus target when one is opened. */
export const MESSAGES_VIEW_TITLE_ID = "messages-view-title";

/**
 * The conversations read this visit (`routes/messages/layout.tsx` provides it): their unread
 * count shows 0 once opened. Browser memory only: nothing is stored or sent.
 */
export const MessagesReadContext =
  createContextId<Signal<string[]>>("messages-read");

/**
 * One conversation, the Messages app's detail pane: a header (back in single-pane, avatar,
 * name, what it is, the thread's action), the transcript (`MessageList`, an ARIA log), the
 * typing line and the composer, all from `@seanperez/chat`.
 *
 * READ-ONLY DEMO (owner, 2026-11-24: visitors write nothing except the contact form). A send
 * never leaves the browser:
 * - Any thread but the assistant's: the message appears HERE ONLY, marked "Not sent"
 *   (`status: "failed"`), and a snackbar says the account is a demo, with a "Contact" action
 *   that opens the Contact companion (the real way to message the owner). The message shows,
 *   so the visitor sees the app work and the log announces it; "Not sent" says plainly that no
 *   one got it (the second agent's concern with a plain echo).
 * - The assistant's: the message is "Sent" (to this page) and a canned reply STREAMS in word by
 *   word (`streaming`, drawn outside the log), then lands in the log whole: the seam for a real
 *   assistant, with no AI call.
 * Gone on reload or on leaving the conversation (component state). The send is
 * `useDemoThread` (`use-demo-thread.ts`), shared with the floating Messages window.
 *
 * The header (Google Chat's conversation header, measured 2026-11-24, cut to the basics): Back
 * (single-pane), avatar, name, what it is ("Space · 3 members"), then icon buttons: Search in
 * this conversation (a demo notice: not built, PLAN.md; a filter would rewrite the ARIA log),
 * Conversation details (the `messages-details` companion; a device member links to the map),
 * Full screen (`FullscreenButton` on the SCAFFOLD since 2026-12-01, the target `Layout.PaneHeader
 * fullscreen` uses). Since 2026-11-25 the header IS `Layout.PaneHeader` (its `leading` avatar and
 * `subtitle`, owner); what does not fit a narrow pane goes into a More menu (see the JSX).
 * The owner's thread (2026-11-25; was the self thread while the site looked signed in as him) has
 * "Contact me" (opens the Contact me companion, the real way to reach him), unless the visitor
 * removed that app. Each message has Delete (local, confirmed, with Undo: `use-demo-thread.ts`). Google's pop-out,
 * Shared, Threads and Board are left out. A video call (Meet) button, when the header gets one,
 * goes FIRST in the icon-button row, before Search (Google Chat's order); today only the floating
 * window has it, as a demo notice (`messages-window-host.tsx`).
 */
export const MessagesThread = component$<{
  id: string;
  /** A read-only channel's posts from the server (Site updates: `useSiteUpdates`). */
  updates?: SiteUpdate[];
}>(({ id, updates }) => {
  const layout = useContext(layoutContextId);
  const { showSnackbar$ } = useSnackbar();
  const presence = usePresence();
  // The visitor's own edited name on their self thread and avatar (2026-11-24).
  const own = useProfileOverride();
  const settings = useMessagesSettings();
  // Static content; the id was checked by the route's loader.
  const thread = findThread(id)!;
  // The messages and the demo send, shared with the floating Messages window.
  const {
    messages,
    streaming,
    send$,
    askDelete$,
    confirmDelete$,
    confirmOpen,
    needsCheck,
    checkForm,
    checking,
  } = useDemoThread(id, updates);
  const apps = useMyApps();

  const contact$ = $((_: Event, el: HTMLElement) =>
    openCompanion(layout, CONTACT_COMPANION_ID, el),
  );
  // Full screen holds the whole scaffold since 2026-12-01, supporting pane included, so the
  // details open in place (until then this left full screen first).
  const details$ = $((_: Event, el: HTMLElement) =>
    openCompanion(layout, MESSAGES_DETAILS_COMPANION.id, el),
  );
  const search$ = $(() => showSnackbar$({ message: MESSAGES_SEARCH_NOTICE }));
  // DEMO: Contact me in Sean's thread, unless the visitor removed that app.
  const contactMe = useComputed$(
    () =>
      DEMO &&
      thread.person.id === OWNER_ACCOUNT.id &&
      hasApp(apps, "contact"),
  );
  return (
    // The header and the body are the rows of `Layout.DetailPane bleed` itself (its pane-rulers
    // grid with a `minmax(0, 1fr)` body row, layout.css), projected straight in (2026-12-11:
    // this built a second rulers grid by hand, against layout.md "no classes on the parts").
    <>
      {/* M3's app bar inside the pane (rule H5). M3 app bars (read 2026-11-29): "Up to two icon
          buttons can be placed after the headline", one style ("If changing the icon button
          color style to filled or tonal, only use one icon button"), and no overflow menu
          ("Avoid placing an overflow menu in the app bar when possible"). And each control
          once on screen (owner, `account-menu-theme-segmented`):
          - from 600px the companion rail already holds Contact me and the details, so the
            header has Search (WIP builds only) and Full screen;
          - below 600px there is no companion rail: Contact me and the details, two plain icon
            buttons (no full screen: iPhone Safari has none, and a phone pane is the screen).
          Show / hide by `class` on the button itself (rule U6), no wrapper (2026-11-29, owner:
          "why are the icon buttons so nested"). */}
      <Layout.PaneHeader
        title={ownThreadTitle(thread, own.fields)}
        titleId={HEADING_ID}
        subtitle={thread.subtitle}
        backHref="/messages/"
        backLabel="Back to messages"
        leading={
          <ChatAvatar
            person={withOwnAccount(thread.person, presence.shown, own.fields)}
          />
        }
      >
        {/* DEMO: Contact me opens the Contact me companion, which only the layer has. */}
        {contactMe.value && (
          <IconButton
            class="sm:hidden"
            icon="waving_hand"
            label="Contact me"
            aria-controls={layout.supportId}
            data-layout-opens-support
            onClick$={contact$}
          />
        )}
        <IconButton
          class="sm:hidden"
          icon={MESSAGES_DETAILS_COMPANION.icon}
          label={MESSAGES_DETAILS_COMPANION.label}
          aria-controls={layout.supportId}
          data-layout-opens-support
          onClick$={details$}
        />
        {/* DEMO: Search only says "not built yet"; WIP: only with the release switch on
            (`demo/wip.ts`), so production builds have no button. */}
        {DEMO && WIP && (
          <IconButton
            class="max-sm:hidden"
            icon="search"
            label="Search in this conversation"
            onClick$={search$}
          />
        )}
        <FullscreenButton class="max-sm:hidden" targetId={layout.scaffoldId} />
      </Layout.PaneHeader>

      {/* The detail's ONE body element: transcript, typing line, composer. */}
      <div class="flex min-h-0 flex-col gap-2">
        {/* A new log per conversation: this component is the `[id]` route's, keyed by it. A
            read-only channel with no posts (none published, or the database unreachable) says
            so instead of an empty log. */}
        {thread.readOnly && messages.value.length === 0 ? (
          <div class="grid flex-1 place-items-center">
            <EmptyState
              size="sm"
              icon="article"
              headline="No updates yet"
              headingLevel="h3"
              live={false}
            />
          </div>
        ) : (
          <MessageList
            messages={messages.value}
            streaming={streaming.value}
            label={`Messages with ${ownThreadTitle(thread, own.fields)}`}
            onDelete$={askDelete$}
            density={settings.value.density}
          />
        )}

        <ChatTypingIndicator
          name={streaming.value ? thread.person.name : null}
          kind="replying"
        />

        {/* Sean's thread with an unverified session: the security check (`send-check.tsx`). */}
        {needsCheck.value && (
          <SendCheck form={checkForm} pending={checking.value} />
        )}

        {/* Read-only (Site updates): a note in the composer's place, nothing to send. */}
        <MessageComposer
          id={COMPOSER_ID}
          onSend$={send$}
          readOnly={thread.readOnly}
          placeholder={
            thread.kind === "assistant"
              ? "Ask the assistant"
              : `Message ${ownThreadTitle(thread, own.fields)}`
          }
        />
      </div>
      <DeleteMessageDialog open={confirmOpen} onConfirm$={confirmDelete$} />
    </>
  );
});

/** Asks before a message is deleted (it can be undone right after, from the snackbar). */
export const DeleteMessageDialog = component$<{
  open: Signal<boolean>;
  onConfirm$: QRL<() => void>;
}>(({ open, onConfirm$ }) => (
  <ConfirmDialog
    open={open}
    title="Delete this message?"
    description="It's deleted in this browser only."
    confirmLabel="Delete"
    onConfirm$={onConfirm$}
  />
));
