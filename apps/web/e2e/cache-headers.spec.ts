import { expect, test } from "@playwright/test";

/**
 * 2026-12-28 (error 1102 on Workers Free): pages are the same for every visitor, so the root
 * layout lets the edge keep them 60 s (`routes/layout.tsx` `onGet`, QWIK-DEFAULTS.md 2026-12-28).
 * What must hold, by response kind, as the browser or the edge sees it:
 * - a page: `public`, `s-maxage=60`, `max-age=0` (browsers revalidate);
 * - `/devices/`: `s-maxage=5` (live device data);
 * - anything per visitor (`/api/me`, `/api/here`, `/verify/`) and errors: `no-store` (errors:
 *   the built Worker; `pnpm dev` leaves the page header on a 404, which the adapter never stores);
 * - `/feed.xml`: its own `max-age=300`, alone (not joined to the page default);
 * - a loader's JSON keeps ITS OWN option (Qwik marks it `private` unless the loader says
 *   otherwise): the layout default must never reach it (RULE 3 panel, 2026-12-28).
 */

const directives = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean)
    .sort();

test.describe("Cache-Control by response kind", () => {
  test("pages may be kept by the edge for 60 s, browsers revalidate", async ({
    request,
  }) => {
    for (const path of ["/", "/contacts/", "/contacts/sean-perez/", "/maps/"]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      expect(directives(response.headers()["cache-control"]), path).toEqual(
        ["max-age=0", "public", "s-maxage=60"],
      );
    }
    const devices = await request.get("/devices/");
    expect(directives(devices.headers()["cache-control"])).toEqual([
      "max-age=0",
      "public",
      "s-maxage=5",
    ]);
  });

  test("per-visitor endpoints, verify and errors are never stored", async ({
    request,
  }) => {
    test.skip(!process.env.E2E_BUILD, "errors: the built Worker only");
    for (const path of ["/api/me", "/api/here", "/verify/", "/contacts/other/"]) {
      const response = await request.get(path);
      expect(response.headers()["cache-control"], path).toContain("no-store");
      expect(response.headers()["cache-control"], path).not.toContain(
        "s-maxage",
      );
    }
  });

  test("the feed keeps its own five minutes", async ({ request }) => {
    const response = await request.get("/feed.xml");
    expect(directives(response.headers()["cache-control"])).toEqual([
      "max-age=300",
      "public",
    ]);
  });

  test("loader JSON keeps its own option, never the page default", async ({
    page,
    isMobile,
  }) => {
    // Through the rail (desktop); the header rule does not depend on the window.
    test.skip(isMobile, "no rail below 600px");
    const loaders: { url: string; cacheControl: string }[] = [];
    page.on("response", (response) => {
      if (/\/q-loader-|q-data\.json/.test(response.url()))
        loaders.push({
          url: response.url(),
          cacheControl: response.headers()["cache-control"] ?? "",
        });
    });
    await page.goto("/");
    // A client navigation fetches the next route's loaders as JSON.
    await page
      .locator(".scaffold-rail")
      .getByRole("link", { name: "Contacts" })
      .click();
    await expect(page).toHaveURL(/\/contacts\/$/);
    await expect.poll(() => loaders.length).toBeGreaterThan(0);
    // At least one loader on the way says nothing itself (Qwik's default, `private`), and none
    // carries the page default.
    for (const loader of loaders)
      expect(directives(loader.cacheControl), loader.url).not.toEqual([
        "max-age=0",
        "public",
        "s-maxage=60",
      ]);
    expect(
      loaders.some((l) => directives(l.cacheControl).includes("private")),
      JSON.stringify(loaders),
    ).toBe(true);
  });
});
