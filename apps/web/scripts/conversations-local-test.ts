/**
 * Unit test for `src/messages/conversations-local.ts` (New chat, 2026-12-30). Run from apps/web:
 *   node --test scripts/conversations-local-test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addConversation,
  clampMember,
  isNewerDoc,
  MAX_CONVERSATIONS,
  emptyConversationsDoc,
  findDirect,
  listedConversations,
  parseConversationsDoc,
  sameMember,
  setDeleted,
  type LocalConversation,
} from "../src/messages/conversations-local.ts";
import { pendingMessages } from "../src/messages/messages-local.ts";

const conv = (id: string, members: LocalConversation["members"], at = "2026-12-30T00:00:00.000Z"): LocalConversation => ({
  id,
  kind: members.length === 1 ? "direct" : "group",
  members,
  createdAt: at,
});

test("the same person: id, else email (case folded), else name only between name-only people", () => {
  assert.equal(sameMember({ id: "a", name: "Alex" }, { id: "a", name: "Al" }), true);
  assert.equal(sameMember({ id: "a", name: "Alex" }, { name: "Alex" }), false);
  assert.equal(sameMember({ name: "K", email: "Kim@Example.org" }, { name: "x", email: "kim@example.org" }), true);
  assert.equal(sameMember({ name: "Alex", email: "a@x.io" }, { name: "Alex" }), false);
  assert.equal(sameMember({ name: "Cami Muñoz" }, { name: "cami munoz" }), true);
});

test("findDirect reuses a one-to-one, never a group, never a deleted one", () => {
  let doc = addConversation(emptyConversationsDoc(), conv("l-1", [{ name: "Kim", email: "kim@example.org" }]), 1);
  doc = addConversation(doc, conv("l-2", [{ name: "Kim", email: "kim@example.org" }, { name: "Jo" }]), 2);
  assert.equal(findDirect(doc, { name: "KIM", email: "KIM@example.org" })?.id, "l-1");
  doc = setDeleted(doc, "l-1", "2026-12-30T01:00:00.000Z", 3);
  assert.equal(findDirect(doc, { name: "Kim", email: "kim@example.org" }), undefined);
  assert.deepEqual(listedConversations(doc).map((c) => c.id), ["l-2"]);
  // Undo brings it back.
  doc = setDeleted(doc, "l-1", undefined, 4);
  assert.equal(findDirect(doc, { name: "Kim", email: "kim@example.org" })?.id, "l-1");
});

test("parse keeps each valid conversation and drops a bad one; not a v1 doc reads as empty", () => {
  const good = conv("l-ok", [{ name: "Kim" }]);
  const doc = parseConversationsDoc({
    v: 1,
    updatedAt: 5,
    conversations: [good, { ...good, id: "not-local" }, { ...good, id: "l-x", members: [] }, "junk"],
  });
  assert.deepEqual(doc.conversations.map((c) => c.id), ["l-ok"]);
  assert.equal(doc.updatedAt, 5);
  assert.deepEqual(parseConversationsDoc({ v: 2, conversations: [good] }).conversations, []);
  assert.deepEqual(parseConversationsDoc(null).conversations, []);
});

test("a started conversation's messages never reach the admin outbox", () => {
  const msg = { id: "m", body: "hi", createdAt: "2026-12-30T00:00:00.000Z", mine: true, status: "failed" as const };
  const pending = pendingMessages({ v: 1, threads: { "l-1": [msg], "sean-perez": [msg] }, updatedAt: 1 });
  assert.deepEqual(pending.messages.map((p) => p.threadId), ["sean-perez"]);
});

test("a long typed name is trimmed on write, so the saved chat still reads back", () => {
  const long = { name: "x".repeat(400), email: `${"y".repeat(300)}@example.org` };
  const doc = addConversation(emptyConversationsDoc(), conv("l-long", [clampMember(long)]), 1);
  assert.deepEqual(parseConversationsDoc(JSON.parse(JSON.stringify(doc))).conversations.map((c) => c.id), ["l-long"]);
});

test("over the cap, deleted chats go before any live one", () => {
  let doc = emptyConversationsDoc();
  doc = addConversation(doc, conv("l-live-old", [{ name: "Old" }]), 1);
  for (let i = 0; i < MAX_CONVERSATIONS; i++) {
    doc = addConversation(doc, conv(`l-d${i}`, [{ name: `D${i}` }]), i + 2);
    doc = setDeleted(doc, `l-d${i}`, "2026-12-31T00:00:00.000Z", i + 2);
  }
  assert.equal(doc.conversations.length, MAX_CONVERSATIONS);
  assert.ok(doc.conversations.some((c) => c.id === "l-live-old"));
});

test("a doc a newer version wrote is recognised (writes refuse it)", () => {
  assert.equal(isNewerDoc({ v: 2, conversations: [] }), true);
  assert.equal(isNewerDoc({ v: 1, conversations: [] }), false);
  assert.equal(isNewerDoc(null), false);
});
