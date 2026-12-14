/**
 * Small-screen layout (owner 2026-11-29: "look at the small screen the landscape rail ... the bottom
 * drawer ... gets overlapped when opened by a back pane ... if you refresh it works").
 *
 * - A phone on its side (844 x 390): the rail's destinations scroll between its fixed header
 *   and the light / dark switch; from 600px the side panel sits beside the primary pane at its
 *   own width (2026-12-12, owner, Google Calendar's way).
 * - A dialog route reached by a client navigation (and by Back / Forward) is a real modal
 *   (`:modal`, top layer), not a dialog left `open` in the page under the app bar.
 *
 * Desktop WebKit only: the viewports are set here (the iPhone project has its own size).
 */
import { expect, test } from "@playwright/test";

test.skip(({ isMobile }) => isMobile, "sets its own viewports");

test("landscape phone: the rail scrolls and the side panel sits beside the primary pane", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/contacts/sean-perez/");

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

  // Since 2026-12-12 (owner, after Google Calendar: "everything maintains its size just the
  // companion pane goes over the main pane"): Contact me opens BESIDE the primary pane at its own
  // 320px, the primary pane stays on show with what is left, focus goes to its first field, and
  // closing gives the room back with focus on the opener.
  const opener = page
    .locator("[data-layout-trail]")
    .getByRole("button", { name: "Contact me" });
  const scaffold = page.locator(".layout-scaffold");
  if ((await scaffold.getAttribute("data-support")) === "expanded") {
    await opener.click();
    await expect(scaffold).toHaveAttribute("data-support", "collapsed");
  }
  const mainPane = page.locator("main");
  // The support track closes over 300ms: measure once it has finished.
  const settled = () =>
    page.waitForFunction(() =>
      document
        .querySelector(".layout-scaffold")!
        .getAnimations()
        .every((a) => a.playState !== "running"),
    );
  await settled();
  const closedWidth = (await mainPane.boundingBox())!.width;
  await opener.click();
  const pane = page.locator("#layout-support");
  await expect(pane).toBeVisible();
  await expect(mainPane).toBeVisible();
  await expect(pane.getByRole("textbox", { name: "Name" })).toBeFocused();
  await expect.poll(async () => (await pane.boundingBox())!.width).toBe(320);
  const paneBox = (await pane.boundingBox())!;
  const mainBox = (await mainPane.boundingBox())!;
  expect(mainBox.x + mainBox.width).toBeLessThanOrEqual(paneBox.x);
  expect(mainBox.width).toBeLessThan(closedWidth);
  await pane.getByRole("button", { name: /^Close/ }).first().click();
  await expect(scaffold).toHaveAttribute("data-support", "collapsed");
  await settled();
  expect((await mainPane.boundingBox())!.width).toBe(closedWidth);
  await expect(opener).toBeFocused();
});

test("a dialog route opened by a client navigation is a real modal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/contacts/");
  // Below 600px the create action is the list pane header's (owner 2026-12-12).
  await page.locator("main header").getByRole("link", { name: "Create contact" }).click();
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
  // A short window (under 480px tall): no bottom margin, the panes reach the edge (owner
  // 2026-12-11, step 2).
  expect(before).toMatch(/0px \[bottom-end\]$/);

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
  // The sides keep the inset; the bottom has none in a short window: the panes run to the edge
  // and keep the home indicator's inset inside (`--layout-pane-safe-bottom`).
  await expect
    .poll(() => scaffold.evaluate((el) => getComputedStyle(el).padding))
    .toBe("0px 59px");
  await expect
    .poll(() => scaffold.evaluate((el) => getComputedStyle(el).gridTemplateRows))
    .toMatch(/0px \[bottom-end\]$/);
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

// RULE 3 pre-push panel (2026-12-13, all three): the side panel's band from 600 to 839px had no
// test. There it sits BESIDE the primary pane, both on show, side by side. Crossing below 600px
// with it open (a phone rotated) closes it, and below 600px, where an open panel fills the page's
// cell, a navigation closes it so the new page (here Create contact's dialog) is not hidden.
test("side panel: beside the page from 600px; rotating or navigating below 600px closes it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 700, height: 800 });
  await page.goto("/contacts/");
  const scaffold = page.locator(".layout-scaffold");
  const opener = page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" });
  if ((await scaffold.getAttribute("data-support")) !== "expanded") await opener.click();
  const pane = page.locator("#layout-support");
  const mainPane = page.locator("main");
  await expect(pane).toBeVisible();
  await expect(mainPane).toBeVisible();
  await expect
    .poll(async () => {
      const p = (await pane.boundingBox())!;
      const m = (await mainPane.boundingBox())!;
      return { pane: Math.round(p.width), beside: m.x + m.width <= p.x, main: m.width > 0 };
    })
    .toEqual({ pane: 320, beside: true, main: true });

  // A phone rotated to portrait: the panel closes, the page shows.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(scaffold).toHaveAttribute("data-support", "collapsed");
  await expect(pane).toBeHidden();
  await expect(mainPane.getByRole("region", { name: /^Contacts/ }).first()).toBeVisible();

  // Below 600px: open it from the app bar, then go to Create contact through the drawer.
  await page.locator("header").first().getByRole("button", { name: "Show side panel" }).click();
  await expect(scaffold).toHaveAttribute("data-support", "expanded");
  await page.locator("header").first().getByRole("button", { name: "Open menu" }).click();
  await page.locator("dialog[open]").getByRole("link", { name: "Create contact" }).click();
  await expect(page).toHaveURL(/\/contacts\/new\/$/);
  await expect(scaffold).toHaveAttribute("data-support", "collapsed");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await expect(page.locator("dialog[open]").getByRole("textbox").first()).toBeVisible();
});
