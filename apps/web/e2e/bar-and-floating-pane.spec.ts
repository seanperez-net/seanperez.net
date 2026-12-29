import { expect, test, type Page } from "@playwright/test";

/**
 * Owner 2026-12-27, checked by what is on screen (memory "e2e from intent"); the cases are the
 * RULE 3 panel's (opus, sonnet, fable) of that day:
 * - phones: the bottom bar stands on the bottom edge (the home indicator's inset, not the 40px
 *   browser tap floor); five companions fit a 360px bar, none cut off or overlapping; with the
 *   bar hidden the page keeps the tap floor;
 * - 600-839px: (owner 2026-12-29, replacing the 2026-12-27 floating pane: "why is the side panel
 *   floating at all it should never") the side pane sits BESIDE the page as at every width from
 *   600px, open on load; a list-detail draws no box of its own, and a pane with less than its
 *   minimum scrolls sideways ITSELF ("the scroll bar is outside the pane ... the overflow being on
 *   the wrong thing"), never the `<main>` around it or the page.
 * - phones: the sheet opens at full height; a drag down closes it.
 */

const norm = (c: string) => c.replace(/[\s,]/g, "");

async function resumed(page: Page) {
  await expect(page.locator(".layout-scaffold")).toHaveAttribute("data-resumed", "");
}

test.describe("phone", () => {
  test.skip(({ isMobile }) => !isMobile, "phones only");

  for (const width of [360, 402]) {
    test(`${width}px: the bar is on the bottom edge and its five companions fit`, async ({ page }) => {
      await page.setViewportSize({ width, height: 760 });
      await page.goto("/maps/", { waitUntil: "networkidle" });
      await resumed(page);
      const m = await page.evaluate(() => {
        const bar = document.querySelector("[data-layout-trail]") as HTMLElement;
        const items = [...bar.querySelectorAll("button[aria-pressed]")].map((b) => b.getBoundingClientRect());
        const labels = [...bar.querySelectorAll("button[aria-pressed] span")].filter(
          (s) => s.textContent?.trim() && s.children.length === 0,
        );
        let overlap = 0;
        for (let i = 1; i < items.length; i++) overlap = Math.max(overlap, items[i - 1].right - items[i].left);
        return {
          count: items.length,
          barBottom: Math.round(bar.getBoundingClientRect().bottom),
          innerHeight,
          first: Math.round(items[0].left),
          last: Math.round(items.at(-1)!.right),
          overlap,
          narrowest: Math.min(...items.map((r) => Math.round(r.width))),
          cut: labels.filter((l) => l.scrollWidth > l.clientWidth).length,
          scrolls: bar.querySelector("button[aria-pressed]")!.parentElement!.scrollWidth >
            bar.querySelector("button[aria-pressed]")!.parentElement!.clientWidth,
        };
      });
      expect(m.count).toBe(5);
      // On the edge: no tap floor under it (no home indicator in the emulator).
      expect(m.barBottom).toBe(m.innerHeight);
      expect(m.first).toBeGreaterThanOrEqual(0);
      expect(m.last).toBeLessThanOrEqual(width);
      expect(m.overlap).toBeLessThanOrEqual(0.5);
      expect(m.narrowest).toBeGreaterThanOrEqual(56);
      expect(m.cut).toBe(0);
      expect(m.scrolls).toBe(false);
    });
  }

  test("the bar hidden: the page keeps the browser tap floor", async ({ page }) => {
    await page.goto("/messages/sean-perez/", { waitUntil: "networkidle" });
    await resumed(page);
    const floor = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.cssText = "position:fixed;height:var(--safe-tap-bottom)";
      document.body.append(probe);
      const h = probe.getBoundingClientRect().height;
      probe.remove();
      return h;
    });
    const toggle = page.locator("[data-layout-trail]").locator("xpath=..").getByRole("button", { name: /Hide/ }).first();
    await toggle.click();
    await expect(page.locator("[data-layout-trail]")).toHaveAttribute("data-shown", "false");
    await expect
      .poll(() => page.evaluate(() => innerHeight - Math.round(document.querySelector("main")!.getBoundingClientRect().bottom)))
      .toBeGreaterThanOrEqual(Math.round(floor));
  });
});

test.describe("600-839px", () => {
  test.skip(({ isMobile }) => isMobile, "from 600px only");

  async function openContact(page: Page, width = 700) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/messages/", { waitUntil: "networkidle" });
    await resumed(page);
    const scaffold = page.locator(".layout-scaffold");
    if ((await scaffold.getAttribute("data-support")) !== "expanded")
      await page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" }).click();
    await expect(scaffold).toHaveAttribute("data-support", "expanded");
    await page.waitForTimeout(700);
  }

  test("beside the page; the list pane keeps its minimum and scrolls sideways itself, nothing around it does", async ({ page }) => {
    await openContact(page);
    const m = await page.evaluate(() => {
      const main = document.querySelector("main")!;
      const list = main.querySelector("[data-qds-list-pane]") as HTMLElement;
      const ld = main.querySelector("[data-qds-list-detail]")!;
      const pane = document.querySelector("#layout-support")!;
      const a = main.getBoundingClientRect();
      const l = list.getBoundingClientRect();
      const s = pane.getBoundingClientRect();
      return {
        beside: Math.round(a.right) <= Math.round(s.left),
        listInMain: Math.abs(l.left - a.left) <= 1 && Math.abs(l.right - a.right) <= 1,
        listScrolls: list.scrollWidth > list.clientWidth,
        listContent: list.scrollWidth,
        mainScrolls: main.scrollWidth > main.clientWidth,
        pageSideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        wrapperBox: getComputedStyle(ld).display,
        sameBottom: Math.abs(l.bottom - s.bottom) <= 1,
      };
    });
    expect(m.beside).toBe(true);
    expect(m.listInMain).toBe(true);
    expect(m.listScrolls).toBe(true);
    expect(m.listContent).toBeGreaterThanOrEqual(360);
    expect(m.mainScrolls).toBe(false);
    expect(m.pageSideways).toBe(0);
    expect(m.wrapperBox).toBe("contents");
    expect(m.sameBottom).toBe(true);
  });

  test("open on load at 700px as at 1100px; Escape leaves it open beside the page", async ({ page }) => {
    for (const width of [700, 1100]) {
      await openContact(page, width);
      await page.reload({ waitUntil: "networkidle" });
      await resumed(page);
      await expect(page.locator(".layout-scaffold"), `${width}px`).toHaveAttribute("data-support", "expanded");
    }
    await page.setViewportSize({ width: 700, height: 800 });
    await page.locator("#layout-support").getByRole("textbox").first().focus();
    await page.keyboard.press("Escape");
    await expect(page.locator(".layout-scaffold")).toHaveAttribute("data-support", "expanded");
  });
});

test.describe("phone sheet", () => {
  test.skip(({ isMobile }) => !isMobile, "phones only");

  test("it opens at full height; dragged down by its handle it closes", async ({ page }) => {
    await page.goto("/messages/", { waitUntil: "networkidle" });
    await resumed(page);
    await page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" }).click();
    const pane = page.locator("#layout-support");
    await expect(page.locator(".layout-scaffold")).toHaveAttribute("data-support", "expanded");
    await page.waitForTimeout(700);
    const full = await pane.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const body = el.parentElement!.querySelector(".scaffold-body, main")!.getBoundingClientRect();
      return { top: Math.round(r.top), bodyTop: Math.round(body.top) };
    });
    expect(Math.abs(full.top - full.bodyTop)).toBeLessThanOrEqual(1);
    // A slow drag of the handle to the bottom: past half, so it closes.
    await pane.locator("[data-sheet-handle]").evaluate(async (h) => {
      const r = h.getBoundingClientRect();
      const x = r.x + r.width / 2;
      let y = r.y + r.height / 2;
      const ev = (t: string) =>
        new PointerEvent(t, { pointerId: 9, pointerType: "touch", clientX: x, clientY: y, bubbles: true, isPrimary: true });
      h.dispatchEvent(ev("pointerdown"));
      while (y < innerHeight - 20) {
        y += 12;
        window.dispatchEvent(ev("pointermove"));
        await new Promise((r) => setTimeout(r, 16));
      }
      await new Promise((r) => setTimeout(r, 200));
      window.dispatchEvent(ev("pointerup"));
    });
    await expect(page.locator(".layout-scaffold")).toHaveAttribute("data-support", "collapsed");
  });
});
