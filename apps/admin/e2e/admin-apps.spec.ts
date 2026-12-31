import { expect, test } from "@playwright/test";
import {
  getAppSwitches,
  setAppEnabled,
} from "@seanperez/db/apps/app-settings.server";
import { withLocalD1 } from "./local-d1";

/**
 * The Apps page (2026-12-31): the Messages switch writes `app_setting` and the page reloads in the
 * saved state. Local D1 shared with apps/web; Messages is put back on after the test.
 */
test.afterEach(async () => {
  await withLocalD1((db) => setAppEnabled(db, "messages", true));
});

test("the Messages switch saves off, then on, and the page shows what is saved", async ({
  page,
}) => {
  await page.goto("/apps/");
  const messages = page.getByRole("switch", { name: "Messages" });
  await expect(messages).toBeChecked();

  // By keyboard (Space on the focused switch): Playwright never finds the switch "stable" in
  // WebKit (as `apps/web/e2e/messages-settings.spec.ts`); Chrome clicks it (checked by hand).
  await messages.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("status")).toContainText("Messages is off");
  expect(await withLocalD1(getAppSwitches)).toEqual([
    { id: "messages", enabled: false },
  ]);
  await page.reload();
  await expect(page.getByRole("switch", { name: "Messages" })).not.toBeChecked();

  await page.getByRole("switch", { name: "Messages" }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("status")).toContainText("Messages is on");
  expect(await withLocalD1(getAppSwitches)).toEqual([
    { id: "messages", enabled: true },
  ]);
});
