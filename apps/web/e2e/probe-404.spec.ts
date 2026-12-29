import { expect, test } from "@playwright/test";

/**
 * Scanners' paths get a plain 404 before the router (`src/entry.cloudflare-pages.tsx` `PROBE`,
 * 2026-12-29): the router rendered the whole 221 KB error page for each, never edge-cached. Real
 * pages still render their 404. Build only: `pnpm dev` does not run the Worker entry.
 */
test.skip(!process.env.E2E_BUILD, "the Worker entry is the build's");

for (const path of ["/wp-login.php", "/.env", "/xmlrpc.php", "/wp-admin/", "/.git/config"]) {
  test(`${path} is a plain 404 @chromium`, async ({ request }) => {
    const res = await request.get(path);
    expect(res.status()).toBe(404);
    expect(res.headers()["content-type"]).toContain("text/plain");
    expect((await res.body()).length).toBeLessThan(100);
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  });
}

test("an unknown page still renders the site's 404 @chromium", async ({ request }) => {
  const res = await request.get("/no-such-page/");
  expect(res.status()).toBe(404);
  expect(res.headers()["content-type"]).toContain("text/html");
});
