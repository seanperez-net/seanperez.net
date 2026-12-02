import { expect, test } from "@playwright/test";

// Messages settings (owner 2026-12-01): a dialog from the gear in Home's header; Density changes
// the transcript at once and is kept in this browser; Mode is the SITE theme (one state with the
// rail's switch); the sound switch is saved. "Allow chat notifications" asks the browser's
// permission, so it is not pressed here.
test("Messages settings: density, site theme mode, sound, kept after a reload", async ({ page }) => {
  await page.goto("/messages/");
  await page.getByRole("button", { name: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await expect(dialog).toBeVisible();

  await dialog.getByRole("radio", { name: /^Compact/ }).click();
  // By keyboard (Space on the focused switch): Playwright's pointer path never finds the scrolled
  // switch "stable" inside the WebKit dialog (2026-12-01), though Chrome clicks it.
  await dialog.getByRole("switch", { name: "Notification sounds" }).focus();
  await page.keyboard.press("Space");
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("messages.settings") ?? "{}")))
    .toEqual({ density: "compact", notify: false, sound: true });

  // Mode: the site theme. Pick the one the page is not in, and the page follows.
  const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  await dialog.getByRole("button", { name: dark ? "Light" : "Dark", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.classList.contains("dark")))
    .toBe(!dark);

  await dialog.getByRole("button", { name: /^(Done|Close)$/ }).filter({ visible: true }).first().click();
  await expect(dialog).toBeHidden();

  await page.goto("/messages/sean-perez/");
  await expect(page.locator("[data-chat-transcript]")).toHaveAttribute("data-chat-density", "compact");
  await page.reload();
  await expect(page.locator("[data-chat-transcript]")).toHaveAttribute("data-chat-density", "compact");
  await page.goto("/messages/");
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(dialog.getByRole("radio", { name: /^Compact/ })).toBeChecked();
  await expect(dialog.getByRole("switch", { name: "Notification sounds" })).toBeChecked();
});
