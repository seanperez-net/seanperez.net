import { expect, test } from "@playwright/test";

// Owner 2026-12-15: Compact "should change the roundedness and margins etc".
test("Compact tightens the layout on every page; Comfortable restores it", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones already have 16px margins and square panes");
  await page.setViewportSize({ width: 952, height: 730 });
  const layout = () =>
    page.evaluate(() => {
      const pane = [...document.querySelectorAll("[data-qds-list-pane], main.layout-pane-rulers")]
        .find((e) => e.getBoundingClientRect().width > 0)!;
      const s = getComputedStyle(document.querySelector(".layout-scaffold")!);
      return {
        margin: s.getPropertyValue("--layout-margin").trim(),
        spacer: s.getPropertyValue("--layout-pane-spacer").trim(),
        corner: getComputedStyle(pane).borderTopLeftRadius,
      };
    });
  const compact = { margin: "16px", spacer: "16px", corner: "16px" };
  const comfortable = { margin: "24px", spacer: "24px", corner: "28px" };
  await page.goto("/messages/");
  await expect.poll(layout).toEqual(comfortable);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("radio", { name: /^Compact/ }).click();
  await expect.poll(layout).toEqual(compact);
  // Kept on every app, and there as soon as the page is: read at once, never polled, so a page
  // that starts comfortable and tightens later fails.
  for (const path of ["/", "/contacts/", "/maps/", "/profile/", "/docs/apps/"]) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(await page.evaluate(() => document.documentElement.dataset.layoutMode), path).toBe("compact");
    // Idle, not `load`: leaving a page still loading can freeze WebKit (Qwik rc.5, PLAN.md 2026-12-16).
    await page.waitForLoadState("networkidle");
    expect(await layout(), path).toEqual(compact);
  }
  await page.goto("/messages/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("radio", { name: /^Comfortable/ }).click();
  await expect.poll(layout).toEqual(comfortable);
});
