import { component$, type PropsOf, type QRL } from "@qwik.dev/core";
import { Icon, Menu, type IconName } from "@seanperez/ui";
import { tv } from "tailwind-variants/lite";
import { chatLabels, fillLabel, type ChatLabels } from "../../labels";
import type {
  ChatDensity,
  ChatMessage,
  ChatMessageStatus,
} from "../../types";
import { CHAT_LOCALE, CHAT_TIME_ZONE, formatMessageTime } from "../../utils";
import { ChatAvatar } from "../conversation-item/conversation-item";
import {
  ChatMessageEmbeds,
  renderChatBody,
} from "../message-embeds/message-embeds";

/**
 * One message as a bubble: incoming at the start, outgoing at the end (logical, so it flips in
 * RTL). NEW, not in e-store: its `MessageList` draws flat rows. M3 has no chat or bubble
 * component. The anatomy follows Google Chat's web DMs (measured in Chrome 2026-11-24, see the
 * `.md`): a group of one author's messages opens with a HEADER line (incoming: a 32dp avatar in
 * the start column and "Name · time"; outgoing: the time at the end), the bubbles under it
 * without times; corners 20dp (`lg-increased`), the author's side 4dp (`xs`) where a bubble joins
 * the one above. Colours stay M3 role pairs (outgoing `primary-container` /
 * `on-primary-container`, incoming `surface-container-high` / `on-surface`): Google's own
 * values come from its baseline scheme, ours from the theme's seed.
 *
 * `groupStart`: the first of a run by one author (`startsGroup`): the header, more space above.
 * `showStatus`: the status line (the host sets it on the viewer's LAST message); a `failed`
 * message always shows it ("Not sent" must stay on every message that was not sent).
 * `onDelete$` (2026-11-25): the message's ACTIONS menu, e-store's pattern (`@estore/chat`
 * `message-list.tsx`: a `more_vert` `Menu.Trigger look="icon" size="xs"` (a 32dp circle, 2026-11-29), shown on hover or
 * focus, `Menu.Item` with an icon), cut to Delete. Beside the bubble, on its inner side. Always
 * shown on a coarse pointer (no hover there). The host confirms and deletes.
 */
export const messageBubbleVariants = tv({
  // No class here is overridden by a variant (`tailwind-variants/lite` does not merge
  // conflicting utilities): alignment lives in the `mine` variants only.
  slots: {
    // Incoming: a 32dp avatar column, then the bubbles. Outgoing: one column at the end.
    root: "group/message grid min-w-0 gap-x-2",
    avatar: "row-span-3 pt-0.5",
    header:
      "flex items-baseline gap-2 px-1 pb-1 text-label-small text-on-surface-variant",
    name: "text-label-large text-on-surface",
    // The bubble and its actions on one line. The actions are a column at the row's END on
    // every message, the composer's Send above them: a 40dp button 4dp in from the margin, as
    // Send sits in its field (owner 2026-12-14: "the send icon lines up with the delete icons",
    // the messages "margin to margin"). The bubble takes the rest (was capped at 85%).
    // The columns come from `actions` below: the actions column is 44px whenever the row has
    // actions, also while a reply streams in (no re-wrap when its menu appears; RULE 3 panel).
    line: "grid w-full min-w-0 items-center gap-x-1",
    bubble: [
      "max-w-[40rem]",
      "text-body-large wrap-break-word whitespace-pre-wrap",
    ],
    // e-store's: hidden until the message is hovered or holds focus (or its menu is open);
    // always there on a touch screen.
    actions: [
      "col-start-2 flex pe-1 opacity-0 transition-opacity motion-reduce:transition-none",
      "group-hover/message:opacity-100 focus-within:opacity-100",
      "has-[[aria-expanded=true]]:opacity-100 pointer-coarse:opacity-100",
    ],
    // The link cards: the bubbles' column and width, on the author's side.
    embeds: "w-full max-w-[min(28rem,85%)]",
    meta: "flex items-center gap-1 px-1 pt-0.5 text-label-small text-on-surface-variant",
    caret: [
      "ms-0.5 inline-block h-[1em] w-0.5 translate-y-0.5 bg-current align-baseline",
      "animate-pulse motion-reduce:animate-none",
    ],
  },
  variants: {
    mine: {
      true: {
        root: "grid-cols-[minmax(0,1fr)] justify-items-end",
        header: "justify-end",
        embeds: "justify-self-end",
        bubble: "justify-self-end",
        meta: "justify-end",
      },
      false: {
        // The second column is the bubbles; the avatar (or nothing) holds the first.
        root: "grid-cols-[2rem_minmax(0,1fr)] [&>*:not([data-chat-avatar])]:col-start-2",
        embeds: "justify-self-start",
        bubble: "justify-self-start",
      },
    },
    // Messages settings "Density" (2026-12-01, owner; e-store `ChatDensity`): `comfortable`
    // (Google Chat's default) = the bubbles; `compact` = e-store's flat rows, every message on
    // the start side, the author once per run, less space. The host passes `mine: false` for a
    // compact row (one side).
    compact: {
      false: { bubble: "rounded-lg-increased px-4 py-2" },
      true: { bubble: "px-1 text-on-surface" },
    },
    groupStart: { true: {}, false: {} },
    // The row has its actions column (the host passed `onDelete$`).
    actions: {
      true: { line: "grid-cols-[minmax(0,1fr)_--spacing(11)]" },
      false: { line: "grid-cols-[minmax(0,1fr)]" },
    },
  },
  compoundVariants: [
    // The time, status and cards end where the bubble does: before the actions column and its
    // gap (40 + 4 + 4 = 48; RULE 3 panel 2026-12-14). Without actions, at the row's end.
    {
      mine: true,
      actions: true,
      class: { header: "pe-12", embeds: "pe-12", meta: "pe-12" },
    },
    { compact: false, groupStart: true, class: { root: "pt-4" } },
    { compact: false, groupStart: false, class: { root: "pt-0.5" } },
    { compact: true, groupStart: true, class: { root: "pt-3" } },
    {
      compact: false,
      mine: true,
      class: {
        bubble: [
          "bg-primary-container text-on-primary-container",
          // Its chips (`message-embeds`) take the bubble's accent, not a neutral pill that reads
          // as a hole in it (owner 2026-12-30).
          "[&_[data-chat-ref]]:bg-primary [&_[data-chat-ref]]:text-on-primary",
          "[&_[data-chat-ref]]:before:bg-on-primary",
        ],
      },
    },
    {
      compact: false,
      mine: false,
      class: {
        bubble: [
          "bg-surface-container-high text-on-surface",
          // Its chips: `surface`, a step away from this bubble in light and dark.
          "[&_[data-chat-ref]]:bg-surface",
        ],
      },
    },
    // The corner on the author's side joins the bubble to the one above it.
    {
      compact: false,
      mine: true,
      groupStart: false,
      class: { bubble: "rounded-se-xs" },
    },
    {
      compact: false,
      mine: false,
      groupStart: false,
      class: { bubble: "rounded-ss-xs" },
    },
  ],
  defaultVariants: { mine: false, groupStart: true, compact: false },
});

/** The status line's icon and its words (the icon is decorative; the words are spoken). */
const STATUS: Record<
  ChatMessageStatus,
  { icon: IconName; label: keyof ChatLabels }
> = {
  sending: { icon: "schedule", label: "statusSending" },
  sent: { icon: "check", label: "statusSent" },
  delivered: { icon: "done_all", label: "statusDelivered" },
  read: { icon: "done_all", label: "statusRead" },
  failed: { icon: "error", label: "statusFailed" },
};

export type ChatMessageBubbleProps = Omit<PropsOf<"li">, "children" | "ref"> & {
  message: ChatMessage;
  /** The first of a run by one author: the header line, no joined corner. Default `true`. */
  groupStart?: boolean;
  /** Show the status line (the viewer's last message). `failed` shows it anyway. Default `true`. */
  showStatus?: boolean;
  /** `comfortable` (default): bubbles, the viewer's at the end; `compact`: flat rows on one side. */
  density?: ChatDensity;
  /** `li` in a `MessageList`'s `<ol>`; `div` for the streaming bubble outside it. */
  as?: "li" | "div";
  /** Shows the message's actions menu with Delete; called with the message's id. */
  onDelete$?: QRL<(id: string) => void>;
  moreIcon?: IconName;
  deleteIcon?: IconName;
  labels?: Partial<ChatLabels>;
  locale?: string;
  timeZone?: string;
};

export const ChatMessageBubble = component$<ChatMessageBubbleProps>(
  ({
    message: m,
    groupStart = true,
    showStatus = true,
    density = "comfortable",
    as = "li",
    onDelete$,
    moreIcon = "more_vert",
    deleteIcon = "delete",
    labels,
    locale = CHAT_LOCALE,
    timeZone = CHAT_TIME_ZONE,
    class: className,
    ...rest
  }) => {
    const L = chatLabels(labels);
    const compact = density === "compact";
    // The side it is drawn on: compact rows are all on the start side.
    const end = m.mine && !compact;
    const s = messageBubbleVariants({
      mine: end,
      groupStart,
      compact,
      actions: !!onDelete$,
    });
    const status =
      m.mine && m.status && (showStatus || m.status === "failed")
        ? STATUS[m.status]
        : null;
    const time = (
      <time dateTime={m.createdAt}>
        {formatMessageTime(m.createdAt, locale, timeZone)}
      </time>
    );
    // One element either way; typed as the `li` (its attributes are a subset of a div's).
    const Tag = as as "li";
    return (
      <Tag
        {...rest}
        data-chat-message={m.id}
        data-mine={m.mine ? "" : undefined}
        data-status={m.status}
        data-streaming={m.streaming ? "" : undefined}
        aria-busy={m.streaming ? "true" : undefined}
        class={[s.root(), className]}
      >
        {!end && groupStart && (
          <div data-chat-avatar="" class={s.avatar()}>
            <ChatAvatar person={m.author} size="appbar" />
          </div>
        )}
        {/* The group's header: who and when. Hidden from assistive tech: the body below says
            who (sr-only) and the time is read from the meta of each message instead. */}
        {groupStart && (
          <p aria-hidden="true" class={s.header()}>
            {!end && (
              <span class={s.name()}>{m.mine ? L.you : m.author.name}</span>
            )}
            {time}
          </p>
        )}
        <div class={s.line()}>
          <p class={s.bubble()}>
            {/* The sender in words: side and colour say nothing to a screen reader, and a
              grouped bubble shows no name. Then the time, which the header shows only once. */}
            <span class="sr-only">
              {m.mine ? L.you : m.author.name},{" "}
              {formatMessageTime(m.createdAt, locale, timeZone)}:{" "}
            </span>
            {/* Links and chips (2026-11-24, `message-embeds`); a streaming reply stays plain
              text until it lands whole. */}
            {m.streaming ? m.body : renderChatBody(m, labels)}
            {m.streaming && <span aria-hidden="true" class={s.caret()} />}
          </p>
          {onDelete$ && !m.streaming && (
            <div data-chat-actions="" class={s.actions()}>
              <Menu.Root>
                <Menu.Trigger
                  look="icon"
                  size="sm"
                  aria-label={fillLabel(L.messageActions, {
                    name: m.mine ? L.you : m.author.name,
                  })}
                >
                  <Icon name={moreIcon} />
                </Menu.Trigger>
                {/* Opens away from the bubble: toward the column's middle (seen in Chrome 2026-11-25:
                  e-store's `end` covered an incoming bubble's text). */}
                <Menu.Content align={end ? "end" : "start"}>
                  <Menu.Item
                    data-chat-delete={m.id}
                    onClick$={() => onDelete$(m.id)}
                  >
                    <Icon name={deleteIcon} size="sm" />
                    <span class="ms-3">{L.deleteMessage}</span>
                  </Menu.Item>
                </Menu.Content>
              </Menu.Root>
            </div>
          )}
        </div>
        {/* Link cards UNDER the bubble, outside its `<p>` (block content) and its sr-only
            prefix; each card is one link, none nested in the bubble's. */}
        {!m.streaming && !!m.embeds?.length && (
          <div class={s.embeds()}>
            <ChatMessageEmbeds embeds={m.embeds} labels={labels} />
          </div>
        )}
        {status && (
          <p class={s.meta()}>
            <Icon name={status.icon} size="xs" />
            <span>{L[status.label]}</span>
          </p>
        )}
      </Tag>
    );
  },
);
