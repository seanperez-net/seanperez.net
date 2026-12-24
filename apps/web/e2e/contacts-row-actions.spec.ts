import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * The Contacts list's row actions (owner 2026-11-25, `List.Item actions`): Star, Edit and More
 * BESIDE each row's link (never inside it), in their own column that is 0 wide and transparent
 * until the row is hovered or holds focus (always shown on touch; 2026-12-09), and only the
 * focused row's controls in the tab order. All local, a fresh
 * browser context per test. "Last edited" (`editedAt`) is `contacts-history-profile.spec.ts`.
 */

/** The actions column is open: wide enough for every button, each a full 40px. */
async function expectOpen(strip: Locator) {
  await expect
    .poll(() =>
      strip.evaluate((el) => {
        const w = el.getBoundingClientRect().width;
        const buttons = [...el.querySelectorAll("button, a")].map(
          (b) => b.getBoundingClientRect().width,
        );
        return buttons.length > 0 && w >= buttons.length * 40 && buttons.every((b) => b >= 40);
      }),
    )
    .toBe(true);
}

async function createContact(page: Page, name: string, company?: string) {
  await page.goto("/contacts/new/");
  const editor = page.locator("dialog[open]");
  await editor.getByRole("textbox", { name: /^name/i }).fill(name);
  if (company) await editor.getByRole("textbox", { name: "Company" }).fill(company);
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

test("row actions: beside the link, shown on focus, star and More > Delete", async ({
  page,
  isMobile,
}) => {
  const name = `Row Actions ${Date.now()}`;
  await createContact(page, name);
  await page.goto("/contacts/");
  const row = page.locator("li[data-contact-id^='local/']", { hasText: name });
  const strip = row.locator("[data-list-item-actions]");
  // Siblings of the link, never inside it.
  await expect(row.locator("a [data-list-item-actions]")).toHaveCount(0);
  await expect(row.locator(":scope > a")).toHaveCount(1);
  if (isMobile) {
    // A phone (touch, below 600px): no row actions (2026-11-29, Google Contacts' phone list);
    // the row opens the contact, whose page has them.
    await expect(strip).toBeHidden();
    return;
  }
  const star = strip.getByRole("button", { name: `Add ${name} to favorites` });
  const edit = strip.getByRole("link", { name: `Edit ${name}` });
  await expect(edit).toHaveAttribute("href", /\/contacts\/local\/[^/]+\/\?edit$/);

  // Hidden by opacity (still in the accessibility tree) until the row holds focus.
  await expect(strip).toHaveCSS("opacity", "0");
  await row.focus();
  await expect(strip).toHaveCSS("opacity", "1");
  // ...and its column OPENS (2026-12-09 panel: opacity alone passes with a 0-wide column): the
  // three 40px buttons fit, none clipped.
  await expectOpen(strip);

  // Star from the row: the row's link is not followed.
  const url = page.url();
  await star.click();
  await expect(
    strip.getByRole("button", { name: `Remove ${name} from favorites` }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(page.url()).toBe(url);

  // More > Delete moves it to the Trash, with Undo.
  await row.focus();
  await strip.getByRole("button", { name: `More actions for ${name}` }).click();
  // The column stays open while its menu is (the menu is a popover inside it).
  await expect(page.getByRole("menuitem", { name: "Delete" })).toBeVisible();
  await expectOpen(strip);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(
    page.getByText(`${name} moved to Trash`, { exact: true }),
  ).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("row actions: only the focused row's controls are Tab stops", { tag: "@dev" }, async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "keyboard");
  await page.goto("/contacts/");
  const rows = page.locator("li[data-contact-id]");
  await expect(rows.first()).toBeVisible();
  await rows.first().focus();
  const first = rows.first().locator("[data-list-item-actions] button").first();
  const second = rows.nth(1).locator("[data-list-item-actions] button").first();
  await expect(first).not.toHaveAttribute("tabindex", "-1");
  await expect(second).toHaveAttribute("tabindex", "-1");
  await page.keyboard.press("ArrowDown");
  await expect(second).not.toHaveAttribute("tabindex", "-1");
  await expect(first).toHaveAttribute("tabindex", "-1");
});

// Owner 2026-12-09: the buttons sat in "their own pane that cuts them off and has its own
// background", and the row's text ran on under them on hover (no ellipsis). Now they have their
// own column: the link ends where they start, they paint nothing, and a long name ends in an
// ellipsis before them. Pointer devices only (on touch below 600px they are hidden).
test("row actions: own column, no box of their own, text ends before them", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "pointer only: no hover on touch, hidden below 600px");
  const name = `Row Column ${"Long ".repeat(30)}${Date.now()}`;
  // A company: the row's supporting line, long enough to need its ellipsis (the 72px check below).
  await createContact(page, name, "A company name that is long ".repeat(4).trim());
  await page.goto("/contacts/");
  const row = page.locator("li[data-contact-id^='local/']", { hasText: "Row Column" });
  // Not hovered: the actions take no width, the row's text uses the whole row (owner: the
  // ellipsis only once the buttons appear).
  await page.mouse.move(0, 0);
  const rest = await row.evaluate((li) => ({
    row: li.getBoundingClientRect().width,
    link: li.querySelector(":scope > a")!.getBoundingClientRect().width,
    actions: li.querySelector("[data-list-item-actions]")!.getBoundingClientRect().width,
  }));
  expect(rest.actions).toBe(0);
  expect(Math.round(rest.link)).toBe(Math.round(rest.row));
  await row.hover();
  const strip = row.locator("[data-list-item-actions]");
  await expect(strip).toHaveCSS("opacity", "1");
  await expectOpen(strip);
  const m = await row.evaluate((li) => {
    const link = li.querySelector(":scope > a")!.getBoundingClientRect();
    const actions = li.querySelector("[data-list-item-actions]")!;
    const a = actions.getBoundingClientRect();
    const headline = [...li.querySelectorAll(".item *")].find(
      (e) => !e.children.length && e.textContent!.includes("Row Column"),
    ) as HTMLElement;
    const h = headline.getBoundingClientRect();
    const cs = getComputedStyle(actions);
    return {
      linkRight: link.right,
      actionsLeft: a.left,
      headlineRight: h.right,
      bg: cs.backgroundColor,
      image: cs.backgroundImage,
      cut: headline.scrollWidth > headline.clientWidth,
      overflow: getComputedStyle(headline).textOverflow,
    };
  });
  // The link (and its text) ends where the actions begin: nothing runs under them.
  expect(m.linkRight).toBeLessThanOrEqual(m.actionsLeft + 0.5);
  expect(m.headlineRight).toBeLessThanOrEqual(m.actionsLeft + 0.5);
  // The long name is cut with an ellipsis, not hidden under a box.
  expect(m.cut).toBe(true);
  expect(m.overflow).toBe("ellipsis");
  // The actions paint nothing: the row's own hover fill shows through.
  expect(m.bg).toBe("rgba(0, 0, 0, 0)");
  expect(m.image).toBe("none");

  // M3 two-line rows (owner 2026-12-09: "now the List has 3 rows of text"): in a narrow list the
  // supporting line stays ONE line with an ellipsis, so every row with one is 72px.
  const heights = await page.locator("[data-qds-list-pane] ul").first().evaluate((ul) => {
    (ul as HTMLElement).style.width = "380px";
    return [...ul.querySelectorAll("li")]
      .filter((li) => li.querySelector(".item-supporting-text"))
      .map((li) => Math.round(li.getBoundingClientRect().height));
  });
  expect(heights.length).toBeGreaterThan(0);
  for (const h of heights) expect(h).toBe(72);
});
