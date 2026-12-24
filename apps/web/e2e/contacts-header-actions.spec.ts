import { expect, test, type Page } from "@playwright/test";

/**
 * The buttons in the Contacts list's header (data since 2026-12-15, `routes/contacts/layout.tsx`
 * `actions`): each does its job. Found untested by the 2026-12-16 review. All local, a fresh
 * browser context per test.
 */

async function open(page: Page, path: string) {
  // Idle before the page is left again: the WebKit freeze (PLAN.md 2026-12-15).
  await page.goto(path, { waitUntil: "networkidle" });
}

async function createContact(page: Page, name: string) {
  await open(page, "/contacts/new/");
  const editor = page.locator("dialog[open]");
  await editor.getByRole("textbox", { name: /^name/i }).fill(name);
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

const action = (page: Page, id: string) =>
  page.locator(`[data-qds-list-pane] header [data-action-id='${id}']`);
const rows = (page: Page, name: string) =>
  page.locator("[data-qds-list-pane] li[data-contact-id]", { hasText: name });

test("Select: pick a contact, export it, delete it; Done leaves the mode", async ({ page }) => {
  const name = `Header Select ${Date.now()}`;
  await createContact(page, name);
  await open(page, "/contacts/");
  await action(page, "select").click();
  // Nothing picked: only Done works.
  for (const id of ["labels", "export", "delete"]) await expect(action(page, id)).toBeDisabled();
  await action(page, "done").click();
  await expect(action(page, "select")).toBeVisible();

  await action(page, "select").click();
  // `force`: the checkbox's round touch target is drawn over the input (a real click lands).
  await page.getByRole("checkbox", { name: `Select ${name}` }).check({ force: true });
  await action(page, "labels").click();
  const labels = page.locator("dialog[open]");
  await expect(labels).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(labels).toBeHidden();

  const download = page.waitForEvent("download");
  await action(page, "export").click();
  expect((await download).suggestedFilename()).toMatch(/\.vcf$/);

  await action(page, "delete").click();
  await expect(page.getByText("1 contact moved to Trash", { exact: true })).toBeVisible();
  await expect(rows(page, name)).toHaveCount(0);
  await expect(action(page, "select")).toBeVisible();

  // Empty Trash now, behind its confirm.
  await open(page, "/contacts/trash/");
  await expect(rows(page, name)).toHaveCount(1);
  await action(page, "empty").click();
  await page.locator("dialog[open]").getByRole("button", { name: "Empty Trash" }).click();
  await expect(rows(page, name)).toHaveCount(0);
  await expect(action(page, "empty")).toBeDisabled();
});

test("Merge all joins two contacts with one name", async ({ page }) => {
  const name = `Header Merge ${Date.now()}`;
  await createContact(page, name);
  await createContact(page, name);
  await open(page, "/contacts/");
  await expect(rows(page, name)).toHaveCount(2);
  await open(page, "/contacts/merge/");
  await action(page, "merge").click();
  await expect(action(page, "merge")).toBeDisabled();
  await open(page, "/contacts/");
  await expect(rows(page, name)).toHaveCount(1);
});

test("a label's More actions: rename it, then delete it", async ({ page }) => {
  const label = `Label ${Date.now()}`;
  await open(page, "/contacts/label/new/");
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("textbox", { name: "Label name" }).fill(label);
  await dialog.getByRole("button", { name: "Save" }).click();
  const title = page.locator("#contacts-title");
  // The title carries the count: "Name (0)".
  await expect(title).toHaveText(`${label} (0)`);

  await action(page, "more").click();
  await page.getByRole("menuitem", { name: "Rename label" }).click();
  await dialog.getByRole("textbox", { name: "Label name" }).fill(`${label} B`);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(title).toHaveText(`${label} B (0)`);

  await action(page, "more").click();
  await page.getByRole("menuitem", { name: "Delete label" }).click();
  await dialog.getByRole("button", { name: "Delete label" }).click();
  await expect(title).not.toHaveText(`${label} B (0)`);
});

test("Clear search goes back to the whole list", async ({ page }) => {
  await open(page, "/contacts/?q=sean");
  await expect(page.locator("#contacts-title")).toHaveText(/search results/i);
  await action(page, "clear").click();
  await expect(page).toHaveURL(/\/contacts\/$/);
  await expect(action(page, "clear")).toHaveCount(0);
});

test("the bar's search: choosing a contact focuses its heading; Escape gives the focus back", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the search is in the bar from 600px");
  await open(page, "/contacts/");
  const field = page.locator(".scaffold-appbar input[role='combobox']");
  await page.keyboard.press("Control+k");
  await expect(field).toBeFocused();
  await page.keyboard.press("Escape"); // its list, when open
  if (await field.isVisible()) await page.keyboard.press("Escape");
  await expect(page.locator("[data-action-id='search']")).toBeFocused();

  await page.keyboard.press("Control+k");
  await expect(field).toBeFocused();
  await field.pressSequentially("sean");
  await page.getByRole("option", { name: /Sean Perez/ }).first().click();
  await expect(page).toHaveURL(/\/contacts\/sean-perez\//);
  await expect(field).toBeHidden();
  await page.waitForTimeout(1200); // both focus moves have had their tries
  await expect(page.locator("#contact-name")).toBeFocused();
});
