import { expect, test, type Page } from "@playwright/test";

/**
 * Owner 2026-12-27, checked by what is on screen (memory "e2e from intent"); the cases are the
 * RULE 3 panel's (opus, sonnet, fable) of that day:
 * - phones: the bottom bar stands on the bottom edge (the home indicator's inset, not the 40px
 *   browser tap floor); five companions fit a 360px bar, none cut off or overlapping; with the
 *   bar hidden the page keeps the tap floor;
 * - 600-839px: the side pane floats over the page's end (the page keeps its width), one fill
 *   (header, body and the fields' label patch), Escape closes it, and closed it is hidden.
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
    await page.goto("/messages/sean-perez/", { waitUntil: "networkidle" });
    await resumed(page);
    await page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" }).click();
    await expect(page.locator(".layout-scaffold")).toHaveAttribute("data-support", "expanded");
    await page.waitForTimeout(700);
  }

  test("the pane floats on top, in one fill, its fields' label patch included", async ({ page }) => {
    await openContact(page);
    const m = await page.evaluate(() => {
      const pane = document.querySelector("#layout-support")!;
      const r = pane.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const panel = pane.querySelector(":scope > .layout-pane-rulers") as HTMLElement;
      const header = panel.querySelector(":scope > header")!;
      const field = pane.querySelector("input, textarea")!;
      return {
        onTop: !!hit && pane.contains(hit),
        panelBg: getComputedStyle(panel).backgroundColor,
        headerBg: getComputedStyle(header).backgroundColor,
        // Resolved as a colour (the build writes hex, the dev server rgb()).
        fieldBg: (() => {
          const probe = document.createElement("span");
          probe.style.backgroundColor = "var(--field-bg)";
          field.parentElement!.append(probe);
          const c = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return c;
        })(),
      };
    });
    expect(m.onTop).toBe(true);
    expect(["rgba(0, 0, 0, 0)", m.panelBg]).toContain(m.headerBg);
    expect(norm(m.fieldBg)).toBe(norm(m.panelBg));
  });

  test("Escape closes it; closed, it is hidden and the opener is not pressed", async ({ page }) => {
    await openContact(page);
    await page.locator("#layout-support").getByRole("textbox").first().focus();
    await page.keyboard.press("Escape");
    await expect(page.locator(".layout-scaffold")).toHaveAttribute("data-support", "collapsed");
    await expect(page.locator("#layout-support")).toBeHidden();
    await expect(
      page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  test("right to left: it floats over the page's start side", async ({ page }) => {
    await openContact(page);
    await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const a = document.querySelector("main")!.getBoundingClientRect();
      const s = document.querySelector("#layout-support")!.getBoundingClientRect();
      return { left: Math.round(s.left - a.left), inside: s.right < a.right };
    });
    expect(Math.abs(m.left)).toBeLessThanOrEqual(1);
    expect(m.inside).toBe(true);
  });
});
