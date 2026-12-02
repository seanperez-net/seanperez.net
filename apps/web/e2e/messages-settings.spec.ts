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
    .toEqual({ density: "compact", notify: false, sound: true, split: true });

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

// Google Chat's Home "Split pane mode" (owner 2026-12-01): on (default) = list and conversation
// side by side; off = one pane at every width, kept in this browser.
test("Split pane mode: off shows one pane, kept after a reload", async ({ page, isMobile }) => {
  test.skip(isMobile, "two panes need a wide window");
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto("/messages/");
  const toggle = page.getByRole("button", { name: "Split pane mode" });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const ld = page.locator("[data-qds-list-detail]");
  await expect(ld).not.toHaveAttribute("data-panes", "one");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(ld).toHaveAttribute("data-panes", "one");
  // A conversation now fills the pane: the list is hidden and Back shows.
  await page.goto("/messages/sean-perez/");
  await expect(page.locator("[data-qds-list-pane]")).toBeHidden();
  await expect(page.getByRole("link", { name: "Back to messages" })).toBeVisible();
  await page.goto("/messages/");
  await expect(page.getByRole("button", { name: "Split pane mode" })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Split pane mode" }).click();
  await page.goto("/messages/sean-perez/");
  await expect(page.locator("[data-qds-list-pane]")).toBeVisible();
});
