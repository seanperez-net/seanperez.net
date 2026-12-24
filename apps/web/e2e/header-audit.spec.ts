import { expect, test } from "@playwright/test";

// The 2026-12-15 audit of the header rewrite: what it had broken, as a visitor sees it.

const search = (page: import("@playwright/test").Page) =>
  page.getByRole("combobox", { name: /search/i }).or(page.getByRole("searchbox")).first();

test("Ctrl+K opens the site search; closing it gives the focus back", async ({ page, isMobile }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Control+k");
  await expect(search(page)).toBeFocused();
  if (isMobile) return;
  await page.getByRole("button", { name: "Close search" }).click();
  await expect(page.locator("[data-action-id='search']")).toBeFocused();
});

test("the side panel's header is a pane header: one row, edge to edge, Close in its menus", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "beside the page from 600px");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/messages/sean-perez/");
  const pane = page.locator("#layout-support, aside[data-expanded]").first();
  if ((await pane.getAttribute("data-expanded")) !== "true")
    await page.getByRole("button", { name: "Contact me", exact: true }).click();
  await expect(pane).toHaveAttribute("data-expanded", "true");
  await page.waitForTimeout(400);
  const m = await pane.evaluate((el) => {
    const header = el.querySelector("header")!;
    const main = document.querySelector("main header")!;
    const r = (e: Element) => e.getBoundingClientRect();
    const close = [...header.querySelectorAll("button")].at(-1)!;
    return {
      columns: getComputedStyle(header).gridTemplateColumns.split(" ").length,
      padding: getComputedStyle(header).padding,
      height: r(header).height,
      mainHeight: r(main).height,
      side: r(header).right - r(close).right,
      overflow: header.parentElement!.scrollWidth - header.parentElement!.clientWidth,
      body: r(el.querySelector("[data-qds-support-content]")!).top - r(header).bottom,
    };
  });
  expect(m).toEqual({
    columns: 3, padding: "0px", height: m.mainHeight, mainHeight: m.mainHeight,
    // The last button ends on the pane's margin from 600px (owner 2026-12-23).
    side: 24, overflow: 0, body: 0,
  });
});

test("Home's posts scroll from the pane's top edge, no blank strip", async ({ page }) => {
  await page.goto("/");
  const gap = await page.evaluate(() => {
    const main = document.querySelector("main")!;
    const body = main.querySelector("[data-qds-pane-content]")!;
    return body.getBoundingClientRect().top - main.getBoundingClientRect().top;
  });
  expect(gap).toBe(0);
});

test("after the skip link, the keyboard scrolls the page", async ({ page, isMobile }) => {
  test.skip(isMobile, "a keyboard");
  await page.goto("/privacy/");
  await page.waitForLoadState("networkidle");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await skip.focus();
  await skip.press("Enter");
  await expect(page.locator("[data-qds-pane-content]").first()).toBeFocused();
  await page.keyboard.press("PageDown");
  await expect
    .poll(() =>
      page.evaluate(() =>
        Math.max(...[...document.querySelectorAll("main, main *")].map((e) => e.scrollTop)),
      ),
    )
    .toBeGreaterThan(50);
});

test("Settings says it opens a dialog", async ({ page }) => {
  await page.goto("/messages/");
  await expect(page.locator("[data-action-id='settings']")).toHaveAttribute("aria-haspopup", "dialog");
});

// Owner 2026-12-15: "give them all the same 8px"; "when you drop a button it always works the
// same". Icon or text, in any header: one gap from its neighbour; the last ends on the pane's
// margin from 600px (owner 2026-12-23: "put the end buttons on the margin too"; 24 at 1280px).
test("every pane header spaces its buttons the same: 8px apart, the last on the margin", async ({ page }) => {
  for (const path of ["/messages/", "/messages/sean-perez/", "/contacts/", "/contacts/sean-perez/", "/contacts/sean-perez/?edit"]) {
    // Settled before the next page: left 200ms after load, WebKit cancels the page's module loads
    // and the dev page spins on them, so the next `goto` never finishes.
    await page.goto(path, { waitUntil: "networkidle" });
    const headers = await page.evaluate(() =>
      [...document.querySelectorAll("main header, aside header")]
        .filter((h) => getComputedStyle(h).gridTemplateColumns.split(" ").length === 3 && h.getBoundingClientRect().width > 0)
        .map((h) => {
          const boxes = [...h.querySelectorAll(":scope > div:last-child :is(button, a)")]
            .filter((b) => !b.closest("[popover]"))
            .map((b) => b.getBoundingClientRect())
            .filter((b) => b.width > 0);
          const gaps = boxes.slice(1).map((b, i) => Math.round(b.left - boxes[i].right));
          const last = boxes.at(-1);
          return last ? [...gaps, Math.round(h.getBoundingClientRect().right - last.right)] : [];
        }),
    );
    const all = headers.flat();
    expect(all.length, path).toBeGreaterThan(0);
    // Headers with buttons only (a header without any has nothing to space).
    const withButtons = headers.filter((h) => h.length > 0);
    const ends = withButtons.map((h) => h.at(-1));
    const between = withButtons.flatMap((h) => h.slice(0, -1));
    expect(between.every((n) => n === 8), `${path}: ${all}`).toBe(true);
    // On the pane's margin at every width (owner 2026-12-23: "why don't the buttons on small
    // screens line up"): 16px on a phone, 24px from 600px.
    const end = page.viewportSize()!.width >= 600 ? 24 : 16;
    expect(ends.every((n) => n === end), `${path}: ${all}`).toBe(true);
  }
});

test("the header spans the pane on pages that scroll; the scrollbar starts under it", async ({ page }) => {
  for (const path of ["/contacts/sean-perez/?edit", "/contacts/sean-perez/", "/privacy/"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    const m = await page.evaluate(() => {
      const header = [...document.querySelectorAll("main header")].find(
        (h) => getComputedStyle(h).gridTemplateColumns.split(" ").length === 3 && h.getBoundingClientRect().width > 0,
      )!;
      const pane = header.parentElement!;
      const p = pane.getBoundingClientRect();
      const h = header.getBoundingClientRect();
      return { start: h.left - p.left, end: p.right - h.right, paneScrolls: pane.scrollHeight > pane.clientHeight };
    });
    expect(m, path).toEqual({ start: 0, end: 0, paneScrolls: false });
  }
});

// The app bar's last button (the account) is centred on the companion rail below it, with the
// side panel closed and open (the deleted "app bar on the page's grid" test checked it; restored
// after the 2026-12-23 pre-push review).
for (const width of [700, 1280])
  test(`${width}px: the account button is centred on the companion rail`, async ({ page, isMobile }) => {
    test.skip(isMobile, "the companion rail is from 600px");
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/contacts/", { waitUntil: "networkidle" });
    await expect(page.locator(".layout-scaffold")).toHaveAttribute("data-resumed", "");
    const centres = () =>
      page.evaluate(() => {
        const r = (el: Element) => el.getBoundingClientRect();
        const account = r(document.querySelector(".scaffold-appbar [aria-label^='Account']")!);
        const trail = r(document.querySelector("[data-layout-trail]")!);
        return Math.round(account.left + account.width / 2) - Math.round(trail.left + trail.width / 2);
      });
    await expect.poll(centres).toBe(0);
    const contact = page.locator("[data-layout-trail]").getByRole("button", { name: "Contact me" });
    await contact.click();
    await expect(contact).toHaveAttribute("aria-pressed", /true|false/);
    await page.waitForTimeout(700); // the track's spring
    await expect.poll(centres).toBe(0);
  });
