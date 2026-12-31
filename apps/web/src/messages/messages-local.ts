/**
 * The visitor's SENT MESSAGES, kept in their browser (2026-11-25). Owner: "local changes should
 * get saved locally and then from the service worker dispatched as a sync but we are cutting that
 * part out of this website". One document on the shared seam (`local-store.ts`,
 * `local-first-shared-seam`), so the Messages page, the floating Messages window and the visitor's
 * other tabs show the same conversation, and it survives a reload. Found in Chrome: a message sent
 * in the window was missing from the thread's page (each kept its own component state).
 *
 * Only what the visitor wrote and the assistant's canned replies are stored; the site's own
 * messages come from `content/conversations.ts`. Text only, checked on read (valibot, `strictObject`):
 * a damaged doc reads as empty and is never rewritten on read. The newest `MAX_PER_THREAD` per
 * thread are kept.
 *
 * DELETE (2026-11-25, owner: the owner's welcome message "can be deleted"): the visitor may delete
 * any message in THEIR copy. A stored message the server never had is simply dropped; a site
 * message (or a stored one already synced, admin only) is HIDDEN by id (`hidden`), because the
 * site's data never changes (as Contacts' `hiddenSite`). Undo puts either back (`restoreMessage`).
 * `hiddenAt` / `hiddenSyncedAt` are the hidden list's outbox stamps for admin's sync.
 */
import * as v from "valibot";

export const MESSAGES_DOC = "messages.local";

/** Messages kept per thread (oldest dropped first). */
export const MAX_PER_THREAD = 200;
/** A message's longest body (the composer has no limit of its own). */
export const MAX_BODY = 4000;

/** A stored message: the author is `mine` (the visitor) or the thread's other person. */
export interface StoredMessage {
  id: string;
  body: string;
  createdAt: string;
  mine: boolean;
  /** Outgoing only: "sent" (the assistant, notes to self) or "failed" ("Not sent": no backend). */
  status?: "sent" | "failed";
  /** The server confirmed it (admin app only; never set on the site). */
  synced?: true;
}

export interface MessagesLocalDoc {
  v: 1;
  /** By thread id (`content/conversations.ts`). */
  threads: Record<string, StoredMessage[]>;
  /** Deleted messages the visitor cannot drop (the site's, or synced ones), by thread id. */
  hidden?: Record<string, string[]>;
  /** When `hidden` last changed (its outbox stamp). */
  hiddenAt?: number;
  /** The `hiddenAt` the server confirmed (admin only). */
  hiddenSyncedAt?: number;
  updatedAt: number;
}

/** Hidden ids kept per thread (a thread's site messages are far fewer). */
export const MAX_HIDDEN_PER_THREAD = 500;

const messageId = v.pipe(v.string(), v.minLength(1), v.maxLength(80));
const messageSchema = v.strictObject({
  id: messageId,
  body: v.pipe(v.string(), v.maxLength(MAX_BODY)),
  createdAt: v.pipe(v.string(), v.maxLength(40)),
  mine: v.boolean(),
  status: v.optional(v.picklist(["sent", "failed"])),
  synced: v.optional(v.literal(true)),
});

// zod 4's `.int()` was a SAFE integer (2026-11-25 port): `safeInteger`, not `integer`.
const time = v.pipe(v.number(), v.safeInteger(), v.minValue(0));
const threadKey = v.pipe(v.string(), v.maxLength(80));
const docSchema = v.strictObject({
  v: v.literal(1),
  threads: v.record(
    threadKey,
    v.pipe(v.array(messageSchema), v.maxLength(MAX_PER_THREAD)),
  ),
  hidden: v.optional(
    v.record(
      threadKey,
      v.pipe(v.array(messageId), v.maxLength(MAX_HIDDEN_PER_THREAD)),
    ),
  ),
  hiddenAt: v.optional(time),
  hiddenSyncedAt: v.optional(time),
  updatedAt: time,
});

export const emptyMessagesDoc = (): MessagesLocalDoc => ({
  v: 1,
  threads: {},
  updatedAt: 0,
});

/** The stored doc, or the empty one when missing or not valid. */
export function parseMessagesDoc(raw: unknown): MessagesLocalDoc {
  const parsed = v.safeParse(docSchema, raw);
  return parsed.success
    ? (parsed.output as MessagesLocalDoc)
    : emptyMessagesDoc();
}

/** `doc` with `message` added to `threadId` (a new object; the oldest beyond the cap dropped). */
export function addMessage(
  doc: MessagesLocalDoc,
  threadId: string,
  message: StoredMessage,
  now: number,
): MessagesLocalDoc {
  const list = [...(doc.threads[threadId] ?? []), message].slice(
    -MAX_PER_THREAD,
  );
  return {
    ...doc,
    threads: { ...doc.threads, [threadId]: list },
    updatedAt: now,
  };
}

/** The ids of `threadId`'s deleted messages that are hidden (site or synced ones). */
export const hiddenIn = (doc: MessagesLocalDoc, threadId: string): string[] =>
  doc.hidden?.[threadId] ?? [];

/** What a delete took away, for Undo (`restoreMessage`). */
export type RemovedMessage =
  { kind: "stored"; message: StoredMessage } | { kind: "hidden"; id: string };

/**
 * `doc` without message `id` in `threadId`: an unsynced stored message is dropped; any other (a
 * site message, a synced one) is hidden. Returns the new doc and what to give back on Undo, or
 * the same doc and `null` when it was already gone.
 */
export function deleteMessage(
  doc: MessagesLocalDoc,
  threadId: string,
  id: string,
  now: number,
): { doc: MessagesLocalDoc; removed: RemovedMessage | null } {
  const list = doc.threads[threadId] ?? [];
  const stored = list.find((m) => m.id === id);
  const hidden = hiddenIn(doc, threadId);
  if (!stored && hidden.includes(id)) return { doc, removed: null };
  let next: MessagesLocalDoc = { ...doc, updatedAt: now };
  if (stored)
    next = {
      ...next,
      threads: { ...doc.threads, [threadId]: list.filter((m) => m.id !== id) },
    };
  // The server has it (the site's message, or one admin already sent): hide it.
  if (!stored || stored.synced)
    next = {
      ...next,
      hidden: {
        ...doc.hidden,
        [threadId]: [...hidden, id].slice(-MAX_HIDDEN_PER_THREAD),
      },
      hiddenAt: now,
    };
  return {
    doc: next,
    removed: stored
      ? { kind: "stored", message: stored }
      : { kind: "hidden", id },
  };
}

/** Undo of `deleteMessage`: the stored message back in its place (by time), or un-hidden. */
export function restoreMessage(
  doc: MessagesLocalDoc,
  threadId: string,
  removed: RemovedMessage,
  now: number,
): MessagesLocalDoc {
  const id = removed.kind === "stored" ? removed.message.id : removed.id;
  let next: MessagesLocalDoc = { ...doc, updatedAt: now };
  const hidden = hiddenIn(doc, threadId);
  if (hidden.includes(id))
    next = {
      ...next,
      hidden: { ...doc.hidden, [threadId]: hidden.filter((h) => h !== id) },
      hiddenAt: now,
    };
  if (removed.kind === "stored") {
    const list = doc.threads[threadId] ?? [];
    if (!list.some((m) => m.id === id))
      next = {
        ...next,
        threads: {
          ...doc.threads,
          [threadId]: [...list, removed.message]
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .slice(-MAX_PER_THREAD),
        },
      };
  }
  return next;
}

/** What the admin app would send. */
export interface PendingMessages {
  /** The visitor's messages the server has not confirmed. */
  messages: { threadId: string; message: StoredMessage }[];
  /** The whole hidden list, when it changed since the last confirmed sync; else `null`. */
  hidden: { list: Record<string, string[]>; at: number } | null;
}

export function pendingMessages(doc: MessagesLocalDoc): PendingMessages {
  return {
    // A started conversation's (`l-`, `conversations-local.ts`) never goes: no one is there to
    // receive it (New chat panel finding 9, 2026-12-30).
    messages: Object.entries(doc.threads)
      .filter(([threadId]) => !threadId.startsWith("l-"))
      .flatMap(([threadId, list]) =>
      list
        .filter((m) => m.mine && !m.synced)
        .map((message) => ({ threadId, message })),
    ),
    hidden:
      (doc.hiddenAt ?? 0) > (doc.hiddenSyncedAt ?? 0)
        ? {
            // A started conversation's deletions stay here too (no one to tell).
            list: Object.fromEntries(
              Object.entries(doc.hidden ?? {}).filter(
                ([id]) => !id.startsWith("l-"),
              ),
            ),
            at: doc.hiddenAt!,
          }
        : null,
  };
}

/** After the server confirmed `sent`: those messages marked `synced`, the hidden list too. */
export function markMessagesSynced(
  doc: MessagesLocalDoc,
  sent: PendingMessages,
): MessagesLocalDoc {
  const ids = new Set(sent.messages.map((s) => s.message.id));
  const threads: MessagesLocalDoc["threads"] = {};
  for (const [id, list] of Object.entries(doc.threads))
    threads[id] = list.map((m) =>
      ids.has(m.id) ? { ...m, synced: true as const } : m,
    );
  // Only if the list did not change while it was being sent.
  const hiddenSynced =
    sent.hidden && sent.hidden.at === doc.hiddenAt
      ? { hiddenSyncedAt: sent.hidden.at }
      : {};
  return { ...doc, threads, ...hiddenSynced };
}
