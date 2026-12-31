/**
 * The conversations the visitor STARTED (New chat, 2026-12-30), kept in their browser. Plan and
 * RULE 3 panel: `.claude/notes/messages-new-chat-plan-2026-12-29.md` ("Revised v1 scope").
 *
 * A doc of its OWN (`conversations.local`), not a v2 of `messages.local`: that doc is a
 * `strictObject` with `v: literal(1)`, so an old tab would read a v2 as empty and its next save
 * would write empty + one message over it (panel finding 1, all three). The MESSAGES in these
 * conversations stay in `messages.local` `threads`, under the conversation's id (`l-<uuid>`, within
 * its 80-character key).
 *
 * Nothing here reaches anyone: a message in a started conversation is saved and marked "Not sent"
 * (there is no backend for other people). Not in `sync-docs.ts`, and `pendingMessages` leaves its
 * threads out (panel finding 9): only Contact me reaches Sean.
 *
 * Checked on read (rule S5): per record, so one bad record never loses the others; a doc that is
 * not an object reads as empty and is never rewritten on read. Delete is soft (`deletedAt`, Undo).
 * Plain TS, no DOM.
 */
import * as v from "valibot";

export const CONVERSATIONS_DOC = "conversations.local";

/** Every started conversation's id starts with this (a thread key the site's list never uses). */
export const LOCAL_THREAD_PREFIX = "l-";

/** People in one conversation besides the visitor (a group of 20 with them; e-store's cap). */
export const MAX_MEMBERS = 19;
/** Conversations kept (the deleted ones go first, then the oldest). */
export const MAX_CONVERSATIONS = 200;
/** A member's longest name and email, kept on write too (`clampMember`), so a save never fails its own read. */
export const MAX_NAME = 120;
export const MAX_EMAIL = 254;

/** Someone in a started conversation: a known person (`id`) or typed text. */
export interface LocalMember {
  /** A contact or site account id; absent for a typed name or email. */
  id?: string;
  name: string;
  email?: string;
}

export interface LocalConversation {
  id: string;
  /** One other person: `direct`; two or more: `group` (Google Chat's group DM). */
  kind: "direct" | "group";
  members: LocalMember[];
  createdAt: string;
  /** Soft delete (Undo); a deleted one is not listed. */
  deletedAt?: string;
}

export interface ConversationsLocalDoc {
  v: 1;
  conversations: LocalConversation[];
  updatedAt: number;
}

const text = (max: number) =>
  v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(max));
const memberSchema = v.strictObject({
  id: v.optional(v.pipe(v.string(), v.minLength(1), v.maxLength(80))),
  name: text(MAX_NAME),
  email: v.optional(v.pipe(v.string(), v.maxLength(MAX_EMAIL))),
});
const iso = v.pipe(v.string(), v.maxLength(40));
const conversationSchema = v.strictObject({
  id: v.pipe(v.string(), v.startsWith(LOCAL_THREAD_PREFIX), v.maxLength(80)),
  kind: v.picklist(["direct", "group"]),
  members: v.pipe(
    v.array(memberSchema),
    v.minLength(1),
    v.maxLength(MAX_MEMBERS),
  ),
  createdAt: iso,
  deletedAt: v.optional(iso),
});
const time = v.pipe(v.number(), v.safeInteger(), v.minValue(0));

export const emptyConversationsDoc = (): ConversationsLocalDoc => ({
  v: 1,
  conversations: [],
  updatedAt: 0,
});

/** The stored doc: each valid conversation kept, any other dropped; empty when not a v1 doc. */
export function parseConversationsDoc(raw: unknown): ConversationsLocalDoc {
  if (!raw || typeof raw !== "object") return emptyConversationsDoc();
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || !Array.isArray(r.conversations))
    return emptyConversationsDoc();
  const conversations: LocalConversation[] = [];
  for (const c of r.conversations.slice(0, MAX_CONVERSATIONS)) {
    const parsed = v.safeParse(conversationSchema, c);
    if (parsed.success) conversations.push(parsed.output as LocalConversation);
  }
  const at = v.safeParse(time, r.updatedAt);
  return { v: 1, conversations, updatedAt: at.success ? at.output : 0 };
}

/** Case and accents folded, for matching typed names. */
const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * Whether two people are the same one (panel finding 4): by id when both have one, else by email,
 * else by name only between two name-only people (two typed "Alex"es are one; a typed "Alex" is
 * never merged into the contact Alex Rivera).
 */
export function sameMember(a: LocalMember, b: LocalMember): boolean {
  if (a.id || b.id) return a.id === b.id;
  if (a.email || b.email)
    return !!a.email && !!b.email && fold(a.email) === fold(b.email);
  return fold(a.name) === fold(b.name);
}

/** The listed (not deleted) conversations, newest first. */
export const listedConversations = (doc: ConversationsLocalDoc) =>
  doc.conversations
    .filter((c) => !c.deletedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** An existing one-to-one conversation with `member`, if there is one (Google reuses it). */
export const findDirect = (doc: ConversationsLocalDoc, member: LocalMember) =>
  listedConversations(doc).find(
    (c) => c.kind === "direct" && sameMember(c.members[0], member),
  );

/** `doc` with a new conversation (direct for one person, group for more) first. */
export function addConversation(
  doc: ConversationsLocalDoc,
  conversation: LocalConversation,
  now: number,
): ConversationsLocalDoc {
  let all = [conversation, ...doc.conversations];
  // Over the cap: deleted ones go first (newest kept), then the oldest live ones.
  if (all.length > MAX_CONVERSATIONS) {
    const live = all.filter((c) => !c.deletedAt);
    const gone = all.filter((c) => c.deletedAt);
    all = [...live, ...gone].slice(0, MAX_CONVERSATIONS);
  }
  return { ...doc, conversations: all, updatedAt: now };
}

/** A member trimmed to what the schema keeps (a long typed name, a 500-character contact name). */
export const clampMember = (m: LocalMember): LocalMember => ({
  ...(m.id ? { id: m.id.slice(0, 80) } : {}),
  name: m.name.trim().slice(0, MAX_NAME) || "?",
  ...(m.email ? { email: m.email.trim().slice(0, MAX_EMAIL) } : {}),
});

/**
 * Whether a stored value is a NEWER version of this doc (`v` above 1): a write must not replace
 * it (it would erase what a newer tab saved; rule S8, plan panel finding 1).
 */
export const isNewerDoc = (raw: unknown) =>
  !!raw &&
  typeof raw === "object" &&
  typeof (raw as { v?: unknown }).v === "number" &&
  (raw as { v: number }).v > 1;

/** Soft delete, or Undo of it (`deletedAt` set or cleared). */
export function setDeleted(
  doc: ConversationsLocalDoc,
  id: string,
  deletedAt: string | undefined,
  now: number,
): ConversationsLocalDoc {
  return {
    ...doc,
    conversations: doc.conversations.map((c) => {
      if (c.id !== id) return c;
      const rest = { ...c };
      delete rest.deletedAt;
      return deletedAt ? { ...rest, deletedAt } : rest;
    }),
    updatedAt: now,
  };
}

/** The title the list and the header show: the names, as Google's group DMs do. */
export const conversationTitle = (c: LocalConversation) =>
  c.members.map((m) => m.name).join(", ");

export const isLocalThread = (id: string) => id.startsWith(LOCAL_THREAD_PREFIX);
