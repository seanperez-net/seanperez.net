import { expect, test, type Page } from "@playwright/test";

/**
 * The owner's requests of 2026-12-14, checked by what is on screen (memory "e2e from intent"):
 * - panes "have a min width and can shrink until then", then "the whole pane" scrolls sideways,
 *   keeping the gap and "rounded on both sides" next to the side pane; since 2026-12-29 every
 *   pane the same (the map and conversation too), each scrolling itself;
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
  // Resumed first: below 840px a server-rendered open panel starts collapsed (`Layout.Root`).
  await expect(scaffold).toHaveAttribute("data-resumed", "");
  if ((await scaffold.getAttribute("data-support")) !== "expanded")
    await page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" }).click();
  await expect(scaffold).toHaveAttribute("data-support", "expanded");
  await page.waitForTimeout(600);
}

test.describe("from 600px", () => {
  test.skip(({ isMobile }) => isMobile, "from 600px only");

  test("beside the side pane at every width: each pane keeps its minimum and scrolls sideways itself, the map and conversation too", async ({ page }) => {
    // Owner 2026-12-29: the side pane never floats ("it should never except maybe in the bottom
    // drawer"); "the scroll bar is outside the pane ... the overflow being on the wrong thing";
    // "why doesnt the map pane have a min size also the same as all the panes".
    await page.setViewportSize({ width: 700, height: 800 });
    for (const url of ["/messages/sean-perez/", "/contacts/sean-perez/", "/maps/"]) {
      // Idle first: the loop leaves this page for the next (the WebKit freeze, PLAN.md 2026-12-16).
      await page.goto(url, { waitUntil: "networkidle" });
      await openSupport(page);
      const f = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        const a = main.getBoundingClientRect(), s = document.querySelector("#layout-support")!.getBoundingClientRect();
        // The pane on show: the `<main>`, or its shown list-detail pane.
        const pane = ([...main.querySelectorAll(":scope > [data-qds-list-detail] > section")] as HTMLElement[])
          .find((p) => p.getBoundingClientRect().width > 0) ?? main;
        const cs = getComputedStyle(pane);
        return {
          beside: Math.round(a.right) <= Math.round(s.left),
          paneScrolls: pane.scrollWidth > pane.clientWidth,
          paneContent: pane.scrollWidth,
          mainScrolls: pane !== main && main.scrollWidth > main.clientWidth,
          radii: [cs.borderStartStartRadius, cs.borderStartEndRadius, cs.borderEndEndRadius, cs.borderEndStartRadius],
          pageSideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      expect(f.beside, url).toBe(true);
      expect(f.paneScrolls, url).toBe(true);
      expect(f.paneContent, url).toBeGreaterThanOrEqual(360);
      expect(f.mainScrolls, url).toBe(false);
      for (const r of f.radii) expect(parseFloat(r), url).toBeGreaterThan(0);
      expect(f.pageSideways, url).toBe(0);
    }
    await page.setViewportSize({ width: 960, height: 800 });
    for (const url of ["/messages/sean-perez/", "/contacts/"]) {
      await page.goto(url, { waitUntil: "networkidle" });
      await openSupport(page);
      const m = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        const a = main.getBoundingClientRect(), s = document.querySelector(".scaffold-support > div")!.getBoundingClientRect();
        return {
          sideways: [main, ...main.querySelectorAll("section")].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "visible"),
          gap: Math.round(s.left - a.right),
          pageSideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      // With room, nothing scrolls sideways; the gap shows.
      expect(m.sideways, url).toBe(false);
      expect(m.gap, url).toBe(24);
      expect(m.pageSideways, url).toBe(0);
    }
  });

  test("700px with the side pane open: the menu button docks the drawer and closes the side pane; reopening it floats the drawer", async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 800 });
    await page.goto("/messages/sean-perez/");
    await openSupport(page);
    const menu = page.locator("[data-layout-rail] button").first();
    await menu.click();
    await page.mouse.move(400, 500);
    // Its track slides open: measured once it is at its full width.
    await expect.poll(async () => Math.round((await box(page, "#layout-drawer")).width)).toBe(240);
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

// Sean's thread, which builds have: the composer without a sent bubble (a message to Sean opens
// Contact me, it leaves no bubble). The bubble's width and menu are the `@dev` test below.
for (const size of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`Sean's thread ${size.width}px: Send inside the box, the box on the pane's margins, scrollbar at the pane's edge`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/messages/sean-perez/");
    await expect(page.locator("[data-chat-composer] textarea")).toBeVisible();
    const m = await page.evaluate(() => {
      const r = (e: Element) => e.getBoundingClientRect();
      const form = document.querySelector("[data-chat-composer]")!;
      const o = r(form.querySelector("textarea")!.closest("[data-qds-text-field]") ?? form.firstElementChild!);
      const s = r(form.querySelector("button[type=submit]")!);
      let scroller: Element = document.querySelector("main [role=log]")!;
      while (!/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement!;
      const pane = r(form.closest("[data-qds-detail-pane]") ?? document.querySelector("main")!);
      return {
        sendInside: s.left >= o.left && s.right <= o.right && s.top >= o.top && s.bottom <= o.bottom,
        start: Math.round(o.left - pane.left),
        scrollerEnd: Math.round(r(scroller).right - pane.right),
        below: o.bottom <= pane.bottom,
      };
    });
    expect(m).toEqual({ sendInside: true, start: size.width < 600 ? 16 : 24, scrollerEnd: 0, below: true });
  });
}

for (const size of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`Messages ${size.width}px: Send inside the box, the box as wide as the bubbles, menus beside it, scrollbar at the pane's edge`,
    // The Assistant's thread: hidden in builds (`demo/wip.ts`).
    { tag: "@dev" }, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/messages/assistant/");
    const field = page.locator("[data-chat-composer] textarea");
    const text = "A message long enough to fill the whole bubble width on any screen size here, so it wraps onto more lines than one.";
    await field.fill(text);
    await field.press("Enter");
    const bubble = page.locator("main [role=log] li").filter({ hasText: text }).last();
    await expect(bubble).toBeVisible();
    const m = await page.evaluate((t) => {
      const r = (e: Element) => e.getBoundingClientRect();
      const li = [...document.querySelectorAll("main [role=log] li")].filter((l) => l.textContent?.includes(t)).pop()!;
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
