/**
 * Unit test for the admin's app switch (`src/apps/app-settings.server.ts`, 2026-12-31) on a REAL
 * local D1 with the real migrations (`src/testing/d1.ts`). Run from packages/db:
 *   node --test scripts/app-settings-test.ts
 */
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import {
  forgetAppSettings,
  getAppSwitches,
  getOffApps,
  setAppEnabled,
  type SwitchableApp,
} from "../src/apps/app-settings.server.ts";
import { createTestD1 } from "../src/testing/d1.ts";

const testD1 = await createTestD1();
after(() => testD1.dispose());
beforeEach(() => forgetAppSettings());

/** A database whose every query fails, as D1 does before the migration (no table). */
const failing = {
  prepare() {
    throw new Error("D1_ERROR: no such table: app_setting");
  },
} as unknown as D1Database;

test("no row = on; off, then on again (the upsert keeps one row)", async () => {
  const db = await testD1.reset();
  assert.deepEqual(await getOffApps(db, { ttlMs: 0 }), []);
  assert.deepEqual(await getAppSwitches(db), [
    { id: "messages", enabled: true },
  ]);
  await setAppEnabled(db, "messages", false);
  assert.deepEqual(await getOffApps(db, { ttlMs: 0 }), ["messages"]);
  assert.deepEqual(await getAppSwitches(db), [
    { id: "messages", enabled: false },
  ]);
  await setAppEnabled(db, "messages", true);
  assert.deepEqual(await getOffApps(db, { ttlMs: 0 }), []);
  const rows = await db
    .prepare("SELECT count(*) AS n FROM app_setting")
    .first<{ n: number }>();
  assert.equal(rows?.n, 1);
});

test("an unknown id is refused on write and ignored on read", async () => {
  const db = await testD1.reset();
  await assert.rejects(setAppEnabled(db, "maps" as SwitchableApp, false));
  await db
    .prepare(
      "INSERT INTO app_setting (app_id, enabled, updated_at) VALUES ('maps', 0, 'x')",
    )
    .run();
  assert.deepEqual(await getOffApps(db, { ttlMs: 0 }), []);
});

test("the memo: kept for the TTL, read again after it", async () => {
  const db = await testD1.reset();
  assert.deepEqual(await getOffApps(db, { now: 1_000 }), []);
  await db
    .prepare(
      "INSERT INTO app_setting (app_id, enabled, updated_at) VALUES ('messages', 0, 'x')",
    )
    .run();
  assert.deepEqual(await getOffApps(db, { now: 30_000 }), []);
  assert.deepEqual(await getOffApps(db, { now: 62_000 }), ["messages"]);
});

test("a read error keeps the last good answer; with none (no table yet), every app is on", async () => {
  const db = await testD1.reset();
  await setAppEnabled(db, "messages", false);
  assert.deepEqual(await getOffApps(db, { ttlMs: 0 }), ["messages"]);
  assert.deepEqual(await getOffApps(failing, { ttlMs: 0 }), ["messages"]);
  forgetAppSettings();
  assert.deepEqual(await getOffApps(failing, { ttlMs: 0 }), []);
  // The failed answer is kept for the TTL (one failed query a minute, not one per page): inside it
  // even the working database is not asked.
  assert.deepEqual(await getOffApps(db, { now: Date.now() + 1_000 }), []);
});

test("on a real D1 without the table (deployed before the migration): every app on, no throw", async () => {
  const db = await testD1.reset();
  await db.prepare("ALTER TABLE app_setting RENAME TO app_setting_away").run();
  try {
    assert.deepEqual(await getOffApps(db, { ttlMs: 0 }), []);
    await assert.rejects(getAppSwitches(db));
  } finally {
    await db
      .prepare("ALTER TABLE app_setting_away RENAME TO app_setting")
      .run();
  }
});
