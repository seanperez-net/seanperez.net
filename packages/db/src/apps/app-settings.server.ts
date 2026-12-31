/**
 * The owner's on / off switch for the site's apps (2026-12-31; plan and panel:
 * `.claude/notes/admin-app-switch-plan-2026-12-31.md`). D1 table `app_setting`: one row per
 * switched app, NO row = on.
 *
 * The site reads `getOffApps` on every page (the root layout's loader), so the answer is kept in
 * THIS isolate's memory for `APP_SETTINGS_TTL_MS`, as `getProfile` does (`profile/profile.server.ts`). A save in
 * the admin cannot clear the site's copy (the admin is another Worker): the site sees a change
 * after its TTL, the edge's 60 s and the loader's 60 s, about 3 minutes in all.
 *
 * Failure: a read error keeps the LAST good answer (an app the owner turned off must not come
 * back on a passing D1 error); with none (the table not migrated yet) every app is on, and that
 * answer is kept for the TTL too, so a missing table costs one failed query a minute, not one per
 * page.
 */
import * as v from "valibot";
import { getDb } from "../client.ts";
import { appSetting } from "../schema.ts";
import { SWITCHABLE_APPS, switchableApp, type SwitchableApp } from "./apps.ts";

export { SWITCHABLE_APPS, switchableApp, type SwitchableApp };

/** How long the site keeps the answer. The site passes 0 in development (`pnpm dev`, e2e), so a
 * switch shows on the next page there. */
export const APP_SETTINGS_TTL_MS = 60_000;

let memo: { off: SwitchableApp[]; at: number; good: boolean } | null = null;

/** Drop the memo (tests; the admin's own save). */
export const forgetAppSettings = () => {
  memo = null;
};

/** The switched rows, checked: unknown ids are ignored. */
async function readOff(db: D1Database): Promise<SwitchableApp[]> {
  const rows = await getDb(db)
    .select({ id: appSetting.app_id, enabled: appSetting.enabled })
    .from(appSetting)
    .all();
  return rows
    .filter((r) => r.enabled === 0 && v.is(switchableApp, r.id))
    .map((r) => r.id as SwitchableApp);
}

/** The apps the owner turned off, as the site shows them (`now` for tests). */
export async function getOffApps(
  db: D1Database,
  { ttlMs = APP_SETTINGS_TTL_MS, now = Date.now() } = {},
): Promise<SwitchableApp[]> {
  if (memo && now - memo.at < ttlMs) return memo.off;
  try {
    const off = await readOff(db);
    memo = { off, at: now, good: true };
    return off;
  } catch (error) {
    console.error("app settings: read failed", error);
    // Keep the last good answer; with none, everything is on.
    const off = memo?.good ? memo.off : [];
    memo = { off, at: now, good: memo?.good ?? false };
    return off;
  }
}

/** For the admin page: each switchable app and whether it is on (read fresh, never memoed). */
export async function getAppSwitches(
  db: D1Database,
): Promise<{ id: SwitchableApp; enabled: boolean }[]> {
  const off = await readOff(db);
  return SWITCHABLE_APPS.map((id) => ({ id, enabled: !off.includes(id) }));
}

/** Turn an app on or off (upsert of its row). */
export async function setAppEnabled(
  db: D1Database,
  id: SwitchableApp,
  enabled: boolean,
): Promise<void> {
  const row = {
    app_id: v.parse(switchableApp, id),
    enabled: enabled ? 1 : 0,
    updated_at: new Date().toISOString(),
  };
  await getDb(db)
    .insert(appSetting)
    .values(row)
    .onConflictDoUpdate({
      target: appSetting.app_id,
      set: { enabled: row.enabled, updated_at: row.updated_at },
    });
  forgetAppSettings();
}
