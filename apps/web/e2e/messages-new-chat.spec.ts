import { expect, test, type Page } from "@playwright/test";

// Messages' New chat (owner 2026-12-30; Google Chat's one field, plan
// `.claude/notes/messages-new-chat-plan-2026-12-29.md`). Started chats live in THIS browser
// (`conversations.local`): each test starts on a fresh context, so it begins with none.

/** The open New chat dialog (adaptive: the full-screen bar below 600px, the footer from 600px). */
const openNewChat = async (page: Page) => {
  await page
    .getByRole("button", { name: "New chat" })
    .filter({ visible: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "New chat" });
  await expect(dialog).toBeVisible();
  const field = dialog.getByRole("combobox", { name: "Enter a name or an email address" });
  await expect(field).toBeFocused();
  return { dialog, field };
};

/** Types `text` and presses Enter once the field shows it (Enter reads the field's own text). */
const add = async (page: Page, field: ReturnType<Page["getByRole"]>, text: string) => {
  await field.fill(text);
  await expect(field).toHaveValue(text);
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("");
};

const start = async (page: Page, dialog: ReturnType<Page["getByRole"]>) => {
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
};

test("a typed email starts a chat in this browser; the same one again reopens it", async ({ page }) => {
  await page.goto("/messages/");
  let { dialog, field } = await openNewChat(page);
  await add(page, field, "kim@example.org");
  await expect(dialog.getByRole("list", { name: "People in this chat" })).toContainText("kim@example.org");
  await start(page, dialog);

  await expect(page).toHaveURL(/\/messages\/local\/l-[0-9a-f-]+\/$/);
  const url = page.url();
  await expect(page.locator("#messages-conversation-title")).toHaveText("kim@example.org");
  // Focus lands in the new conversation's composer, not back on New chat.
  await expect(page.locator("#messages-composer")).toBeFocused();
  await page.keyboard.type("Hi Kim");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-chat-transcript]")).toContainText("Hi Kim");
  await expect(page.locator("[data-chat-transcript]")).toContainText("Not sent");

  // Kept after a reload, in the list and the conversation.
  await page.reload();
  await expect(page.locator("[data-chat-transcript]")).toContainText("Hi Kim");
  // Home lists it with its last message (on a phone Home is the list view; New chat is its button).
  await page.goto("/messages/");
  await expect(page.locator("main").getByRole("link", { name: /kim@example\.org/ }).first()).toBeVisible();

  // The same person (case folded) opens the existing chat, not a second one.
  ({ dialog, field } = await openNewChat(page));
  await add(page, field, "KIM@example.org");
  await start(page, dialog);
  await expect(page).toHaveURL(url);
});

test("two or more people make a group; Sean alone opens his thread", async ({ page }) => {
  await page.goto("/messages/");
  let { dialog, field } = await openNewChat(page);
  // A suggestion by part of its name, then a typed name; Backspace removes the last person.
  await add(page, field, "sean");
  await add(page, field, "Jordan Lee");
  await add(page, field, "Extra Person");
  await page.keyboard.press("Backspace");
  const people = dialog.getByRole("list", { name: "People in this chat" }).getByRole("listitem");
  await expect(people).toHaveText([/Sean Perez/, /Jordan Lee/]);
  await start(page, dialog);

  await expect(page).toHaveURL(/\/messages\/local\/l-/);
  await expect(page.locator("#messages-conversation-title")).toHaveText("Sean Perez, Jordan Lee");
  // The drawer lists it under Direct messages: hover Messages in the rail (from 600px) and the
  // section's card floats (as `m3-headers-drawer.spec.ts`); below 600px the drawer is modal.
  if (!(await page.evaluate(() => innerWidth < 600))) {
    await page
      .locator("#layout-rail")
      .getByRole("link", { name: "Messages", exact: true })
      .hover();
    await expect(
      page.locator("#layout-drawer").getByRole("link", { name: "Sean Perez, Jordan Lee" }),
    ).toBeVisible();
  }

  await page.goto("/messages/");
  ({ dialog, field } = await openNewChat(page));
  await add(page, field, "sean");
  await start(page, dialog);
  await expect(page).toHaveURL(/\/messages\/sean-perez\/$/);
});

test("Escape closes the suggestions first, then the dialog", async ({ page }) => {
  await page.goto("/messages/");
  const { dialog, field } = await openNewChat(page);
  await field.fill("s");
  await expect(field).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(field).toHaveAttribute("aria-expanded", "false");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("a started chat's link in another browser says it isn't here", async ({ page }) => {
  await page.goto("/messages/local/l-not-here/");
  await expect(page.getByRole("heading", { name: "This conversation isn't in this browser" })).toBeVisible();
});

test("a started chat can be deleted from its details, and Undo brings it back", async ({ page }) => {
  await page.goto("/messages/");
  const { dialog, field } = await openNewChat(page);
  await add(page, field, "del@example.org");
  await start(page, dialog);
  await expect(page).toHaveURL(/\/messages\/local\/l-/);
  const url = page.url();

  // The details companion (the companion rail from 600px, the bottom bar on a phone).
  await page
    .locator("[data-layout-trail]")
    .getByRole("button", { name: "Conversation details" })
    .filter({ visible: true })
    .first()
    .click();
  const panel = page.locator("#layout-support");
  await expect(panel.getByText("del@example.org").first()).toBeVisible();
  await panel.getByRole("button", { name: "Delete conversation" }).click();

  await expect(page).toHaveURL(/\/messages\/$/);
  const main = page.locator("main");
  await expect(main.getByRole("link", { name: /del@example\.org/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page).toHaveURL(url);
  await expect(page.locator("#messages-conversation-title")).toHaveText("del@example.org");
});

test("a suggestion picked by click or by arrow key becomes a chip", async ({
  page,
}) => {
  await page.goto("/messages/");
  const { dialog, field } = await openNewChat(page);
  const people = dialog.getByRole("list", { name: "People in this chat" }).getByRole("listitem");

  await field.fill("sean");
  await page.getByRole("option", { name: /Sean Perez/ }).first().click();
  await expect(field).toHaveValue("");
  await expect(people).toHaveText([/Sean Perez/]);

  // Every visitor has their own notes to suggest (the site's people; no contacts needed).
  await field.fill("notes");
  await expect(page.getByRole("option").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("");
  await expect(people).toHaveCount(2);

});

test("text typed but not added counts on Start; a delete in another tab closes the chat here", async ({
  page,
  context,
}) => {
  await page.goto("/messages/");
  const { dialog, field } = await openNewChat(page);
  await field.fill("tab@example.org");
  await expect(field).toHaveValue("tab@example.org");
  // The open list ("No one found") covers the footer: one Escape closes only the list.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(field).toHaveValue("tab@example.org");
  await dialog.getByRole("button", { name: "Start chat" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/messages\/local\/l-/);
  await expect(page.locator("#messages-conversation-title")).toHaveText("tab@example.org");

  const other = await context.newPage();
  await other.goto(page.url());
  await other
    .locator("[data-layout-trail]")
    .getByRole("button", { name: "Conversation details" })
    .filter({ visible: true })
    .first()
    .click();
  await other.locator("#layout-support").getByRole("button", { name: "Delete conversation" }).click();
  await expect(other).toHaveURL(/\/messages\/$/);

  await expect(page.getByText("This conversation isn't in this browser")).toBeVisible();
});
