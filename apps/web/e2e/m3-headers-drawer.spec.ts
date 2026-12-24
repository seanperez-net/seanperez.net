/**
 * M3 app bar rules and drawer subheads (2026-11-29), the gaps the RULE 3 review panel agreed on.
 *
 * - The Messages conversation header shows at most two icon buttons and never one the companion
 *   rail already shows (the rail, or below 600px the bottom bar, holds Contact me and the
 *   details): Full screen from 600px.
 * - The Contacts drawer's "Fix & manage" and "Labels" are subheads (no expand buttons, rows
 *   always shown); "Create label" is the Labels "+" link, not a row.
 * - Icon-only menu triggers (`Menu.Trigger look="icon"`) are circles: 40 x 40 with a 24px icon.
 */
import { expect, test } from "@playwright/test";

test("conversation header: two icon buttons, none duplicated", async ({
  page,
  isMobile,
}) => {
  await page.goto("/messages/sean-perez/");
  const header = page.locator("main header").filter({
    has: page.getByRole("heading", { name: "Sean Perez" }),
  });
  await expect(header).toBeVisible();
  const visibleButtons = header.locator("button:visible, a:visible");
  if (isMobile) {
    // Since 2026-12-13 the bottom bar holds Contact me and the details: the header has neither.
    await expect(header.getByRole("button", { name: "Contact me" })).toHaveCount(0);
    await expect(header.getByRole("button", { name: "Conversation details" })).toHaveCount(0);
    await expect(header.getByRole("button", { name: "Full screen" })).toBeHidden();
    const details = page.locator("[data-layout-trail]").getByRole("button", { name: "Conversation details" });
    await details.click();
    await expect(page.locator("#layout-support")).toBeVisible();
  } else {
    await expect(header.getByRole("button", { name: "Contact me" })).toBeHidden();
    await expect(
      header.getByRole("button", { name: "Conversation details" }),
    ).toBeHidden();
    // Back, and at most two actions (Full screen; Search only in WIP builds).
    expect(await visibleButtons.count()).toBeLessThanOrEqual(3);
  }
  await expect(header.getByRole("button", { name: "More actions" })).toHaveCount(0);
});

test("Contacts drawer: subheads, not dropdowns; Create label is the +", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the docked drawer is from 600px");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/contacts/");
  const drawer = page.locator("#layout-drawer");
  const labels = drawer.getByRole("group", { name: "Labels" });
  await expect(labels).toBeVisible();
  const create = labels.getByRole("link", { name: "Create label" });
  await expect(create).toHaveAttribute("href", "/contacts/label/new/");
  await expect(drawer.locator("button[aria-expanded]")).toHaveCount(0);
  const fix = drawer.getByRole("group", { name: "Fix & manage" });
  for (const name of ["Merge & fix", "Import", "Trash"])
    await expect(fix.getByRole("link", { name })).toBeVisible();

  await create.click();
  await expect(page).toHaveURL(/\/contacts\/label\/new\/$/);
  await expect
    .poll(() => page.locator("dialog[open]").evaluate((el) => el.matches(":modal")))
    .toBe(true);
});

test("icon-only menu triggers are 40px circles with 24px icons", async ({
  page,
}) => {
  await page.goto("/contacts/");
  const trigger = page
    .locator("main")
    .getByRole("button", { name: "More actions", exact: true });
  await expect(trigger).toBeVisible();
  const box = await trigger.boundingBox();
  expect(box!.width).toBe(40);
  expect(box!.height).toBe(40);
  const icon = await trigger.locator("[data-qds-icon]").boundingBox();
  expect(icon!.width).toBe(24);
});

test("side panel opener never covers Send; from 600px it lines up with light / dark", async ({
  page,
  isMobile,
}) => {
  // Owner 2026-11-29: "move the side panel tab off the send buttons ... the light dark switch in
  // the rail should match the toggle on the sub rail".
  await page.goto("/messages/sean-perez/");
  const send = page.locator("main").getByRole("button", { name: /^Send/ });
  await expect(send).toBeVisible();
  // Since 2026-12-13 there is no app bar opener: below 600px the companion rail is the bottom
  // bar (owner 2026-12-11), from 600px the trailing rail with its toggle.
  const appBarOpener = page.locator("header").first().getByRole("button", { name: "Show side panel" });
  // Every control that opens the panel here, wherever it sits: none covers Send.
  const openers = isMobile
    ? page.locator("[data-layout-trail]").getByRole("button").filter({ visible: true })
    : page.getByRole("button", { name: /^(Show|Hide) side panel$/ }).filter({ visible: true });
  const opener = openers.last();
  await expect(opener).toBeVisible();
  const b = (await send.boundingBox())!;
  for (const box of await Promise.all((await openers.all()).map((o) => o.boundingBox()))) {
    const a = box!;
    const overlap =
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    expect(overlap).toBe(false);
  }
  const a = (await opener.boundingBox())!;
  if (isMobile) {
    // The bar holds the openers: the conversation header has none, the app bar none.
    await expect(appBarOpener).toHaveCount(0);
    await expect(
      page.locator("main header").getByRole("button", { name: /^(Contact me|Conversation details)$/ }),
    ).toHaveCount(0);
    // The bar sits under the page, edge to edge; a companion opens as a bottom sheet on it, half
    // the page's row, the page still on show above it (owner 2026-12-23: "that way you can
    // still see behind it"; full screen until then).
    await page.goto("/contacts/");
    const bar = page.locator("[data-layout-trail]");
    const contact = bar.getByRole("button", { name: "Contact me" });
    await expect(contact).toHaveAttribute("aria-pressed", "false");
    const barBox = (await bar.boundingBox())!;
    const mainBox = (await page.locator("main").boundingBox())!;
    expect(Math.round(mainBox.y + mainBox.height)).toBeLessThanOrEqual(Math.round(barBox.y));
    expect(Math.round(barBox.width)).toBe(page.viewportSize()!.width);
    await contact.click();
    const sheet = page.locator("#layout-support");
    await expect(sheet).toBeVisible();
    await expect(contact).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(async () => {
        const box = (await sheet.boundingBox())!;
        const half = Math.round(mainBox.y + (barBox.y - mainBox.y) / 2);
        return {
          halfway: Math.abs(Math.round(box.y) - half) <= 1,
          bottom: Math.round(box.y + box.height),
          rounded: (await sheet.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)) !== "0px",
          pageShown: await page.locator("main").evaluate((el) => getComputedStyle(el).visibility === "visible"),
        };
      })
      .toEqual({ halfway: true, bottom: Math.round(barBox.y), rounded: true, pageShown: true });
    // Closing gives focus back to the bar's button.
    await sheet.getByRole("button", { name: /^Close/ }).first().click();
    await expect(page.locator("main")).toBeVisible();
    await expect(contact).toBeFocused();
    await expect(contact).toHaveAttribute("aria-pressed", "false");
  } else {
    // From 600px the companion rail holds the toggle: the app bar action is hidden.
    await expect(appBarOpener).toBeHidden();
    // Both on one line, their centres level (owner 2026-12-14: "move the switch down to the same
    // line"; the toggle 40 tall, the switch 48).
    const mid = (b: { y: number; height: number }) => Math.round(b.y + b.height / 2);
    const theme = (await page.getByRole("button", { name: "Swap light and dark" }).boundingBox())!;
    expect(mid(a)).toBe(mid(theme));
    // Also at 700 and on a phone on its side.
    for (const size of [{ width: 700, height: 600 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(size);
      await expect(appBarOpener).toBeHidden();
      await expect
        .poll(async () => {
          const t = (await page.getByRole("button", { name: /^(Show|Hide) side panel$/ }).filter({ visible: true }).first().boundingBox())!;
          const s2 = (await page.getByRole("button", { name: "Swap light and dark" }).boundingBox())!;
          return mid(t) - mid(s2);
        })
        .toBe(0);
    }
  }
});

test("Messages drawer: subheads, not dropdowns", { tag: "@dev" }, async ({ page, isMobile }) => {
  test.skip(isMobile, "the docked drawer is from 600px");
  // Two panes: the drawer floats at 1280 (auto-float); it docks with room to spare.
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto("/messages/");
  const drawer = page.locator("#layout-drawer");
  for (const name of ["Shortcuts", "Direct messages", "Spaces"])
    await expect(drawer.getByRole("group", { name })).toBeVisible();
  await expect(drawer.locator("button[aria-expanded]")).toHaveCount(0);
  await expect(
    drawer.getByRole("group", { name: "Shortcuts" }).getByRole("link", { name: "Mentions" }),
  ).toBeVisible();
});

// 2026-12-01 (owner: the hover card "doesnt open the links"; RULE 3 panel): the card's click
// close unmounted its rows before the router's queued Link handler ran, and Qwik skips a handler
// whose element is gone, so a click on a card link did nothing. The rows now stay mounted.
test("floating drawer card: a click on its link navigates", { tag: "@chromium" }, async ({ page, isMobile }) => {
  test.skip(isMobile, "the floating card is from 600px, with a pointer");
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto("/messages/sean-perez/");
  const rail = page.locator("#layout-rail");
  // Undock: the card then floats on hover.
  await rail.locator("button[aria-expanded='true']").first().click();
  await rail.getByRole("link", { name: "Messages" }).hover();
  const drawer = page.locator("#layout-drawer");
  const home = drawer.getByRole("group", { name: "Shortcuts" }).getByRole("link", { name: "Home" });
  await expect(home).toBeVisible();
  await home.hover();
  await home.click();
  await expect(page).toHaveURL(/\/messages\/$/);
});

// 2026-12-02 (owner: "hover and the rail open close is messed up"): on every hop between
// sections the drawer's create FAB re-read `shownSection.value.create.*` for the NEW section
// before its guard unmounted it, and threw ("reading 'create'" / "'label'"), leaving the drawer
// half-updated. Hops in both directions, through pages without a section, must throw nothing,
// and hover must show each section's own card.
test("rail hops between sections throw nothing; hover shows each section's card", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the rail is from 600px");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && /Cannot read properties|is not a function/.test(m.text()))
      errors.push(m.text().slice(0, 200));
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/contacts/");
  const rail = page.locator("#layout-rail");
  for (const name of ["Messages", "Contacts", "Home", "Messages", "Maps", "Contacts", "Messages"]) {
    await rail.getByRole("link", { name, exact: true }).click();
    await expect(rail.getByRole("link", { name, exact: true })).toHaveAttribute(
      "aria-current",
      /page|section|true/,
    );
  }
  // On Messages the drawer floats here (auto-float): hover shows each section's own card.
  const drawer = page.locator("#layout-drawer");
  await rail.getByRole("link", { name: "Contacts", exact: true }).hover();
  await expect(drawer.getByRole("link", { name: "Create contact" })).toBeVisible();
  await rail.getByRole("link", { name: "Messages", exact: true }).hover();
  // "New chat" is WIP (`demo/wip.ts`): off in builds, so only `pnpm dev` shows it (E2E_BUILD=1 runs the build).
  if (!process.env.E2E_BUILD)
    await expect(drawer.getByRole("button", { name: "New chat" }).or(drawer.getByRole("link", { name: "New chat" }))).toBeVisible();
  else await expect(drawer.getByRole("link", { name: "Home", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("phone browser tab: buttons stay 56px clear of the bottom edge, text may sit lower", async ({
  page,
  isMobile,
}) => {
  // Owner 2026-11-29: the browser's own bottom bar takes taps near the edge (WebKit bug 194235);
  // `--safe-tap-bottom` (global.css) keeps tappable controls out of it.
  test.skip(!isMobile, "a touch phone in a browser tab");
  expect(
    await page.evaluate(() => matchMedia("(pointer: coarse) and (display-mode: browser)").matches),
  ).toBe(true);
  const gap = async (el: import("@playwright/test").Locator) => {
    const b = (await el.boundingBox())!;
    return page.viewportSize()!.height - (b.y + b.height);
  };
  await page.goto("/messages/sean-perez/");
  expect(await gap(page.locator("main").getByRole("button", { name: /^Send/ }))).toBeGreaterThanOrEqual(56);
  // Contacts: the create action sits at the top, in the pane header (owner 2026-12-12).
  await page.goto("/contacts/");
  await expect(page.locator("main header").getByRole("link", { name: "Create contact" })).toBeVisible();
  // Maps: the credits sit low, their info button above them.
  await page.goto("/maps/");
  const info = page.locator(".maplibregl-ctrl-attrib-button");
  await expect(info).toBeVisible();
  expect(await gap(info)).toBeGreaterThanOrEqual(56);
  const credits = page.locator(".maplibregl-ctrl-attrib");
  expect(await gap(credits)).toBeLessThan(await gap(info));
});

// Owner 2026-12-12 (e-store Calendar's create button): the app's create action is EXTENDED in the
// drawer's header while docked, and COLLAPSED in the list pane header's first column while the
// drawer is not docked. Never both, never on the rail.
test("create action: extended in the docked drawer, collapsed in the pane header otherwise", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the docked drawer is from 600px");
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto("/contacts/");
  const drawerCreate = page.locator("#layout-drawer").getByRole("link", { name: "Create contact" });
  const paneCreate = page.locator("main").getByRole("link", { name: "Create contact" });
  await expect(drawerCreate).toBeVisible();
  await expect(paneCreate).toBeHidden();
  await expect(page.locator("#layout-rail").getByRole("link", { name: "Create contact" })).toHaveCount(0);
  // Every destination keeps its place: the rail holds no create action on any app.
  const top = async () => (await page.locator("#layout-rail").getByRole("link", { name: "Home" }).boundingBox())!.y;
  const contactsTop = await top();
  await page.goto("/maps/");
  expect(await top()).toBe(contactsTop);
  await page.goto("/contacts/");
  // Undocked: the collapsed FAB in the list pane header's first column, centred in the header row.
  await page.locator("#layout-rail").getByRole("button", { name: "Undock drawer" }).click();
  await expect(page.locator(".layout-scaffold")).not.toHaveAttribute("data-nav", /.*/);
  await expect(paneCreate).toBeVisible();
  const header = (await page.locator("[data-qds-list-pane] header").first().boundingBox())!;
  const fab = (await paneCreate.boundingBox())!;
  expect(Math.abs(fab.y - header.y - (header.height - fab.height) / 2)).toBeLessThanOrEqual(1);
  // One lead line (owner 2026-12-13: "the margin is worked out by the main grid"): the pane's
  // margin (24 from 600px). The rows' avatars start on it, and so does the create button, where
  // the drawer's stands (owner 2026-12-23: "it needs to match the drawer"; below 600px it keeps
  // its 4px); the list spans the pane; the header's last action ends on the far one.
  // Measured together, polled: the pane's track slides for 300ms after undocking.
  const lines = () =>
    page.evaluate(() => {
      const box = (el: Element | null | undefined) => el!.getBoundingClientRect();
      const pane = box(document.querySelector("[data-qds-list-pane]"));
      const header = document.querySelector("[data-qds-list-pane] header")!;
      const actions = header.querySelectorAll("button, a");
      const last = box(actions[actions.length - 1]);
      const list = box(document.querySelector("[data-qds-list-pane] [data-qds-list]"));
      const r = (n: number) => Math.round(n);
      return {
        fab: r(box(header.querySelector("[data-qds-fab]")).x - pane.x),
        avatar: r(box(document.querySelector("[data-qds-list-pane] [data-qds-list] .item-start")).x - pane.x),
        listStart: r(list.x - pane.x),
        listEnd: r(pane.right - list.right),
        lastEnd: r(pane.right - last.right),
      };
    });
  await expect.poll(lines).toEqual({ fab: 24, avatar: 24, listStart: 0, listEnd: 0, lastEnd: 24 });
  await page.locator("#layout-rail a[href='/contacts/']").first().hover();
  await expect(drawerCreate).toBeVisible();
  await expect
    .poll(async () => Math.round((await drawerCreate.boundingBox())!.x - (await paneCreate.boundingBox())!.x))
    // Both on the margin (24): the card's and the pane's create in one place.
    .toBe(0);
  const pane = (await page.locator("[data-qds-list-pane]").first().boundingBox())!;
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height - 10);
  await paneCreate.click();
  await expect(page).toHaveURL(/\/contacts\/new\/$/);
});

// Owner 2026-12-01: a list-detail's detail pane keeps its bottom inset under tall content (the
// bleed `<main>`'s body row leaked into it). Owner 2026-12-08: as e-store's, the header never
// changes on scroll (no colour change, no shadow).
test("detail pane: bottom inset under tall content; scrolled header unchanged", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "two panes from 600px");
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/contacts/sean-perez/");
  const article = page.locator("main article").first();
  await expect(article).toBeVisible();
  const m = await article.evaluate(async (a) => {
    let sc = a.parentElement!;
    while (getComputedStyle(sc).overflowY !== "auto") sc = sc.parentElement!;
    // The header is the row above the scroller, in the pane.
    const pane = sc.parentElement!;
    const header = pane.querySelector(":scope > header")!;
    const frames = () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const atTop = getComputedStyle(header);
    const rest = { bg: atTop.backgroundColor, shadow: atTop.boxShadow };
    sc.scrollTop = sc.scrollHeight;
    await frames();
    const scrolled = getComputedStyle(header);
    return {
      gap: sc.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom,
      rest,
      bg: scrolled.backgroundColor,
      shadow: scrolled.boxShadow,
      pane: getComputedStyle(pane).backgroundColor,
    };
  });
  expect(m.gap).toBeGreaterThanOrEqual(16);
  expect(m.bg).toBe(m.rest.bg);
  expect(m.bg).toBe(m.pane);
  expect(m.shadow).toBe(m.rest.shadow);
});

// Owner 2026-12-01: below 840px the drawer floats by itself (the dock choice is kept and returns
// from 840px), and a narrow transcript never scrolls sideways (the message menu's touch target
// ran past the row's end).
test("below 840px the drawer floats by itself; the transcript never scrolls sideways", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the rail and drawer are from 600px");
  await page.setViewportSize({ width: 760, height: 700 });
  await page.goto("/messages/sean-perez/");
  const scaffold = page.locator(".layout-scaffold");
  // Resumed first: below 840px a server-rendered open panel starts collapsed (`Layout.Root`).
  await expect(scaffold).toHaveAttribute("data-resumed", "");
  await expect(scaffold).toHaveAttribute("data-nav-effective", "floating");
  // The drawer's own decision, with the side panel closed (since 2026-12-12 an open side panel
  // keeps its 320px beside the pane at every width from 600px).
  if ((await scaffold.getAttribute("data-support")) === "expanded") {
    await page
      .locator("#layout-support")
      .getByRole("button", { name: "Close side panel" })
      .click();
    await expect(scaffold).toHaveAttribute("data-support", "collapsed");
  }
  await expect(scaffold).toHaveAttribute("data-nav-effective", "floating");
  const t = page.locator("[data-chat-transcript]");
  await expect
    .poll(async () => (await t.boundingBox())!.width)
    .toBeGreaterThan(500);
  await expect(t).toBeVisible();
  expect(await t.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/contacts/");
  await expect(scaffold).not.toHaveAttribute("data-nav-effective", /.+/);
  await expect(page.locator("#layout-drawer").getByRole("link", { name: "Create contact" })).toBeVisible();
});

test("phone landscape: the create action is in the pane header and the floating card", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "a touch phone in a browser tab");
  // Under 840px the drawer floats: collapsed in the pane header, extended in the card.
  await page.setViewportSize({ width: 800, height: 390 });
  await page.goto("/contacts/");
  await expect(page.locator("main header").getByRole("link", { name: "Create contact" })).toBeInViewport({ ratio: 1 });
  await page.locator("#layout-rail").getByRole("button", { name: "Open menu" }).click();
  const create = page.locator("#layout-drawer").getByRole("link", { name: "Create contact" });
  await expect(create).toBeInViewport({ ratio: 1 });
});

// Owner 2026-12-01: full screen keeps the side pane. The scaffold goes full screen without the
// app bar, rail and drawer; a companion opens in it. With the drawer hidden, the create action is
// the pane header's collapsed FAB (2026-12-12).
// Chromium only (`@chromium`): headless WebKit has no element full screen. No skip in Chromium,
// so a missing button fails.
test("full screen keeps the supporting pane and the create action @chromium", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "element full screen: Chromium only");
  await page.setViewportSize({ width: 1400, height: 800 });
  const inFullScreen = () => page.evaluate(() => document.fullscreenElement?.id ?? null);
  const paneCreate = page.locator("main").getByRole("link", { name: "Create contact" });

  await page.goto("/messages/sean-perez/");
  await page.locator("main header").getByRole("button", { name: "Full screen" }).click();
  await expect.poll(inFullScreen).toBe("layout-scaffold");
  await expect(page.locator(".scaffold-appbar")).toBeHidden();
  await expect(page.locator(".scaffold-rail")).toBeHidden();
  const details = page.locator(".scaffold-trail").getByRole("button", { name: "Conversation details" });
  if ((await details.getAttribute("aria-pressed")) !== "true") await details.click();
  await expect(page.locator("#layout-support")).toContainText("Members");
  expect(await inFullScreen()).toBe("layout-scaffold");
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.locator(".scaffold-rail")).toBeVisible();

  // Contacts, drawer docked: the create action is the drawer's until full screen hides it.
  await page.goto("/contacts/");
  await expect(page.locator(".layout-scaffold")).toHaveAttribute("data-nav", "");
  await expect(paneCreate).toBeHidden();
  await page.locator("main header").getByRole("button", { name: "Full screen" }).click();
  await expect.poll(inFullScreen).toBe("layout-scaffold");
  await expect(page.locator(".scaffold-nav")).toBeHidden();
  await expect(paneCreate).toBeVisible();
  await page.evaluate(() => document.exitFullscreen());
});

// 2026-12-09 (e-store's supporting pane: `panel` + `content`): the side panel does not scroll; its
// header is the title row and its content the ONLY scroller below it, so the scrollbar starts under
// the header and the header never moves. Wide only (Contact me is open beside the page from 600px).
test("side panel: header is its own row, only the content scrolls", async ({ page, isMobile }) => {
  test.skip(isMobile, "below 600px the side panel is closed");
  await page.goto("/");
  const content = page.locator("[data-qds-support-content]");
  await expect(content).toBeVisible();
  const m = await content.evaluate(async (c) => {
    const panel = c.parentElement!;
    const header = panel.querySelector(":scope > header")!;
    const tall = document.createElement("div");
    tall.style.height = "3000px";
    c.appendChild(tall);
    const before = header.getBoundingClientRect().top;
    c.scrollTop = 500;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const out = {
      contentScroll: c.scrollTop,
      panelScroll: panel.scrollTop,
      panelOverflow: getComputedStyle(panel).overflowY,
      headerMoved: header.getBoundingClientRect().top - before,
      contentTop: c.getBoundingClientRect().top,
      headerBottom: header.getBoundingClientRect().bottom,
      contentBottom: c.getBoundingClientRect().bottom,
      panelBottom: panel.getBoundingClientRect().bottom,
    };
    tall.remove();
    return out;
  });
  expect(m.contentScroll).toBe(500);
  expect(m.panelScroll).toBe(0);
  expect(m.panelOverflow).toBe("hidden");
  expect(m.headerMoved).toBe(0);
  // The scroller starts below the header and runs to the panel's bottom edge.
  expect(m.contentTop).toBeGreaterThanOrEqual(m.headerBottom);
  expect(Math.round(m.contentBottom)).toBe(Math.round(m.panelBottom));
});

// 2026-12-09 (owner: the app bar's trailing icons "correctly spaced"): every trailing icon button
// has its own 48dp cell (M3 target) with 0dp between cells (M3 app bar icon spacing), so the 40dp
// buttons sit exactly 48px apart, centre to centre, on one line; the last one keeps its place
// (8px from the edge on a phone, centred on the companion rail's column from 600px).
// Owner 2026-12-15: "the search was supposed to be moved into the same pane as the avatar": the
// search is a trailing action beside the account, 40dp buttons 48dp apart, on one line, at every
// width; the account ends on the bar's end inset (16px on a phone, the companion rail's 8px from
// 600px, centred on the rail). Opening the search from 600px fills the bar's middle and leaves
// the account in place.
for (const width of [390, 700, 1280]) {
  test(`app bar: search beside the account at ${width}px`, async ({ page, isMobile }) => {
    test.skip(isMobile && width !== 390, "phone runs the phone width");
    test.skip(!isMobile && width === 390, "desktop runs 600px and up");
    if (!isMobile) await page.setViewportSize({ width, height: 800 });
    await page.goto("/messages/");
    const bar = page.locator(".scaffold-appbar");
    const search = (await bar.getByRole("button", { name: "Search the site" }).boundingBox())!;
    const account = bar.getByRole("button", { name: /^Account/ });
    const acc = (await account.boundingBox())!;
    const cx = (b: { x: number; width: number }) => b.x + b.width / 2;
    const cy = (b: { y: number; height: number }) => b.y + b.height / 2;
    expect(Math.round(cx(acc) - cx(search))).toBe(48);
    expect(Math.round(cy(acc))).toBe(Math.round(cy(search)));
    // On the bar's one line, with the title (2026-12-15: the empty middle cell once pushed the
    // trailing area to a second row, seen only in the owner's Chrome).
    const head = (await bar.locator("h1").boundingBox())!;
    expect(Math.round(cy(acc))).toBe(Math.round(cy(head)));
    expect(Math.round((await bar.boundingBox())!.height)).toBe(64);
    const vw = page.viewportSize()!.width;
    expect(Math.round(vw - (acc.x + acc.width))).toBe(isMobile ? 16 : 8);
    if (!isMobile) {
      const trail = (await page.locator("[data-layout-trail]").boundingBox())!;
      expect(Math.round(cx(acc))).toBe(Math.round(cx(trail)));
      await bar.getByRole("button", { name: "Search the site" }).click();
      const input = page.locator(".scaffold-appbar input[name='q']").first();
      await expect(input).toBeVisible();
      const box = (await input.boundingBox())!;
      const title = (await bar.locator("h1").boundingBox())!;
      expect(box.x).toBeGreaterThan(title.x + title.width);
      expect(box.x + box.width).toBeLessThan(acc.x);
      expect(Math.round((await account.boundingBox())!.x)).toBe(Math.round(acc.x));
    }
  });
}

// RULE 3 pre-push panel (2026-12-13, all three): the lead line was tested only on Contacts at
// 1920px. On a phone it is the 16px margin (create, avatars); on /search/ a title with no leading
// button, the filter chips, the section headings and the rows' icons share it, and the list
// reaches the pane's edges (a subgrid wrapper's own gap must not shift them).
test("one lead line: a phone's 16px margin, and /search/'s title, headings and rows", async ({ page, isMobile }) => {
  test.skip(isMobile, "sizes set here");
  await page.setViewportSize({ width: 390, height: 844 });
  // Settled before the next page (why: `header-audit.spec.ts`, the 8px test).
  await page.goto("/contacts/", { waitUntil: "networkidle" });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const pane = document.querySelector("[data-qds-list-pane]")!.getBoundingClientRect();
        const x = (sel: string) => Math.round(document.querySelector(sel)!.getBoundingClientRect().x - pane.x);
        return { fab: x("[data-qds-list-pane] header [data-qds-fab]"), avatar: x("[data-qds-list-pane] [data-qds-list] .item-start") };
      }),
    )
    // The create button on the phone's 16px margin, as the rows' avatars and the app bar's menu
    // button (owner 2026-12-23).
    .toEqual({ fab: 16, avatar: 16 });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/search/?q=a");
  await expect(page.locator("main [data-qds-list]").first()).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const main = document.querySelector("main")!;
        const pane = (main.querySelector(".layout-pane-rulers") ?? main).getBoundingClientRect();
        const x = (el: Element | null) => Math.round(el!.getBoundingClientRect().x - pane.x);
        return {
          title: x(main.querySelector("header h1, header h2")),
          heading: x(main.querySelector("h3")),
          icon: x(main.querySelector("[data-qds-list] .item-start")),
          list: x(main.querySelector("[data-qds-list]")),
        };
      }),
    )
    .toEqual({ title: 24, heading: 24, icon: 24, list: 0 });
});

// Owner 2026-12-15: "Pane GRID / GRID ROW PANE HEADER GRID 3 COL / GRID ROW PANE CONTENT". The header
// has no padding or margin of its own; Back or Create is in column 1, the title in column 2, the
// menus in column 3; the content is the row under it.
for (const path of ["/messages/", "/messages/sean-perez/", "/contacts/sean-perez/", "/contacts/", "/search/"]) {
  test(`pane grid: header row of three columns, content row under it: ${path}`, async ({ page }) => {
    await page.goto(path);
    const headers = await page.evaluate(() =>
      [...document.querySelectorAll(".layout-pane-rulers > header")]
        .filter((h) => h.getBoundingClientRect().width > 0)
        .map((h) => {
          const pane = h.parentElement!;
          const r = h.getBoundingClientRect();
          const style = getComputedStyle(h);
          const cols = style.gridTemplateColumns
            .replace(/\[[^\]]*\]/g, " ")
            .trim()
            .split(/\s+/)
            .map(parseFloat);
          const shown = (sel: string) =>
            [...h.querySelectorAll(sel)]
              .map((e) => e.getBoundingClientRect())
              .filter((b) => b.width > 1);
          const backs = shown("[data-pane-header-back]");
          const fabs = shown(":scope > [data-qds-fab]");
          const margin = parseFloat(getComputedStyle(h).getPropertyValue("--layout-margin"));
          const avatars = shown("[data-qds-avatar]");
          const body = [...pane.children].filter((c) => c !== h && c.getBoundingClientRect().height > 0);
          return {
            columns: cols.length,
            // Edge to edge (owner 2026-12-15: "why cant the header span the whole pane").
            spansPane: Math.abs(pane.scrollWidth - r.width) < 1,
            padding: `${style.paddingInlineStart} ${style.paddingInlineEnd}`,
            // Rounded: WebKit can lay a header out at 64.0000076px.
            height: Math.round(r.height),
            // Back and Create: on the pane's margin at every width, inside column 1 (owner
            // 2026-12-23: "it needs to match the drawer"; "line up" on small screens).
            lead: [...backs, ...fabs].every(
              (b) => Math.abs(b.left - r.left - margin) <= 1 && b.right <= r.left + cols[0] + 1,
            ),
            // An avatar: in column 2, with the title (owner 2026-12-15).
            avatar: avatars.every((b) => b.left >= r.left + cols[0] - 1 && b.right <= r.right - cols[2] + 1),
            // Menus: inside column 3.
            menus: shown(":scope > :last-child > *").every(
              (b) => b.left >= r.right - cols[2] - 1 && b.right <= r.right + 1,
            ),
            contentUnder: body.every((c) => c.getBoundingClientRect().top >= r.bottom - 1),
          };
        }),
    );
    expect(headers.length).toBeGreaterThan(0);
    for (const h of headers) {
      expect(h).toEqual({
        columns: 3,
        spansPane: true,
        padding: "0px 0px",
        height: 64,
        lead: true,
        avatar: true,
        menus: true,
        contentUnder: true,
      });
    }
    for (const pane of ["list", "detail"]) {
      const el = page.locator(`[data-qds-${pane}-pane]`);
      if (await el.count()) {
        expect(await el.evaluate((e) => e.tagName)).toBe("SECTION");
      }
    }
  });
}
