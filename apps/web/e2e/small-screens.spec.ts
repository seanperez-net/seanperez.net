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

test("safe areas: below 600px the bottom bar reaches the edge, the pane sits on it", async ({ page }) => {
  // Owner 2026-11-29: "why is the margin bottom fucked up": the home-indicator inset is space
  // INSIDE the surface that meets the edge, never a band under it. Since 2026-12-13 that surface
  // is the companion rail as the bottom bar (owner 2026-12-11): its buttons keep clear of the
  // inset, the primary pane ends on the bar's top with no inset of its own.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/messages/sean-perez/");
  await page.evaluate(() =>
    document.documentElement.style.setProperty("--safe-bottom", "34px"),
  );
  const bar = page.locator("[data-layout-trail]");
  const main = page.locator("main");
  await expect
    .poll(async () => {
      const b = (await bar.boundingBox())!;
      const m = (await main.boundingBox())!;
      const button = (await bar.getByRole("button").first().boundingBox())!;
      return {
        barBottom: Math.round(b.y + b.height),
        mainOnBar: Math.round(m.y + m.height) === Math.round(b.y),
        buttonClear: 844 - (button.y + button.height) >= 34,
        mainPad: await main.evaluate((el) => getComputedStyle(el).paddingBottom),
      };
    })
    .toEqual({ barBottom: 844, mainOnBar: true, buttonClear: true, mainPad: "0px" });
});

// RULE 3 pre-push panel (2026-12-13, all three): the side panel's band from 600 to 839px had no
// test. Since 2026-12-27 (owner: "analyze everything affected and then decide") it FLOATS there,
// over the primary pane's end, the page keeping its full width; beside it from 840px. Crossing below 600px
// with it open (a phone rotated) closes it, and below 600px, where an open panel fills the page's
// cell, a navigation closes it so the new page is not hidden.
test("side panel: floats over the page from 600px, beside it from 840px; rotating or navigating below 600px closes it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 700, height: 800 });
  await page.goto("/contacts/");
  const scaffold = page.locator(".layout-scaffold");
  const opener = page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" });
  // Resumed first: below 840px a server-rendered open panel starts collapsed (`Layout.Root`).
  await expect(scaffold).toHaveAttribute("data-resumed", "");
  if ((await scaffold.getAttribute("data-support")) !== "expanded") await opener.click();
  const pane = page.locator("#layout-support");
  const mainPane = page.locator("main");
  await expect(pane).toBeVisible();
  await expect(mainPane).toBeVisible();
  await expect
    .poll(async () => {
      const p = (await pane.boundingBox())!;
      const m = (await mainPane.boundingBox())!;
      const sideways = await mainPane.evaluate((el) => el.scrollWidth > el.clientWidth);
      return {
        pane: Math.round(p.width),
        over: p.x > m.x && Math.abs(p.x + p.width - (m.x + m.width)) <= 1,
        mainWide: m.width > 500,
        sideways,
      };
    })
    .toEqual({ pane: 320, over: true, mainWide: true, sideways: false });
  // From 840px it moves beside the page, the page narrowing to make room.
  await page.setViewportSize({ width: 960, height: 800 });
  await expect
    .poll(async () => {
      const p = (await pane.boundingBox())!;
      const m = (await mainPane.boundingBox())!;
      return { pane: Math.round(p.width), beside: m.x + m.width <= p.x };
    })
    .toEqual({ pane: 320, beside: true });
  await page.setViewportSize({ width: 700, height: 800 });

  // A phone rotated to portrait: the panel closes, the page shows.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(scaffold).toHaveAttribute("data-support", "collapsed");
  await expect(pane).toBeHidden();
  await expect(mainPane.getByRole("region", { name: /^Contacts/ }).first()).toBeVisible();

  // Below 600px the open panel covers the page and the app bar (full screen, 2026-12-13), so a
  // navigation comes from the browser: open a contact (client navigation), open the panel from
  // the bottom bar, go Back. The panel closes and the list shows.
  await mainPane.getByRole("link", { name: /Sean Perez/ }).first().click();
  await expect(page).toHaveURL(/\/contacts\/sean-perez\/$/);
  await expect(mainPane.getByRole("heading", { name: "Sean Perez" }).first()).toBeVisible();
  // The navigation's own close may still land after the click: retry until it stays open.
  await expect(async () => {
    const open = page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" });
    if ((await open.getAttribute("aria-pressed")) !== "true") await open.click();
    await expect(scaffold).toHaveAttribute("data-support", "expanded", { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect(pane).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/contacts\/$/);
  await expect(scaffold).toHaveAttribute("data-support", "collapsed");
  await expect(pane).toBeHidden();
  await expect(mainPane.getByRole("region", { name: /^Contacts/ }).first()).toBeVisible();
});

// 2026-12-13 (owner 2026-12-11: the bottom bar's toggle "in its end cell, raised circle when
// hidden"). Also guards two bugs found in Chrome that day: the toggle's layers escaping a static
// button (the page scrolled sideways) and the closed pane scrolling the scaffold (`overflow: clip`).
test("bottom bar: hide and show from its end cell; nothing scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/messages/sean-perez/");
  const bar = page.locator("[data-layout-trail]");
  const main = page.locator("main");
  const hide = bar.getByRole("button", { name: "Hide side panel" });
  const state = () =>
    page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const s = document.querySelector(".layout-scaffold")!;
      return {
        barH: Math.round(r("[data-layout-trail]").height),
        mainTop: Math.round(r("main").top),
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        scaffoldScroll: s.scrollTop,
      };
    });
  await expect(hide).toBeVisible();
  const hb = (await hide.boundingBox())!;
  const bb = (await bar.boundingBox())!;
  // In the bar's end cell, centred in its 64dp row.
  expect(Math.round(hb.y + hb.height / 2)).toBe(Math.round(bb.y + 32));
  expect(Math.round(hb.x + hb.width)).toBeGreaterThan(390 - 64);
  expect(await state()).toMatchObject({ barH: 64, mainTop: 64, sideways: 0, scaffoldScroll: 0 });
  await hide.click();
  const show = page.getByRole("button", { name: "Show side panel" });
  await expect(show).toHaveAttribute("aria-expanded", "false");
  await expect.poll(state).toMatchObject({ mainTop: 64, sideways: 0, scaffoldScroll: 0 });
  await expect(bar.getByRole("button", { name: "Contact me" })).toBeHidden();
  // Owner 2026-12-14: hidden, it is the SAME small tab in the corner at every width ("how hard
  // is it for it not to change on sizes"), as low as it can go, where the phone's bar puts it
  // ("as far down as possible like the mobile one in all layouts"), and level with light / dark
  // ("move the switch down to the same line"). Measured once it has stopped sliding.
  const centre = (b: { y: number; height: number }) => Math.round(b.y + b.height / 2);
  const placed = async () => {
    await page.mouse.move(10, 200);
    const b = (await show.boundingBox())!;
    const vw = page.viewportSize()!;
    return {
      peek: Math.round(vw.width - b.x),
      centre: centre(b),
      width: Math.round(b.width),
      height: Math.round(b.height),
    };
  };
  const settled = async () => {
    let last = await placed();
    await expect(async () => {
      await page.waitForTimeout(150);
      const now = await placed();
      const same = JSON.stringify(now) === JSON.stringify(last);
      last = now;
      expect(same).toBe(true);
    }).toPass();
    return last;
  };
  const phone = await settled();
  // Same height as when the bar showed it; a tab, not the circle.
  expect(phone.centre).toBe(centre(hb));
  expect(phone.width).toBeGreaterThan(phone.height);
  expect(phone.peek).toBeLessThan(phone.width);
  const mb = (await main.boundingBox())!;
  expect(Math.round(mb.y + mb.height)).toBe(844 - (await state()).barH);
  await show.click();
  await expect(hide).toBeVisible();
  await expect.poll(state).toMatchObject({ barH: 64, mainTop: 64, sideways: 0, scaffoldScroll: 0 });
  // The same tab on a wide window, in the same corner, level with the rail's light / dark.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/messages/sean-perez/");
  await page.getByRole("button", { name: "Hide side panel" }).click();
  await expect(show).toHaveAttribute("aria-expanded", "false");
  const wide = await settled();
  expect({ ...wide, centre: 0 }).toEqual({ ...phone, centre: 0 });
  expect(800 - wide.centre).toBe(844 - phone.centre);
  const swb = (await page.getByRole("button", { name: /Swap light and dark/ }).boundingBox())!;
  expect(centre(swb)).toBe(wide.centre);
});
