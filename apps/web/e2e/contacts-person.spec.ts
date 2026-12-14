import { expect, test, type Page } from "@playwright/test";

/**
 * The person page in Google Contacts' structure (2026-11-24): actions in the pane header, the
 * labels row with its "+ Label" menu, the in-page edit view (`?edit`), and the app bar search
 * scoped to Contacts. Everything is local (memory `local-first-no-sync-on-site`): each test runs
 * in a fresh browser context, so its contacts vanish with it.
 */

/** Creates a contact through Create contact and waits for its page. */
async function createContact(page: Page, name: string) {
  await page.goto("/contacts/new/");
  const editor = page.locator("dialog[open]");
  await editor.getByRole("textbox", { name: /^name/i }).fill(name);
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

test("person page: star, edit in place, delete", async ({ page }) => {
  const name = `Ada Person ${Date.now()}`;
  await createContact(page, name);

  // Star ("Add to favorites"), kept after a reload.
  const star = page.getByRole("button", { name: "Add to favorites" });
  await star.click();
  // The snackbar comes after the write to the browser's store: then a reload keeps it.
  // The snackbar's live region (`role="status"`; its visible copy repeats the words).
  await expect(
    page.getByRole("status").filter({ hasText: "Added to favorites" }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Remove from favorites" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Remove from favorites" }),
  ).toBeVisible();

  // Edit is a link to the same page in edit form; Save waits for a change.
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page).toHaveURL(/\?edit$/);
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeDisabled();
  // "Add email" adds a row and focuses its field (e-store `1ccfeac1e`, ported 2026-11-25).
  const emails = page.locator('input[name="contact-email"]');
  const before = await emails.count();
  await page.getByRole("button", { name: "Add email" }).click();
  await expect(emails).toHaveCount(before + 1);
  await expect(emails.last()).toBeFocused();
  await page.getByRole("textbox", { name: "Company" }).fill("Analytical Co");
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page).not.toHaveURL(/\?edit/);
  await expect(
    page.getByRole("article").getByText("Analytical Co"),
  ).toBeVisible();

  // Delete moves it to the Trash, with Undo.
  // Delete is a row of More (Google Contacts' toolbar, 2026-11-29).
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await expect(page.getByText(`${name} moved to Trash`, { exact: true })).toBeVisible();
});

test("labels: the + Label menu applies a label at once", async ({ page }) => {
  const name = `Bea Label ${Date.now()}`;
  await createContact(page, name);
  const labels = page.getByRole("group", { name: "Contact labels" });

  await labels.getByRole("button", { name: "Label" }).click();
  // The menu is named by its trigger (APG); "Manage labels" is its group heading.
  const menu = page.getByRole("menu");
  await menu.getByRole("menuitemcheckbox", { name: "Work" }).click();
  await expect(
    menu.getByRole("menuitemcheckbox", { name: "Work" }),
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");

  // The label is a link to its list; the "+ Label" button became the pencil.
  await expect(labels.getByRole("link", { name: "Work" })).toHaveAttribute(
    "href",
    "/contacts/label/work/",
  );
  await page.reload();
  await expect(labels.getByRole("link", { name: "Work" })).toBeVisible();
  await labels.getByRole("button", { name: "Manage labels" }).click();
  await page
    .getByRole("menu")
    .getByRole("menuitemcheckbox", { name: "Work" })
    .click();
  await page.keyboard.press("Escape");
  await expect(labels.getByRole("link", { name: "Work" })).toHaveCount(0);
});

test("app bar search is scoped to Contacts and stays in the browser", async ({
  page,
}) => {
  const name = `Quinn Searchtest ${Date.now()}`;
  const leaked: string[] = [];
  page.on("request", (r) => {
    if (r.url().toLowerCase().includes("searchtest")) leaked.push(r.url());
  });
  await createContact(page, name);
  await page.goto("/contacts/");

  // Below 600px the search is an icon that opens the full-screen view; from 600px it expands.
  await page.getByRole("button", { name: "Search contacts" }).click();
  const box = page.getByRole("combobox").locator("visible=true").first();
  await box.fill("searchtest");
  // A LOCAL contact (only in this browser) is found, on the Contacts chip.
  await expect(page.getByRole("option", { name: new RegExp(name) })).toBeVisible();
  await box.press("Enter");

  // Enter: the list pane's "Search results" (Google's), the query in the URL.
  await expect(page).toHaveURL(/\/contacts\/\?q=searchtest/);
  await expect(page.getByRole("heading", { name: "Search results (1)" })).toBeVisible();
  await expect(page.getByRole("link", { name: `Open ${name}` })).toBeVisible();

  // The search itself never asked the server (`/api/search`); only this page's own URL (and the
  // router's data request for it) carries the query.
  expect(leaked.filter((u) => u.includes("/api/"))).toEqual([]);
});

// Owner 2026-12-08/09: "a random Select a contact" over a contact's page. Each Create contact
// opened and closed by client navigation left the detail pane's placeholder behind (the page's
// Slot moved out of the pane for dialog routes; Qwik rc.5 never removed the old content).
test("closing Create contact leaves no placeholder over the next contact", async ({
  page,
}) => {
  const name = `Ada Stack ${Date.now()}`;
  await createContact(page, name);
  await page.goto("/contacts/");
  // Client navigations only: a full load would start from a clean DOM.
  for (let i = 0; i < 2; i++) {
    // The create action (owner 2026-12-12): the docked drawer's, else the list pane header's.
    await page
      .locator("main header, #layout-drawer")
      .getByRole("link", { name: "Create contact" })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page.locator("dialog[open]")).toBeVisible();
    await page.goBack();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }
  await page
    .locator("[data-qds-list-pane]")
    .getByRole("link", { name, exact: false })
    .first()
    .click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  const detail = page.locator("[data-qds-detail-pane]");
  await expect(detail.getByText("Select a contact")).toHaveCount(0);
});

// 2026-12-09 panel: the dialog routes now render inside the detail pane, which is hidden on a
// list view in single-pane; the library keeps it as a 0x0 box while it holds a modal dialog. A
// dialog in a `display: none` subtree is "open" but never painted, so check what is AT its centre.
for (const path of ["/contacts/new/", "/contacts/import/", "/contacts/label/new/"]) {
  test(`dialog route ${path} is painted over the list`, async ({ page }) => {
    await page.goto(path);
    const dialog = page.locator("dialog:modal");
    await expect(dialog).toHaveCount(1);
    await expect
      .poll(() =>
        dialog.evaluate((d) => {
          const r = d.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return false;
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!hit && d.contains(hit);
        }),
      )
      .toBe(true);
    // The list behind it is the view (single-pane: the list pane shows).
    await expect(page.locator("[data-qds-list-pane]")).toBeVisible();
  });
}
