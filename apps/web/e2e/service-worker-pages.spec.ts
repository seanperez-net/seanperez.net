import { expect, test, type Page } from "@playwright/test";

/**
 * What the service worker stores, and what it shows when the server cannot answer (2026-12-28).
 * A browser tab stores the offline page and the page it opened, not the main pages: each stored
 * page is a server render on Workers Free (`routes/service-worker.ts` `SHELL_PAGES`). Offline, or
 * on a server error (5xx), a page with a saved copy opens from it; one without shows the offline
 * page or the error. The installed app (`components/installed-app-offline.tsx`) asks for the main
 * pages with "spn:installed".
 *
 * Build only: `pnpm dev` registers no worker of ours. Chromium: WebKit's Playwright build gives a
 * worker's own fetches no `context.route`, and the 5xx case needs it.
 */
test.skip(!process.env.E2E_BUILD, "the service worker is the build's");
test.use({ serviceWorkers: "allow" });

/** Paths stored in this build's pages cache (no chunks, no loader JSON). */
async function storedPages(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const name = (await caches.keys()).find((key) =>
      key.startsWith("spn-pages-"),
    );
    if (!name) return [];
    const keys = await (await caches.open(name)).keys();
    return keys
      .map((request) => new URL(request.url).pathname)
      .filter((path) => path.endsWith("/"));
  });
}

async function openControlled(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, {
    timeout: 60_000,
  });
  // Install stores the open page after the public files and the CSS: wait for it.
  await expect.poll(() => storedPages(page), { timeout: 60_000 }).toContain(path);
}

test("a tab stores the page it opened and the offline page, not the main pages @chromium", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(120_000);
  await openControlled(page, "/contacts/sean-perez/");
  expect(await storedPages(page)).toEqual(["/contacts/sean-perez/"]);
  const offlineStored = await page.evaluate(
    async () => !!(await caches.match("/offline/")),
  );
  expect(offlineStored).toBe(true);
});

test("offline: a saved page opens, an unsaved one shows the offline page @chromium", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(120_000);
  await openControlled(page, "/contacts/sean-perez/");
  await context.setOffline(true);
  await page.goto("/contacts/sean-perez/");
  await expect(page).toHaveTitle("Sean Perez · Contacts");
  await page.goto("/maps/");
  await expect(page).toHaveTitle("Offline · Sean Perez");
  await context.setOffline(false);
});

test("a server error (503) shows the saved copy when there is one @chromium", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(120_000);
  await openControlled(page, "/contacts/sean-perez/");
  await context.route(
    (url) => url.pathname === "/contacts/sean-perez/" || url.pathname === "/maps/",
    (route) => route.fulfill({ status: 503, body: "over the limit" }),
  );
  await page.goto("/contacts/sean-perez/");
  await expect(page).toHaveTitle("Sean Perez · Contacts");
  await page.goto("/maps/");
  await expect(page.getByText("over the limit")).toBeVisible();
});

test("the installed app's message stores the main pages @chromium", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(120_000);
  await openControlled(page, "/contacts/sean-perez/");
  await page.evaluate(() =>
    navigator.serviceWorker.controller?.postMessage("spn:installed"),
  );
  await expect
    .poll(() => storedPages(page), { timeout: 60_000 })
    .toEqual(
      expect.arrayContaining([
        "/",
        "/contacts/",
        "/messages/",
        "/maps/",
        "/search/",
        "/profile/",
      ]),
    );
});
