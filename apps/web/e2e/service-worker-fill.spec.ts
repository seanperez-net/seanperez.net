import http from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";

/**
 * The service worker's background fill (2026-12-28, `routes/service-worker.ts` `fill`,
 * `components/offline-fill.tsx`; plan `.claude/notes/sw-background-fill-plan-2026-12-28.md`).
 * After the page is up the worker stores every build file, so every button works offline; a file
 * the page already downloaded comes from the HTTP cache, not the server again; asks join into one
 * run; and a worker whose files are gone from the server (a newer deploy) stops at once.
 *
 * Build only (`pnpm dev` registers no worker of ours). Chromium only: WebKit's Playwright build
 * gives a worker's own fetches no `context.route`. Downloads are counted at a small proxy, not with
 * `context.route`, which turns the HTTP cache off (Playwright docs, BrowserContext.route).
 */
test.skip(!process.env.E2E_BUILD, "the service worker is the build's");
test.use({ serviceWorkers: "allow" });

/** Asks the worker to fill and returns its answer: true when every build file is stored. */
function askFill(page: Page): Promise<boolean> {
  return page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => resolve(event.data === true);
        navigator.serviceWorker.controller!.postMessage("spn:fill", [
          channel.port2,
        ]);
      }),
  );
}

async function openControlled(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, {
    timeout: 60_000,
  });
}

/** Paths in this build's file cache. */
function storedFiles(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const name = (await caches.keys()).find((key) =>
      key.startsWith("spn-build-"),
    );
    if (!name) return [];
    return (await (await caches.open(name)).keys()).map(
      (request) => new URL(request.url).pathname,
    );
  });
}

test("the fill stores the whole build, each file downloaded once @chromium", async ({
  browser,
  baseURL,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(180_000);
  const upstream = new URL(baseURL!);
  const hits = new Map<string, number>();
  const proxy = http.createServer((req, res) => {
    const path = (req.url ?? "/").split("?")[0];
    hits.set(path, (hits.get(path) ?? 0) + 1);
    const up = http.request(
      {
        host: upstream.hostname,
        port: upstream.port,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: upstream.host },
      },
      (answer) => {
        res.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(res);
      },
    );
    up.on("error", () => res.writeHead(502).end());
    req.pipe(up);
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`;
  const context = await browser.newContext({ serviceWorkers: "allow" });
  try {
    const page = await context.newPage();
    await openControlled(page, `${origin}/contacts/`);
    expect(await askFill(page)).toBe(true);
    const build = [...hits].filter(
      ([path]) => path.startsWith("/build/") || path.startsWith("/assets/"),
    );
    expect(build.length).toBeGreaterThan(50);
    expect(build.filter(([, n]) => n > 1)).toEqual([]);
    const stored = new Set(await storedFiles(page));
    expect(build.filter(([path]) => !stored.has(path))).toEqual([]);
  } finally {
    await context.close();
    proxy.close();
  }
});

test("offline after the fill, a reloaded page runs from the worker's store @chromium", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(180_000);
  await openControlled(page, "/contacts/");
  expect(await askFill(page)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page).toHaveTitle("Contacts · Sean Perez");
  // A control's code runs only on click: offline, it must come from the store.
  // (A control on this page: a link to a page this tab never opened shows the offline page.)
  await page.locator('[aria-label^="Account:"]').first().click();
  await expect(page.getByRole("menuitem", { name: "Profile" })).toBeVisible();
  await context.setOffline(false);
});

test("two asks run one fill: each missing file is fetched once @chromium", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(180_000);
  await openControlled(page, "/contacts/");
  expect(await askFill(page)).toBe(true);
  // Drop 30 files from the store, then ask twice at once.
  const dropped = await page.evaluate(async () => {
    const name = (await caches.keys()).find((key) =>
      key.startsWith("spn-build-"),
    )!;
    const cache = await caches.open(name);
    const keys = (await cache.keys()).filter((request) =>
      new URL(request.url).pathname.startsWith("/build/"),
    );
    const some = keys.slice(0, 30);
    await Promise.all(some.map((request) => cache.delete(request)));
    return some.map((request) => new URL(request.url).pathname);
  });
  const fetched = new Map<string, number>();
  await context.route("**/build/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().serviceWorker())
      fetched.set(path, (fetched.get(path) ?? 0) + 1);
    return route.continue();
  });
  const [a, b] = await Promise.all([askFill(page), askFill(page)]);
  expect([a, b]).toEqual([true, true]);
  for (const path of dropped) expect(fetched.get(path)).toBe(1);
  const stored = new Set(await storedFiles(page));
  expect(dropped.filter((path) => !stored.has(path))).toEqual([]);
});

test("a worker whose files are gone from the server stops at the first miss @chromium", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(180_000);
  await openControlled(page, "/contacts/");
  expect(await askFill(page)).toBe(true);
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((key) =>
      key.startsWith("spn-build-"),
    )!;
    const cache = await caches.open(name);
    const keys = (await cache.keys()).filter((request) =>
      new URL(request.url).pathname.startsWith("/build/"),
    );
    await Promise.all(keys.slice(0, 200).map((request) => cache.delete(request)));
  });
  // A newer deploy: the server no longer has this build's chunks.
  let misses = 0;
  await context.route("**/build/**", (route) => {
    if (!route.request().serviceWorker()) return route.continue();
    misses++;
    return route.fulfill({ status: 404, body: "gone" });
  });
  expect(await askFill(page)).toBe(false);
  // At most one per slot was already on its way (4); never the 200 missing files.
  expect(misses).toBeGreaterThan(0);
  expect(misses).toBeLessThanOrEqual(8);
});

test("old builds' caches go after the fill, not while a page loads @chromium", async ({
  page,
  browserName,
}) => {
  // Activate only records the build and claims (an "activating" worker holds every fetch of the
  // pages it controls; deleting caches there held a whole first load after a deploy, 2026-12-29).
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(180_000);
  await openControlled(page, "/");
  await page.evaluate(async () => {
    await (await caches.open("spn-build-gone")).put("/x", new Response("x"));
    await (await caches.open("spn-pages-gone")).put("/x", new Response("x"));
    await (await caches.open("other-app")).put("/x", new Response("x"));
  });
  expect(await askFill(page)).toBe(true);
  const names = await page.evaluate(() => caches.keys());
  expect(names).not.toContain("spn-build-gone");
  expect(names).not.toContain("spn-pages-gone");
  expect(names).toContain("other-app");
  expect(names.some((n) => n.startsWith("spn-build-"))).toBe(true);
  expect(names).toContain("spn-meta");
});

test("a page asks the server, not the browser's HTTP cache @chromium", async ({
  browser,
  baseURL,
  browserName,
}) => {
  // Cloudflare hands edge hits out with a 4 h `max-age` (zone Browser Cache TTL, 2026-12-29); a
  // worker fetch through the HTTP cache would keep a page naming deleted chunks for hours. The
  // proxy answers pages as an edge hit does; a second visit must still reach it.
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(120_000);
  const upstream = new URL(baseURL!);
  let pageHits = 0;
  const proxy = http.createServer((req, res) => {
    const path = (req.url ?? "/").split("?")[0];
    if (path === "/privacy/") pageHits++;
    const up = http.request(
      {
        host: upstream.hostname,
        port: upstream.port,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: upstream.host },
      },
      (answer) => {
        const headers = { ...answer.headers };
        if (path === "/privacy/") headers["cache-control"] = "public, max-age=14400, s-maxage=60";
        res.writeHead(answer.statusCode ?? 502, headers);
        answer.pipe(res);
      },
    );
    up.on("error", () => res.writeHead(502).end());
    req.pipe(up);
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`;
  const context = await browser.newContext({ serviceWorkers: "allow" });
  try {
    const page = await context.newPage();
    await openControlled(page, `${origin}/`);
    await page.goto(`${origin}/privacy/`);
    const first = pageHits;
    await page.goto(`${origin}/`);
    await page.goto(`${origin}/privacy/`);
    expect(first).toBeGreaterThan(0);
    expect(pageHits).toBeGreaterThan(first);
  } finally {
    await context.close();
    proxy.close();
  }
});

test("a worker that is no longer the current build deletes no cache @chromium", async ({
  page,
  browserName,
}) => {
  // An old worker's fill would otherwise delete the caches a new build is installing (proof
  // panel 2026-12-29). Here the record says another build is current.
  test.skip(browserName !== "chromium", "see the file comment");
  test.setTimeout(180_000);
  await openControlled(page, "/");
  await page.evaluate(async () => {
    await (await caches.open("spn-build-newer")).put("/x", new Response("x"));
    await (await caches.open("spn-meta")).put("/__spn/current-build", new Response("newer"));
  });
  await askFill(page);
  expect(await page.evaluate(() => caches.keys())).toContain("spn-build-newer");
});
