/**
 * M3 app bar rules and drawer subheads (2026-11-29), the gaps the RULE 3 review panel agreed on.
 *
 * - The Messages conversation header shows at most two icon buttons and never one the companion
 *   rail already shows: below 600px Contact me + Conversation details, from 600px Full screen
 *   (the rail holds the other two).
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
    await expect(
      header.getByRole("button", { name: "Contact me" }),
    ).toBeVisible();
    const details = header.getByRole("button", {
      name: "Conversation details",
    });
    await expect(details).toBeVisible();
    await expect(header.getByRole("button", { name: "Full screen" })).toBeHidden();
    // The details open as the modal side sheet.
    await details.click();
    await expect
      .poll(() =>
        page.locator("#layout-support").evaluate((el) => el.matches(":popover-open")),
      )
      .toBe(true);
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
  const appBarOpener = page
    .locator("header")
    .first()
    .getByRole("button", { name: "Show side panel" });
  // Every control that opens the panel here, wherever it sits: none covers Send.
  const openers = isMobile
    ? page.locator("main").getByRole("button", { name: /^(Contact me|Conversation details)$/ })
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
    // Owner 2026-11-29: "hide it where the header already opens the panel". Messages' header has
    // Contact me and the details (`data-layout-opens-support`): no app bar opener here.
    await expect(appBarOpener).toBeHidden();
    await expect(opener).toHaveAttribute("aria-controls", "layout-support");
    // A page without its own opener: the app bar action is the only one.
    await page.goto("/contacts/");
    await expect(appBarOpener).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^(Show|Hide) side panel$/ }).filter({ visible: true }),
    ).toHaveCount(1);
    await expect(appBarOpener).toHaveAttribute("aria-expanded", "false");
    await appBarOpener.click();
    const sheet = page.locator("#layout-support");
    await expect.poll(() => sheet.evaluate((el) => el.matches(":popover-open"))).toBe(true);
    await expect(appBarOpener).toHaveAttribute("aria-expanded", "true");
    // Closing gives focus back to it.
    await page.keyboard.press("Escape");
    await expect.poll(() => sheet.evaluate((el) => el.matches(":popover-open"))).toBe(false);
    await expect(appBarOpener).toBeFocused();
    await expect(appBarOpener).toHaveAttribute("aria-expanded", "false");
  } else {
    // From 600px the companion rail holds the toggle: the app bar action is hidden.
    await expect(appBarOpener).toBeHidden();
    const theme = (await page.getByRole("button", { name: "Swap light and dark" }).boundingBox())!;
    expect(Math.round(a.y + a.height / 2)).toBe(Math.round(theme.y + theme.height / 2));
    // Also at 700 and on a phone on its side.
    for (const size of [{ width: 700, height: 600 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(size);
      await expect(appBarOpener).toBeHidden();
      await expect
        .poll(async () => {
          const t = (await page.getByRole("button", { name: /^(Show|Hide) side panel$/ }).filter({ visible: true }).first().boundingBox())!;
          const s2 = (await page.getByRole("button", { name: "Swap light and dark" }).boundingBox())!;
          return Math.round(t.y + t.height / 2) - Math.round(s2.y + s2.height / 2);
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
  await page.goto("/contacts/");
  expect(
    await gap(page.locator("main").getByRole("link", { name: /new contact|create contact/i }).or(page.locator("main").getByRole("button", { name: /new contact|create contact/i })).first()),
  ).toBeGreaterThanOrEqual(56);
  // Maps: the credits sit low, their info button above them.
  await page.goto("/maps/");
  const info = page.locator(".maplibregl-ctrl-attrib-button");
  await expect(info).toBeVisible();
  expect(await gap(info)).toBeGreaterThanOrEqual(56);
  const credits = page.locator(".maplibregl-ctrl-attrib");
  expect(await gap(credits)).toBeLessThan(await gap(info));
});

// Owner 2026-12-01 (after a RULE 3 panel): no FAB on the rail; from 600px the app's create action
// tops its drawer while docked, and the list pane's FAB takes over when the drawer is not docked.
// Never both on screen.
test("create action: in the docked drawer, the pane's FAB when undocked, never on the rail", async ({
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
  await page.locator("#layout-rail button[aria-expanded='true']").click();
  await expect(paneCreate).toBeVisible();
  await expect(drawerCreate).toBeHidden();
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
    const header = sc.querySelector(".pane-header-bleed")!;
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
      pane: getComputedStyle(sc).backgroundColor,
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
  await expect(scaffold).toHaveAttribute("data-nav-effective", "floating");
  const t = page.locator("[data-chat-transcript]");
  await expect(t).toBeVisible();
  expect(await t.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/contacts/");
  await expect(scaffold).not.toHaveAttribute("data-nav-effective", /.+/);
  await expect(page.locator("#layout-drawer").getByRole("link", { name: "Create contact" })).toBeVisible();
});

test("phone landscape: the list pane's FAB stays 56px clear of the bottom edge", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "a touch phone in a browser tab");
  // Under 840px, so the drawer floats and the pane's FAB is the create action.
  await page.setViewportSize({ width: 800, height: 390 });
  await page.goto("/contacts/");
  const fab = page.locator("[data-qds-list-detail-fab]");
  await expect(fab).toBeVisible();
  const b = (await fab.boundingBox())!;
  expect(page.viewportSize()!.height - (b.y + b.height)).toBeGreaterThanOrEqual(56);
  // Scrolled to the end, no control in the list is under the FAB (the list pads its end).
  const covered = await page.locator("[data-qds-list-pane]").evaluate((pane, f) => {
    if (pane.scrollHeight <= pane.clientHeight) return -1; // the padding must make it scroll
    pane.scrollTop = 1e6;
    return [...pane.querySelectorAll("button, a")].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.right > f.x && r.left < f.x + f.width && r.bottom > f.y && r.top < f.y + f.height;
    }).length;
  }, b);
  expect(covered).toBe(0);
});

// Owner 2026-12-01: full screen keeps the side pane. The scaffold goes full screen without the
// app bar, rail and drawer; a companion opens in it; with the drawer docked, the list pane's FAB
// takes over the create action on the LIST only (review panel 2026-12-02: never over a record).
// Chromium only (`@chromium`): headless WebKit has no element full screen. No skip in Chromium,
// so a missing button fails.
test("full screen keeps the supporting pane and the create action @chromium", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "element full screen: Chromium only");
  await page.setViewportSize({ width: 1400, height: 800 });
  const inFullScreen = () => page.evaluate(() => document.fullscreenElement?.id ?? null);
  const fab = page.locator("[data-qds-list-detail-fab]");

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
  await expect(fab).toBeHidden();
  await page.locator("main header").getByRole("button", { name: "Full screen" }).click();
  await expect.poll(inFullScreen).toBe("layout-scaffold");
  await expect(page.locator(".scaffold-nav")).toBeHidden();
  await expect(fab).toBeVisible();
  // A person page in full screen (one pane, detail view): no FAB over the record.
  await page.locator("[data-qds-list-pane]").getByRole("link", { name: /Sean Perez/ }).first().click();
  await expect(page).toHaveURL(/\/contacts\/sean-perez\//);
  expect(await inFullScreen()).toBe("layout-scaffold");
  await expect(fab).toBeHidden();
  await page.evaluate(() => document.exitFullscreen());
});

// 2026-12-09 (e-store's supporting pane: `panel` + `content`): the side panel does not scroll; its
// header is the title row and its content the ONLY scroller below it, so the scrollbar starts under
// the header and the header never moves. Wide only (Contact me is open beside the page from 840px).
test("side panel: header is its own row, only the content scrolls", async ({ page, isMobile }) => {
  test.skip(isMobile, "below 840px the side panel is a closed sheet");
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
