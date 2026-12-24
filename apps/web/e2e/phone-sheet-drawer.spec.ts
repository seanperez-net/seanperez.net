import { expect, test } from "@playwright/test";

/**
 * Phones (below 600px), owner 2026-12-23:
 * - the side panel is a standard bottom sheet ("that way you can still see behind it"): half the
 *   page's row on opening, the page shown above it, a drag handle (tap / keys) to full and back;
 * - the menu drawer has two levels again ("it was supposed to have the back buttons"): the main
 *   list, a section's own pane with a "Main menu" row, focus following.
 * Found untested by the 2026-12-23 pre-push review.
 */

test("side panel: a bottom sheet over the page, its handle by tap and keys, Close gives focus back", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "a phone");
  // Settled first (the WebKit freeze when a page is left while it loads, PLAN.md).
  await page.goto("/maps/", { waitUntil: "networkidle" });
  await expect(page.locator(".layout-scaffold")).toHaveAttribute("data-resumed", "");
  const opener = page.locator("[data-layout-trail]").getByRole("button", { name: "Style" });
  await opener.click();
  const sheet = page.locator("#layout-support");
  const handle = sheet.getByRole("button", { name: "Resize side panel" });
  await expect(handle).toBeVisible();
  const row = async () => {
    const main = (await page.locator("main").boundingBox())!;
    const bar = (await page.locator("[data-layout-trail]").boundingBox())!;
    const box = (await sheet.boundingBox())!;
    return {
      top: Math.round(box.y),
      half: Math.round(main.y + (bar.y - main.y) / 2),
      full: Math.round(main.y),
      onBar: Math.round(box.y + box.height) === Math.round(bar.y),
    };
  };
  // Half the row, on the bottom bar, the page (the map) shown above it.
  await expect.poll(async () => { const r = await row(); return r.onBar && Math.abs(r.top - r.half) <= 1; }).toBe(true);
  await expect(page.locator("main")).toBeVisible();
  await expect(handle).toHaveAttribute("aria-expanded", "false");
  // A tap: all of the row; another: half again.
  await handle.click();
  await expect(handle).toHaveAttribute("aria-expanded", "true");
  await expect.poll(async () => { const r = await row(); return Math.abs(r.top - r.full) <= 1; }).toBe(true);
  await handle.click();
  await expect(handle).toHaveAttribute("aria-expanded", "false");
  // The keys: ArrowUp to full, Home to half.
  await handle.focus();
  await page.keyboard.press("ArrowUp");
  await expect(handle).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Home");
  await expect(handle).toHaveAttribute("aria-expanded", "false");
  // Close gives focus back to the bar's button.
  await sheet.getByRole("button", { name: "Close side panel" }).click();
  await expect(sheet).toBeHidden();
  await expect(opener).toBeFocused();
});

test("menu drawer: a section opens its own pane with a Main menu row, focus follows", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "the modal drawer is below 600px");
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator(".scaffold-appbar").getByRole("button", { name: /menu/i }).first().click();
  const dialog = page.locator("dialog[open]");
  const shown = dialog.locator("nav[data-shown]");
  await expect(dialog.getByRole("heading", { name: "Menu" })).toBeVisible();
  await expect(shown.getByRole("link", { name: "Home" })).toBeVisible();
  await shown.getByRole("button", { name: "Contacts" }).click();
  await expect(dialog.getByRole("heading", { name: "Contacts" })).toBeVisible();
  const back = shown.getByRole("button", { name: "Back to main menu" });
  await expect(back).toBeFocused();
  await expect(shown.getByRole("link", { name: "Trash" })).toBeVisible();
  await back.click();
  await expect(dialog.getByRole("heading", { name: "Menu" })).toBeVisible();
  await expect(shown.getByRole("button", { name: "Contacts" })).toBeFocused();
  // Opened inside a section, it starts on that section's pane; a row goes there and closes it.
  await page.keyboard.press("Escape");
  await page.goto("/contacts/", { waitUntil: "networkidle" });
  await page.locator(".scaffold-appbar").getByRole("button", { name: /menu/i }).first().click();
  await expect(dialog.getByRole("heading", { name: "Contacts" })).toBeVisible();
  await shown.getByRole("link", { name: "Trash" }).click();
  await expect(page).toHaveURL(/\/contacts\/trash\/$/);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});
