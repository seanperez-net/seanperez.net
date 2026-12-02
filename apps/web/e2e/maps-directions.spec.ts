import { expect, test, type Page } from "@playwright/test";

/**
 * Maps directions (2026-12-02, the RULE 3 Maps audit's test gaps, all three reviewers): a route
 * that loads from a shared link, FOSSGIS's one-request-per-second gap, and `?node=` following the
 * device card. No third party is called: OSRM and Photon are answered here.
 */
test.use({ serviceWorkers: "block" });

/** A 4.1 km, 12 minute route with two steps, in OSRM's response shape (API v5). */
const ROUTE = {
  code: "Ok",
  routes: [
    {
      distance: 4100,
      duration: 720,
      geometry: {
        coordinates: [
          [-80.25, 25.9],
          [-80.245, 25.905],
          [-80.24, 25.91],
        ],
      },
      legs: [
        {
          steps: [
            { name: "Test Street", distance: 4100, maneuver: { type: "depart", bearing_after: 45 } },
            { name: "", distance: 0, maneuver: { type: "arrive" } },
          ],
        },
      ],
    },
  ],
};

/** Answers OSRM and Photon; returns the router calls' times. */
async function stubServices(page: Page) {
  const routerCalls: number[] = [];
  await page.route("**/routing.openstreetmap.de/**", (route) => {
    routerCalls.push(Date.now());
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(ROUTE) });
  });
  await page.route("**/photon.komoot.io/**", (route) =>
    route.fulfill({ contentType: "application/json", body: '{"features":[]}' }),
  );
  return routerCalls;
}

const LINK = "/maps/?at=25.9,-80.25,14z&from=25.9,-80.25&to=25.91,-80.24&mode=bike";

test("a shared link loads its route: announced, steps listed, its camera and stops kept", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the Directions panel is beside the map from 840px");
  await page.setViewportSize({ width: 1280, height: 800 });
  await stubServices(page);
  await page.goto(LINK);
  await page.getByRole("button", { name: "Directions", exact: true }).click();
  const panel = page.locator("#layout-support");
  await expect(panel.getByRole("status").filter({ hasText: "Route found: 12 min, 4.1 km" })).toBeVisible();
  await expect(panel.getByRole("list", { name: "Steps" }).getByRole("listitem")).toHaveCount(2);
  await expect(panel.getByRole("button", { name: "Bike" })).toHaveAttribute("aria-pressed", "true");
  // The link's own camera, not the route's fit (Maps audit); the stops and mode stay.
  await page.waitForTimeout(800);
  const url = new URL(page.url());
  expect(url.searchParams.get("at")).toMatch(/^25\.9,-80\.25,14(\.0+)?z$/);
  expect(url.searchParams.get("from")).toBe("25.9,-80.25");
  expect(url.searchParams.get("to")).toBe("25.91,-80.24");
  expect(url.searchParams.get("mode")).toBe("bike");
});

test("quick mode changes never call the router more than once a second", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the Directions panel is beside the map from 840px");
  await page.setViewportSize({ width: 1280, height: 800 });
  const calls = await stubServices(page);
  await page.goto(LINK);
  await page.getByRole("button", { name: "Directions", exact: true }).click();
  const panel = page.locator("#layout-support");
  await expect(panel.getByRole("status").filter({ hasText: "Route found" })).toBeVisible();
  // Walk, Drive, Walk, 400 ms apart: each would be a new route (the cache holds bike only).
  for (const mode of ["Walk", "Drive", "Walk", "Drive"]) {
    await panel.getByRole("button", { name: mode }).click();
    await page.waitForTimeout(400);
  }
  await expect(panel.getByRole("status").filter({ hasText: "Route found" })).toBeVisible();
  await page.waitForTimeout(1500);
  for (let i = 1; i < calls.length; i++)
    expect(calls[i] - calls[i - 1]).toBeGreaterThanOrEqual(950);
});

test("?node= follows the device card: Clear removes it", async ({ page, isMobile }) => {
  test.skip(isMobile, "the Devices panel is beside the map from 840px");
  await page.setViewportSize({ width: 1280, height: 800 });
  await stubServices(page);
  await page.route("**/api/here", (route) =>
    route.fulfill({
      contentType: "application/json",
      headers: { "Cache-Control": "no-store" },
      body: JSON.stringify({ city: "Testville", region: null, country: "US", timezone: null, lngLat: [-80.25, 25.9] }),
    }),
  );
  await page.goto("/maps/?node=this-device");
  const panel = page.locator("#layout-support");
  await panel.getByRole("button", { name: "Clear" }).click();
  await expect(page).not.toHaveURL(/[?&]node=/, { timeout: 5_000 });
});

test("a route is kept in the browser: after a reload it shows without the router", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the Directions panel is beside the map from 840px");
  await page.setViewportSize({ width: 1280, height: 800 });
  const calls = await stubServices(page);
  await page.goto(LINK);
  // The link's route loads with the page, before Directions is opened (found in Chrome
  // 2026-12-02: it waited for the panel).
  await expect.poll(() => calls.length, { timeout: 15_000 }).toBe(1);
  await page.getByRole("button", { name: "Directions", exact: true }).click();
  const panel = page.locator("#layout-support");
  const found = panel.getByRole("status").filter({ hasText: "Route found: 12 min, 4.1 km" });
  await expect(found).toBeVisible();
  expect(calls.length).toBe(1);
  // Saved to OPFS / IndexedDB (map-route-store.ts) after the answer: give the write a moment.
  await page.waitForTimeout(500);

  // Now the router fails: the stored copy answers, and the router is never asked.
  await page.unroute("**/routing.openstreetmap.de/**");
  let after = 0;
  await page.route("**/routing.openstreetmap.de/**", (route) => {
    after++;
    return route.abort();
  });
  await page.reload();
  await page.getByRole("button", { name: "Directions", exact: true }).click();
  await expect(found).toBeVisible();
  await expect(panel.getByRole("list", { name: "Steps" }).getByRole("listitem")).toHaveCount(2);
  expect(after).toBe(0);
});
