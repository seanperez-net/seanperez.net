import { expect, test } from "@playwright/test";

/**
 * This device (2026-11-25, owner: "there should be no dummy device the only device that should be
 * there is this device"): `/api/here` is never cached and rounds to 2 decimals; Devices shows ONE
 * device, marked default, that stays the same record across visits; precise location only on the
 * button press (granted here through Playwright, never a real prompt); no made-up device ids
 * anywhere.
 */

const FLEET_IDS = ["truck-4", "sensor-7", "gw-1", "wifi-2", "drone-a", "boat-1", "printer-1", "printer3d-1", "cnc-1"];
const KEY = "spn.v1.devices.this";

test("/api/here: no-store, rounded, nothing else", async ({ request }) => {
  const response = await request.get("/api/here");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = (await response.json()) as Record<string, unknown>;
  expect(Object.keys(body).sort()).toEqual(["city", "country", "lngLat", "region", "timezone"]);
  const point = body.lngLat as [number, number] | null;
  if (point) {
    for (const n of point) expect(Math.round(n * 100) / 100).toBe(n);
  }
});

test("one device, the default, kept across visits; precise on and off", async ({ page, context }) => {
  // Before anything: no geolocation was asked on load (it is denied unless granted below).
  await page.goto("/devices/");
  const card = page.locator('[data-device="this-device"]');
  await expect(card).toBeVisible();
  await expect(card).toContainText(/Default device/);
  await expect(card.locator('[data-field="Location"]')).toContainText(/Approximate \(from your network\)|Location unknown/);
  // Exactly one device and no made-up ones.
  await expect(page.locator("[data-device]")).toHaveCount(1);
  const html = await page.content();
  for (const id of FLEET_IDS) expect(html).not.toContain(`data-device="${id}"`);

  const first = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), KEY);
  expect(first).toMatchObject({ isDefault: true, name: "This device", precise: null });
  await page.reload();
  await expect(card).toContainText(/Default device/);
  const again = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), KEY);
  expect(again.id).toBe(first.id);
  expect(again.firstSeenAt).toBe(first.firstSeenAt);

  // Precise: granted geolocation at a known point.
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 48.85837, longitude: 2.29448, accuracy: 12 });
  await page.getByRole("button", { name: "Use precise location" }).click();
  await expect(card.locator('[data-field="Location"]')).toHaveText("Precise · within 12 m");
  const precise = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), KEY);
  expect(precise.precise.lngLat).toEqual([2.29448, 48.85837]);
  expect(precise.isDefault).toBe(true);

  // Off again: back to approximate.
  await page.getByRole("button", { name: "Use approximate location" }).click();
  await expect(card.locator('[data-field="Location"]')).not.toContainText("Precise");
  await expect(page.getByRole("button", { name: "Use precise location" })).toBeVisible();
});

test("denied precise location: a snackbar, still approximate", async ({ page, context }) => {
  await context.clearPermissions();
  await page.goto("/devices/");
  const button = page.getByRole("button", { name: "Use precise location" });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.getByText(/Location permission was not given|precise location is not available/).first()).toBeVisible();
  await expect(page.locator('[data-device="this-device"] [data-field="Location"]')).not.toContainText("Precise");
});

test("Maps lists this device only, no made-up devices", async ({ page }) => {
  await page.goto("/maps/?node=this-device");
  // Compact (iPhone): `?node=` does not open the full-screen panel by itself; the bottom bar's
  // Devices button does (2026-12-13).
  const open = page.locator("[data-layout-trail]").getByRole("button", { name: "Devices" });
  const list = page.getByRole("listbox", { name: "Devices" });
  // `?node=` may open it itself after hydration: click only while it is closed, and retry.
  await expect(async () => {
    if ((await open.getAttribute("aria-pressed")) !== "true") await open.click({ timeout: 2_000 });
    await expect(list.getByRole("option")).toHaveCount(1, { timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await expect(list.getByRole("option").first()).toContainText("This device");
  const html = await page.content();
  for (const id of FLEET_IDS) expect(html).not.toContain(id);
});

test.describe("no location", () => {
  // `page.route` does not see requests from a page a service worker controls (Playwright docs).
  test.use({ serviceWorkers: "block" });
test("no location from Cloudflare: world view and Location unknown", async ({ page }) => {
  await page.route("**/api/here", (route) =>
    route.fulfill({
      contentType: "application/json",
      headers: { "Cache-Control": "no-store" },
      body: JSON.stringify({ city: null, region: null, country: null, timezone: null, lngLat: null }),
    }),
  );
  await page.goto("/devices/");
  await expect(page.locator('[data-device="this-device"] [data-field="Location"]')).toHaveText("Location unknown");
  await page.goto("/maps/?node=this-device");
  // Compact (iPhone): `?node=` may open the panel itself after hydration, and the dev-only Qwik
  // inspector tip can cover the bar, so open it only while it is still closed, and click through
  // the tip (`force`).
  const open = page.locator("[data-layout-trail]").getByRole("button", { name: "Devices" });
  const unknown = page.getByText("This device: Location unknown.");
  await expect(async () => {
    // Only while the panel is closed: a click on the pressed button would close it.
    if (
      !(await unknown.isVisible()) &&
      (await open.isVisible()) &&
      (await open.getAttribute("aria-pressed")) === "false"
    )
      await open.click({ force: true, timeout: 2_000 }).catch(() => {});
    await expect(unknown).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  // The world, fitted: a low zoom in the URL once the camera is written.
  await expect(page).toHaveURL(/at=[-\d.]+,[-\d.]+,[0-3](\.\d+)?z/, { timeout: 15_000 });
});
});

// 2026-11-30 (RULE 3 panel; 4 of 45 iPhone runs of the test above): a `resize` after load (iOS
// toolbar, rotation, WebKit's own first one) collapsed the never-shown sheet AND cleared the
// companion `?node=` chose, so the opener showed Search. Dispatched here so it happens every run.
test("a resize after load keeps the ?node= companion for the opener", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the full-screen panel and the bottom bar are below 600px");
  await page.goto("/maps/?node=this-device");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  // The bar's Devices button is still there (the companion kept) and opens it.
  const open = page.locator("[data-layout-trail]").getByRole("button", { name: "Devices" });
  await expect(open).toHaveAttribute("aria-pressed", "false");
  await open.click();
  await expect(open).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#layout-support h2")).toHaveText("Devices");
});

// 2026-12-02 (owner: "the map should also allow for directions to the devices ... it can pick
// the device as well"): a device's card has Directions (the device becomes the destination,
// the Directions panel opens), and the stop search lists devices before places.
test.describe("directions to a device", () => {
  test.use({ serviceWorkers: "block" });
  test("device card Directions, and devices in the stop search", async ({ page, isMobile }) => {
    test.skip(isMobile, "the side panel is beside the page from 600px");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.route("**/api/here", (route) =>
      route.fulfill({
        contentType: "application/json",
        headers: { "Cache-Control": "no-store" },
        body: JSON.stringify({
          city: "Testville", region: null, country: "US", timezone: null, lngLat: [-80.25, 25.9],
        }),
      }),
    );
    // No real third-party call from the test (Maps audit 2026-12-02): the router is not needed,
    // Photon answers with no places.
    await page.route("**/routing.openstreetmap.de/**", (route) => route.abort());
    await page.route("**/photon.komoot.io/**", (route) =>
      route.fulfill({ contentType: "application/json", body: '{"features":[]}' }),
    );
    await page.goto("/maps/?node=this-device");
    const panel = page.locator("#layout-support");
    await expect(panel.getByRole("button", { name: "Directions" })).toBeVisible({ timeout: 30_000 });
    await panel.getByRole("button", { name: "Directions" }).click();
    // From 600px the companions are rail buttons: the open panel's heading names it.
    await expect(panel.getByRole("heading", { name: "Directions" })).toBeVisible();
    const stops = panel.getByRole("list", { name: "Stops" });
    // Placed from the network: the stop says it is approximate (Maps audit 2026-12-02).
    await expect(stops.getByText("This device (approximate)")).toBeVisible();
    // A device's position stays out of the shareable link (owner, 2026-12-02).
    await page.waitForTimeout(600);
    expect(page.url()).not.toMatch(/[?&]to=/);

    // Clear it, then pick the device from the stop search: listed on focus, and by its kind.
    await panel.getByRole("button", { name: "More options for destination" }).click();
    await page.getByRole("menuitem", { name: "Clear destination" }).click();
    const box = panel.getByRole("combobox", { name: /place or device/i });
    await box.click();
    const devices = panel.getByRole("group", { name: "Devices" });
    await expect(devices.getByRole("option", { name: /This device/ })).toBeVisible();
    // The list fits the room under the bar: never past the side panel's bottom.
    const list = panel.locator("[role=listbox][aria-label=Stops]");
    const [listBox, panelBox] = [await list.boundingBox(), await panel.boundingBox()];
    expect(listBox!.y + listBox!.height).toBeLessThanOrEqual(panelBox!.y + panelBox!.height);
    await box.fill("comput");
    await expect(devices.getByRole("option", { name: /This device/ })).toBeVisible();
    // Photon found nothing, but a device matches: no "No places found." (Maps audit).
    await page.waitForTimeout(600);
    await expect(panel.getByRole("status").filter({ hasText: "No places found." })).toHaveCount(0);
    await devices.getByRole("option", { name: /This device/ }).click();
    // The empty Start takes it first.
    await expect(stops.getByRole("listitem").first()).toContainText("This device");
  });
});

// 2026-12-02 (Maps audit, all three reviewers): "Choose on map" never ended, and on a phone the
// side panel covered the map, so a pick could not be made (below 600px since 2026-12-12).
test.describe("choose a stop on the map", () => {
  test.use({ serviceWorkers: "block" });
  test.beforeEach(async ({ page }) => {
    await page.route("**/photon.komoot.io/**", (route) =>
      route.fulfill({ contentType: "application/json", body: '{"features":[]}' }),
    );
    await page.route("**/routing.openstreetmap.de/**", (route) => route.abort());
  });

  test("phone: the sheet steps aside, a tap sets the start, the sheet comes back", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the side panel fills the page below 600px");
    await page.goto("/maps/?at=25.9,-80.25,14z");
    await page.waitForLoadState("networkidle");
    const open = page.locator("[data-layout-trail]").getByRole("button", { name: "Directions" });
    await open.click();
    const sheet = page.locator("#layout-support");
    await sheet.getByRole("button", { name: "Choose start on the map" }).click();
    const hint = page.locator("[data-snackbar]").filter({ hasText: "Tap the map to set the start" });
    await expect(hint).toBeVisible();
    await expect(open).toHaveAttribute("aria-pressed", "false");
    const canvas = page.locator("main canvas").first();
    const box = (await canvas.boundingBox())!;
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 3 };
    // The sheet has slid off the map (a tap before that lands on the sheet).
    await expect.poll(() => page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, at)).toBe("CANVAS");
    await page.touchscreen.tap(at.x, at.y);
    await expect(open).toHaveAttribute("aria-pressed", "true");
    await expect(sheet.getByRole("list", { name: "Stops" }).getByRole("listitem").first()).not.toContainText("Not set");
    await expect(hint).toBeHidden();
  });

  test("Escape cancels a pick; leaving Directions cancels it too", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop: the panel sits beside the map");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/maps/?at=25.9,-80.25,14z");
    await page.waitForLoadState("networkidle");
    const rail = page.getByRole("button", { name: "Directions", exact: true });
    await rail.click();
    const panel = page.locator("#layout-support");
    const pick = panel.getByRole("button", { name: "Choose start on the map" });
    await pick.click();
    await expect(panel.getByRole("button", { name: "Click the map to place it" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(pick).toBeVisible();
    // A click on the map now sets nothing. Off centre: "This device" is stubbed at the map's centre, and a
    // click on its marker opens the Devices panel (the built Worker draws it before this click).
    const canvas = page.locator("main canvas").first();
    const box = (await canvas.boundingBox())!;
    await page.mouse.click(box.x + box.width / 4, box.y + box.height / 4);
    await expect(panel.getByRole("list", { name: "Stops" }).getByRole("listitem").first()).toContainText("Not set");
  });
});
