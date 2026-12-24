import { expect, test } from "@playwright/test";

// Owner 2026-12-15 ("fix the drawer glitch"): with the floating card open, a click on the menu
// button docks the drawer. The card must leave the top layer at once: it used to stay open as it
// docked and spread its rows over the whole window, on top of the side panel.
test("docking from the open floating card never covers the page", async ({ page, isMobile }) => {
  test.skip(isMobile, "the docked drawer is from 600px");
  await page.setViewportSize({ width: 952, height: 730 });
  await page.goto("/messages/");
  const drawer = page.locator("[data-layout-drawer]");
  // Hovered again until the page has started: a hover before that opens nothing.
  await expect(async () => {
    await page.mouse.move(600, 400);
    await page.locator("[data-layout-rail] a[href='/messages/']").hover();
    await expect(drawer).toBeVisible({ timeout: 1000 });
  }).toPass();
  // Every frame while it docks: never wider than its own 240px.
  await page.evaluate(() => {
    const w = window as unknown as { widest: number };
    w.widest = 0;
    const tick = () => {
      const el = document.querySelector("[data-layout-drawer]");
      if (el) w.widest = Math.max(w.widest, el.getBoundingClientRect().width);
      requestAnimationFrame(tick);
    };
    tick();
  });
  await page.locator("[data-layout-rail] button").first().click();
  await expect(drawer).toHaveAttribute("data-docked", "true");
  await expect.poll(() => drawer.evaluate((e) => Math.round(e.getBoundingClientRect().width))).toBe(240);
  expect(await page.evaluate(() => (window as unknown as { widest: number }).widest)).toBeLessThanOrEqual(241);
  // And back: undocked, the card floats again on hover.
  await page.locator("[data-layout-rail] button").first().click();
  await expect(drawer).toHaveAttribute("data-docked", "false");
  await page.mouse.move(700, 600);
  // Hovered again until the page has started: a hover before that opens nothing.
  await expect(async () => {
    await page.mouse.move(600, 400);
    await page.locator("[data-layout-rail] a[href='/messages/']").hover();
    await expect(drawer).toBeVisible({ timeout: 1000 });
  }).toPass();
});
