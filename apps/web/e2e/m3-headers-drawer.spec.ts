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
