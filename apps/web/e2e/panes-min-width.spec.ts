import { expect, test, type Page } from "@playwright/test";

/**
 * The owner's requests of 2026-12-14, checked by what is on screen (memory "e2e from intent"):
 * - panes "have a min width and can shrink until then", then "the whole pane" scrolls sideways,
 *   keeping the gap and "rounded on both sides" next to the side pane; the map stays fluid;
 * - a click on the rail's menu button always opens the drawer beside the page; with the side
 *   pane open and no room for both (600-840px), it closes the side pane (owner's choice), and
 *   opening the side pane again floats the drawer;
 * - Messages: Send inside the message box, the box as wide as the bubbles, the messages' menus
 *   in their own column beside it, the transcript's scrollbar at the pane's end edge.
 */

const box = (page: Page, sel: string) =>
  page.evaluate((s) => {
    const r = document.querySelector(s)!.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width) };
  }, sel);

async function openSupport(page: Page) {
  const scaffold = page.locator(".layout-scaffold");
  if ((await scaffold.getAttribute("data-support")) !== "expanded")
    await page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" }).click();
  await expect(scaffold).toHaveAttribute("data-support", "expanded");
  await page.waitForTimeout(600);
}

test.describe("from 600px", () => {
  test.skip(({ isMobile }) => isMobile, "from 600px only");

  test("a pane keeps its minimum width and scrolls as a whole; gap and corners kept; the map is fluid", async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 800 });
    for (const url of ["/messages/sean-perez/", "/contacts/"]) {
      await page.goto(url);
      await openSupport(page);
      const m = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        const cs = getComputedStyle(main);
        const a = main.getBoundingClientRect(), s = document.querySelector(".scaffold-support > div")!.getBoundingClientRect();
        return {
          content: main.scrollWidth,
          shown: main.clientWidth,
          gap: Math.round(s.left - a.right),
          radii: [cs.borderStartStartRadius, cs.borderStartEndRadius, cs.borderEndEndRadius, cs.borderEndStartRadius],
          pageSideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      // The pane is narrower than its content, which holds the 360px minimum, and it scrolls.
      expect(m.shown, url).toBeLessThan(360);
      expect(m.content, url).toBeGreaterThanOrEqual(360);
      // The side pane sits beside it, not over it: the gap shows, every corner is round.
      expect(m.gap, url).toBe(24);
      for (const r of m.radii) expect(parseFloat(r), url).toBeGreaterThan(0);
      // Nothing else scrolls sideways.
      expect(m.pageSideways, url).toBe(0);
    }
    // The map is the exception: it shrinks with the window.
    await page.goto("/maps/");
    await openSupport(page);
    const map = await page.evaluate(() => {
      const main = document.querySelector("main")!;
      return { content: main.scrollWidth, shown: main.clientWidth };
    });
    expect(map.content).toBe(map.shown);
  });

  test("700px with the side pane open: the menu button docks the drawer and closes the side pane; reopening it floats the drawer", async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 800 });
    await page.goto("/messages/sean-perez/");
    await openSupport(page);
    const menu = page.locator("[data-layout-rail] button").first();
    await menu.click();
    await page.mouse.move(400, 500);
    await page.waitForTimeout(800);
    const rail = await box(page, "[data-layout-rail]");
    const drawer = await box(page, "#layout-drawer");
    const main = await box(page, "main");
    expect(drawer.left).toBeGreaterThanOrEqual(rail.right - 1);
    expect(drawer.width).toBeGreaterThan(200);
    expect(main.left).toBeGreaterThanOrEqual(drawer.right - 1);
    expect(await page.locator("#layout-drawer").evaluate((d) => d.matches(":popover-open"))).toBe(false);
    // The side pane is closed: nothing of it on screen.
    await expect(page.getByRole("heading", { name: "Contact me" })).toBeHidden();
    // Opening it again: the side pane shows and the drawer leaves the page's row (floats).
    await page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" }).click();
    await expect(page.getByRole("heading", { name: "Contact me" })).toBeVisible();
    await page.mouse.move(400, 500);
    await expect.poll(async () => (await box(page, "main")).left).toBe(rail.right);
  });
});

for (const size of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`Messages ${size.width}px: Send inside the box, the box as wide as the bubbles, menus beside it, scrollbar at the pane's edge`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/messages/assistant/");
    const field = page.locator("[data-chat-composer] textarea");
    const text = "A message long enough to fill the whole bubble width on any screen size here, so it wraps onto more lines than one.";
    await field.fill(text);
    await field.press("Enter");
    const bubble = page.locator("main li").filter({ hasText: text }).last();
    await expect(bubble).toBeVisible();
    const m = await page.evaluate((t) => {
      const r = (e: Element) => e.getBoundingClientRect();
      const li = [...document.querySelectorAll("main li")].filter((l) => l.textContent?.includes(t)).pop()!;
      // The bubble is the message's paragraph (`ChatMessageBubble`).
      const bub = [...li.querySelectorAll("p")].find((e) => e.textContent?.includes(t))!;
      const form = document.querySelector("[data-chat-composer]")!;
      const outline = form.querySelector("textarea")!.closest("[data-qds-text-field]") ?? form.firstElementChild!;
      const send = form.querySelector("button[type=submit]")!;
      const menuBtn = li.querySelector("button[aria-haspopup]");
      const log = document.querySelector("main [role=log]")!;
      let scroller: Element = log;
      while (scroller && getComputedStyle(scroller).overflowY !== "scroll" && getComputedStyle(scroller).overflowY !== "auto") scroller = scroller.parentElement!;
      // The conversation's own pane (two panes from 840px: list and detail).
      const main = form.closest("[data-qds-detail-pane]") ?? document.querySelector("main")!;
      const o = r(outline), s = r(send), b = r(bub), sc = r(scroller), mn = r(main);
      return {
        sendInside: s.left >= o.left && s.right <= o.right && s.top >= o.top && s.bottom <= o.bottom,
        boxEnd: Math.round(o.right),
        bubbleEnd: Math.round(b.right),
        menuBeside: menuBtn ? Math.round(r(menuBtn).left) >= Math.round(o.right) : null,
        scrollerEnd: Math.round(sc.right),
        paneEnd: Math.round(mn.right),
        boxStart: Math.round(o.left),
        paneStart: Math.round(mn.left),
      };
    }, text);
    expect(m.sendInside).toBe(true);
    // Owner: "the message send square container should be the same size as the text bubbles".
    expect(m.boxEnd).toBe(m.bubbleEnd);
    expect(m.menuBeside).toBe(true);
    // Owner: "the scroll bar should be all the way at the end".
    expect(m.scrollerEnd).toBe(m.paneEnd);
    // Not bleeding: the box starts on the pane's margin (16px phone, 24px from 600px).
    expect(m.boxStart - m.paneStart).toBe(size.width < 600 ? 16 : 24);
  });
}

test.describe("app bar on the page's grid", () => {
  test.skip(({ isMobile }) => isMobile, "from 600px only");
  // Owner 2026-12-14: "why the buttons are not in their grid in the header". The app bar's search
  // ends on the last pane's margin line, where that pane header's buttons end, side panel open or
  // closed; the account button is centred on the companion rail.
  for (const width of [1000, 1280]) {
    test(`${width}px: search ends with the pane header's buttons; account over the companion rail`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/messages/sean-perez/");
      const measure = () =>
        page.evaluate(() => {
          const r = (e: Element) => e.getBoundingClientRect();
          const search = r(document.querySelector("header [aria-label='Search the site']")!);
          const account = r(document.querySelector("header [aria-label^='Account']")!);
          const trail = r(document.querySelector("[data-layout-trail]")!);
          // The buttons in the header row of whichever pane is last on screen.
          const panes = [...document.querySelectorAll(".scaffold-support > div, [data-qds-detail-pane]")].filter((e) => r(e).width > 40 && getComputedStyle(e).visibility !== "hidden");
          const last = panes.sort((a, b) => r(b).right - r(a).right)[0];
          const ends = [...last.querySelectorAll("button")].filter((b) => r(b).width > 0 && r(b).top < 130).map((b) => Math.round(r(b).right));
          return {
            searchEnd: Math.round(search.right),
            paneButtonsEnd: Math.max(...ends),
            accountCentre: Math.round(account.left + account.width / 2),
            trailCentre: Math.round(trail.left + trail.width / 2),
          };
        });
      for (const open of [false, true]) {
        const sup = await page.locator(".layout-scaffold").getAttribute("data-support");
        if ((sup === "expanded") !== open) {
          await page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" }).click();
          await page.waitForTimeout(700);
        }
        const m = await measure();
        expect(m.searchEnd, `side panel ${open ? "open" : "closed"}`).toBe(m.paneButtonsEnd);
        expect(m.accountCentre).toBe(m.trailCentre);
      }
    });
  }
});
