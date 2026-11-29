/**
 * Small-screen layout (owner 2026-11-29: "look at the small screen the landscape rail ... the bottom
 * drawer ... gets overlapped when opened by a back pane ... if you refresh it works").
 *
 * - A phone on its side (844 x 390): the rail's destinations scroll between its fixed header
 *   and the light / dark switch; the supporting pane is squeezed into its sheet (`data-support-sheet`)
 *   so the primary pane keeps its room, and Contact me opens as a modal sheet.
 * - A dialog route reached by a client navigation (and by Back / Forward) is a real modal
 *   (`:modal`, top layer), not a dialog left `open` in the page under the app bar.
 *
 * Desktop WebKit only: the viewports are set here (the iPhone project has its own size).
 */
import { expect, test } from "@playwright/test";

test.skip(({ isMobile }) => isMobile, "sets its own viewports");

test("landscape phone: the rail scrolls and the side panel is a sheet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/contacts/sean-perez/");
  const scaffold = page.locator(".layout-scaffold");
  await expect(scaffold).toHaveAttribute("data-support-sheet", "");

  // Only the destinations scroll (owner 2026-11-29): the rail itself does not, and the light /
  // dark switch stays in the window below them.
  const rail = page.locator("#layout-rail");
  const sizes = await rail.evaluate((el) => {
    const body = [...el.querySelectorAll<HTMLElement>("div")].find(
      (div) => getComputedStyle(div).overflowY === "auto",
    );
    return {
      rail: el.scrollHeight > el.clientHeight,
      body: body ? body.scrollHeight > body.clientHeight : false,
    };
  });
  expect(sizes).toEqual({ rail: false, body: true });
  const toggle = rail.getByRole("button", { name: "Swap light and dark" });
  await expect(toggle).toBeInViewport({ ratio: 1 });

  // The primary pane keeps its room (it was ~90px beside the docked drawer and the side panel).
  const main = await page.locator("main").boundingBox();
  expect(main!.width).toBeGreaterThan(360);

  // Contact me opens as the modal side sheet: focus inside, the page inert.
  await page
    .locator("[data-layout-trail]")
    .getByRole("button", { name: "Contact me" })
    .click();
  const sheet = page.locator("#layout-support");
  await expect
    .poll(() => sheet.evaluate((el) => el.matches(":popover-open")))
    .toBe(true);
  expect(
    await page.locator("main").evaluate((el) => el.closest("[inert]") !== null),
  ).toBe(true);
});

test("a dialog route opened by a client navigation is a real modal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/contacts/");
  await page.getByRole("link", { name: "Create contact" }).first().click();
  await expect(page).toHaveURL(/\/contacts\/new\/$/);
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  await expect
    .poll(() => dialog.evaluate((el) => el.matches(":modal")))
    .toBe(true);

  // Back closes it; Forward opens it again, still modal.
  await page.goBack();
  await expect(page).toHaveURL(/\/contacts\/$/);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(/\/contacts\/new\/$/);
  await expect
    .poll(() => page.locator("dialog[open]").evaluate((el) => el.matches(":modal")))
    .toBe(true);
});
