/**
 * Small-screen layout (owner 2026-11-29: "look at the small screen the landscape rail ... the bottom
 * drawer ... gets overlapped when opened by a back pane ... if you refresh it works").
 *
 * - A phone on its side (844 x 390): the rail's destinations scroll between its fixed header
 *   and the light / dark switch; the supporting pane is squeezed into its sheet (`data-support-sheet`)
 *   so the primary pane keeps its room, and Contact me opens as a modal sheet.
 * - A dialog route reached by a client navigation (and by Back / Forward) is a real modal
 *   (`:modal`, top layer), not a dialog left `open` in the page under the app bar.
 *
 * Desktop WebKit only: the viewports are set here (the iPhone project has its own size).
 */
import { expect, test } from "@playwright/test";

test.skip(({ isMobile }) => isMobile, "sets its own viewports");

test("landscape phone: the rail scrolls and the side panel is a sheet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/contacts/sean-perez/");
  const scaffold = page.locator(".layout-scaffold");
  await expect(scaffold).toHaveAttribute("data-support-sheet", "");

  // Only the destinations scroll (owner 2026-11-29): the rail itself does not, and the light /
  // dark switch stays in the window below them.
  const rail = page.locator("#layout-rail");
  const sizes = await rail.evaluate((el) => {
    const body = [...el.querySelectorAll<HTMLElement>("div")].find(
      (div) => getComputedStyle(div).overflowY === "auto",
    );
    return {
      rail: el.scrollHeight > el.clientHeight,
      body: body ? body.scrollHeight > body.clientHeight : false,
    };
  });
  // Since 2026-12-01 the rail holds no FAB, so at 390px every destination fits.
  expect(sizes).toEqual({ rail: false, body: false });
  const toggle = rail.getByRole("button", { name: "Swap light and dark" });
  await expect(toggle).toBeInViewport({ ratio: 1 });
  // A shorter landscape phone (iPhone 17 Pro, 352px): the destinations scroll, the rail does not.
  await page.setViewportSize({ width: 844, height: 352 });
  await expect
    .poll(() =>
      rail.evaluate((el) => {
        const body = [...el.querySelectorAll<HTMLElement>("div")].find(
          (div) => getComputedStyle(div).overflowY === "auto",
        );
        return {
          rail: el.scrollHeight > el.clientHeight,
          body: body ? body.scrollHeight > body.clientHeight : false,
        };
      }),
    )
    .toEqual({ rail: false, body: true });
  await expect(toggle).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 844, height: 390 });

  // The primary pane keeps its room (it was ~90px beside the docked drawer and the side panel).
  const main = await page.locator("main").boundingBox();
  expect(main!.width).toBeGreaterThan(360);

  // Contact me opens as the modal side sheet: focus inside, the page inert.
  await page
    .locator("[data-layout-trail]")
    .getByRole("button", { name: "Contact me" })
    .click();
  const sheet = page.locator("#layout-support");
  await expect
    .poll(() => sheet.evaluate((el) => el.matches(":popover-open")))
    .toBe(true);
  expect(
    await page.locator("main").evaluate((el) => el.closest("[inert]") !== null),
  ).toBe(true);
});

test("a dialog route opened by a client navigation is a real modal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/contacts/");
  await page.getByRole("link", { name: "Create contact" }).first().click();
  await expect(page).toHaveURL(/\/contacts\/new\/$/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  await expect
    .poll(() => dialog.evaluate((el) => el.matches(":modal")))
    .toBe(true);

  // Back closes it; Forward opens it again, still modal.
  await page.goBack();
  await expect(page).toHaveURL(/\/contacts\/$/);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(/\/contacts\/new\/$/);
  await expect
    .poll(() => page.locator("dialog[open]").evaluate((el) => el.matches(":modal")))
    .toBe(true);
});

test("safe areas: an edge is max(margin, inset), never both", async ({ page }) => {
  // env(safe-area-inset-*) cannot be emulated in Playwright; the layout reads it only through
  // the `--safe-*` variables (`layout.md` "Safe areas"), so set those to iPhone landscape values.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/messages/sean-perez/");
  await expect(page.locator("meta[name=viewport]")).toHaveAttribute(
    "content",
    /viewport-fit=cover/,
  );
  const scaffold = page.locator(".layout-scaffold");
  const before = await scaffold.evaluate((el) => getComputedStyle(el).gridTemplateRows);
  expect(before).toMatch(/24px \[bottom-end\]$/);

  await page.evaluate(() => {
    const s = document.documentElement.style;
    for (const [k, v] of [
      ["--safe-left", "59px"],
      ["--safe-inline-start", "59px"],
      ["--safe-right", "59px"],
      ["--safe-inline-end", "59px"],
      ["--safe-bottom", "21px"],
    ])
      s.setProperty(k, v);
  });
  await expect
    .poll(() => scaffold.evaluate((el) => getComputedStyle(el).padding))
    .toBe("0px 59px 21px");
  // The 24px bottom margin keeps only what the 21px inset does not cover.
  await expect
    .poll(() => scaffold.evaluate((el) => getComputedStyle(el).gridTemplateRows))
    .toMatch(/3px \[bottom-end\]$/);
  // The rail sits beside the notch, not under it.
  const rail = await page.locator("#layout-rail").boundingBox();
  expect(rail!.x).toBe(59);
  // The companion rail ends at the end inset, not under it.
  const trail = await page.locator("[data-layout-trail]").boundingBox();
  expect(Math.round(trail!.x + trail!.width)).toBe(844 - 59);
});

test("safe areas: below 600px the pane reaches the bottom edge", async ({ page }) => {
  // Owner 2026-11-29: "why is the margin bottom fucked up". The home-indicator inset is padding
  // INSIDE the pane (its surface runs to the edge), not a scaffold-coloured band under it.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/messages/sean-perez/");
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--safe-bottom", "34px"),
  );
  const main = page.locator("main");
  // The pane that meets the bottom edge pads by max(margin, inset): 34px here, its 16px margin
  // (or 0 for a bleed pane) without the inset.
  const bottomPads = () =>
    main.evaluate((el) =>
      [el, ...el.querySelectorAll<HTMLElement>(".layout-pane-rulers")]
        .filter((p) => p.getBoundingClientRect().bottom >= innerHeight - 1)
        .map((p) => getComputedStyle(p).paddingBottom),
    );
  await expect.poll(bottomPads).toContain("34px");
  await page.evaluate(() => document.documentElement.style.removeProperty("--safe-bottom"));
  await expect.poll(bottomPads).not.toContain("34px");
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--safe-bottom", "34px"),
  );
  const box = await main.boundingBox();
  expect(Math.round(box!.y + box!.height)).toBe(844);
  // The composer keeps clear of the 34px inset (the surface still runs under it).
  await expect
    .poll(async () => {
      const input = await page.locator("main textarea").boundingBox();
      return 844 - (input!.y + input!.height);
    })
    .toBeGreaterThanOrEqual(34);
});
