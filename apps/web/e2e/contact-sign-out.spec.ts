import { expect, test } from "@playwright/test";

// 2026-12-15: "Sending as ..." read the account's name after Sign out had cleared it, which threw
// (seen once in a full run; timing dependent, so this also passes on the old code).
// `serviceWorkers: "block"`: a worker's own requests pass `page.route` by.
test.use({ serviceWorkers: "block" });

test("Sign out in Contact me removes 'Sending as' without an error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let signedIn = true;
  await page.route("**/api/me", (route) => {
    if (route.request().method() === "POST") signedIn = false;
    return route.fulfill({ json: signedIn ? { name: "Test Visitor", verified: true } : null });
  });
  await page.goto("/messages/", { waitUntil: "networkidle" });
  const panel = page.getByRole("complementary", { name: "Contact me" });
  if (!(await panel.isVisible())) await page.getByRole("button", { name: "Contact me" }).first().click();
  await expect(panel.getByText("Sending as Test Visitor.")).toBeVisible();
  await panel.getByRole("button", { name: "Sign out" }).click();
  await expect(panel.getByText(/Sending as/)).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
});
