import { expect, test, type Page } from "@playwright/test";
import { setAppEnabled } from "@seanperez/db/apps/app-settings.server";
import { withLocalD1 } from "./local-d1";

/**
 * The owner's Messages switch (admin Apps page, D1 `app_setting`, 2026-12-31; plan:
 * `.claude/notes/admin-app-switch-plan-2026-12-31.md`). Written straight to the local D1 (the
 * admin page's own write is `apps/admin/e2e/admin-apps.spec.ts`). Dev server only: there the site
 * reads the setting on every request; a built worker keeps it a minute (`APP_SETTINGS_TTL_MS`,
 * unit-tested in `packages/db/scripts/app-settings-test.ts`).
 *
 * The local D1 is SHARED with apps/admin: never run this suite and the admin's at the same time
 * (either one turning Messages off breaks the other's Messages tests).
 */
test.describe.configure({ mode: "serial" });

/** `pnpm dev` answers the dev mail log; a build has none (as `release-wip-hidden.spec.ts`). */
const isDevServer = async (page: Page) =>
  (await page.request.get("/api/dev-mail?to=nobody@example.com")).status() ===
  200;

const setMessages = (enabled: boolean) =>
  withLocalD1((db) => setAppEnabled(db, "messages", enabled));

const searchHits = async (page: Page) =>
  JSON.stringify(await (await page.request.get("/api/search?q=messages")).json());

test.afterEach(async () => {
  await setMessages(true);
});

test("Messages off: its pages are 404s and nothing links to it; on again: all back", async ({
  page,
}) => {
  test.skip(!(await isDevServer(page)), "a built worker keeps the setting a minute");
  await setMessages(true);

  // On: every thing the switch hides is there (so the checks below are not vacuous).
  await page.goto("/contacts/sean-perez/");
  await expect(page.getByRole("heading", { name: "Sean Perez" }).first()).toBeVisible();
  await expect(page.locator('a[href^="/messages/"]').first()).toBeAttached();
  await expect(page.getByRole("button", { name: "Message", exact: true })).toBeVisible();
  expect(await searchHits(page)).toContain("/messages/");
  // Something in this browser's storage, to see the switch leave it alone.
  await page.evaluate(() => localStorage.setItem("e2e-switch-kept", "1"));

  await setMessages(false);
  for (const path of ["/messages/", "/messages/sean-perez/", "/messages/local/l-x/"]) {
    expect((await page.request.get(path)).status(), path).toBe(404);
  }
  await page.goto("/contacts/sean-perez/");
  await expect(page.getByRole("heading", { name: "Sean Perez" }).first()).toBeVisible();
  await expect(page.locator('a[href^="/messages/"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Message", exact: true })).toHaveCount(0);
  await expect(page.getByText("Recent interactions")).toHaveCount(0);
  expect(await searchHits(page)).not.toContain("/messages/");

  await setMessages(true);
  await page.goto("/contacts/sean-perez/");
  // The rail (from 600px) and the drawer (in the page at every width) link to it again.
  await expect(page.locator('a[href="/messages/"]').first()).toBeAttached();
  await expect(page.getByRole("button", { name: "Message", exact: true })).toBeVisible();
  expect((await page.request.get("/messages/")).status()).toBe(200);
  expect(await page.evaluate(() => localStorage.getItem("e2e-switch-kept"))).toBe("1");
});

test("a recent search inside Messages is hidden while it is off, and back after", async ({
  page,
}) => {
  test.skip(!(await isDevServer(page)), "a built worker keeps the setting a minute");
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem(
      // `local-store.ts` KEY_PREFIX + `search/recent.ts` NAME.
      "spn.v1.recentSearches",
      JSON.stringify([
        { label: "Sean Perez (chat)", href: "/messages/sean-perez/", group: "pages" },
        { label: "Maps", href: "/maps/", group: "pages" },
      ]),
    ),
  );
  const recentRow = (label: string) =>
    page.getByRole("option", { name: new RegExp(label) });
  // The app bar's search (as `search-accents.spec.ts`): an empty box shows the recents.
  const openBox = async () => {
    await page.reload();
    await page.getByRole("button", { name: "Search the site" }).click();
    await expect(page.getByRole("combobox").locator("visible=true").first()).toBeFocused();
  };


  await openBox();
  await expect(recentRow("Sean Perez \\(chat\\)")).toBeVisible();

  await setMessages(false);
  await openBox();
  await expect(recentRow("Maps")).toBeVisible();
  await expect(recentRow("Sean Perez \\(chat\\)")).toHaveCount(0);

  await setMessages(true);
  await openBox();
  await expect(recentRow("Sean Perez \\(chat\\)")).toBeVisible();
});

test("a page loaded while Messages was on: its link to Messages ends on the 404, not the app", async ({
  page,
}) => {
  test.skip(!(await isDevServer(page)), "a built worker keeps the setting a minute");
  test.skip(
    (page.viewportSize()?.width ?? 0) < 600,
    "below 600px the rail is gone and the drawer's link is in a closed dialog",
  );
  await page.goto("/contacts/");
  const link = page.locator('a[href="/messages/"]').filter({ visible: true }).first();
  await expect(link).toBeVisible();

  await setMessages(false);
  await link.click();
  await expect(page.locator("[data-chat-transcript], main h2:text-is('Home')")).toHaveCount(0);
  await expect(page.getByText(/not found|404/i).first()).toBeVisible();
});
