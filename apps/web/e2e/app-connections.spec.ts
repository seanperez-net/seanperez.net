import { execFileSync } from "node:child_process";
import { expect, test, type Page, type Request } from "@playwright/test";

/**
 * Apps and their server connection (2026-12-08, `.claude/notes/app-system-plan-2026-12-08.md`
 * step 2). Contact me owns the contact connection:
 * - removing it signs this browser out on the server first (`POST /api/me`), then writes
 *   `apps.local`; a sign-out that does not get through still removes it and says "still signed in";
 * - with it removed, Sean's thread asks the server nothing (no `/api/me`, no contact action): the
 *   message stays here, "Not sent", with "Add Contact me back";
 * - account calls are never gated: Profile's Delete my account still works;
 * - added back, Sean's thread goes through Contact me again.
 *
 * Wide only: below 600px Contact me fills the page (as `contact-verify.spec.ts`). A session comes from
 * Contact me's own form on `pnpm dev` (Turnstile's always-pass TEST keys, the dev mail log at
 * `/api/dev-mail`), as in `contact-verify.spec.ts`; its `e2e-...@example.com` rows are deleted
 * from the LOCAL D1 before and after.
 */
function clearE2eRows() {
  const accounts = "SELECT id FROM contact_account WHERE email LIKE 'e2e-apps-%@example.com'";
  execFileSync(
    "pnpm",
    [
      "wrangler",
      "d1",
      "execute",
      "seanperez-net",
      "--local",
      "--command",
      `DELETE FROM message WHERE email LIKE 'e2e-apps-%@example.com' OR account_id IN (${accounts}); ` +
        `DELETE FROM verify_token WHERE account_id IN (${accounts}); ` +
        `DELETE FROM contact_session WHERE account_id IN (${accounts}); ` +
        "DELETE FROM contact_account WHERE email LIKE 'e2e-apps-%@example.com';",
    ],
    { cwd: new URL("..", import.meta.url), stdio: "ignore" },
  );
}
test.beforeAll(clearE2eRows);
test.afterEach(clearE2eRows);

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, "Contact me fills the page below 600px");
});

const address = (tag: string) => `e2e-apps-${tag}-${Date.now()}@example.com`;

/** `/api/me` as the page's own browser sees it (its cookies). */
const me = (page: Page) =>
  page.evaluate(async () => {
    const res = await fetch("/api/me", { cache: "no-store" });
    return (await res.json()) as { name: string; verified: boolean } | null;
  });

/** A contact call: `/api/me` (read or sign out) or a route action (`?qaction=`) POST. */
const isContactCall = (r: Request) =>
  new URL(r.url()).pathname === "/api/me" ||
  (r.method() === "POST" && r.url().includes("qaction="));

/** Contact me's form (open on the first load from 600px): send, so this browser has a session. */
async function signIn(page: Page, tag: string, verify = false) {
  const email = address(tag);
  await page.goto("/privacy/");
  const aside = page.locator("aside");
  const name = aside.getByRole("textbox", { name: "Name" });
  await expect(async () => {
    await name.fill("E2E Apps");
    await expect(name).toHaveValue("E2E Apps", { timeout: 500 });
  }).toPass();
  await aside.getByRole("textbox", { name: "Email" }).fill(email);
  await aside.getByRole("textbox", { name: "Message" }).fill(`apps ${Date.now()}`);
  await aside.getByRole("button", { name: "Send" }).click();
  const code = aside.getByRole("textbox", { name: "Code" });
  await expect(code).toBeVisible();
  expect(await me(page)).not.toBeNull();
  if (!verify) return;
  // The dev outbox's mail (sent after the response: polled), then its code.
  let text = "";
  await expect
    .poll(async () => {
      const res = await page.request.get(`/api/dev-mail?to=${encodeURIComponent(email)}`);
      text = ((await res.json()) as { text: string } | null)?.text ?? "";
      return /code: \d{6}/.test(text);
    })
    .toBe(true);
  await code.fill(/code: (\d{6})/.exec(text)![1]);
  await expect(page.getByText("Email confirmed").first()).toBeVisible();
  expect((await me(page))?.verified).toBe(true);
}

/** `/docs/apps/` Remove (an early click can be lost on WebKit before resume: retried). */
async function removeContactMe(page: Page) {
  await page.goto("/docs/apps/");
  const removeIt = page.getByRole("button", { name: "Remove Contact me" });
  const addItBack = page.getByRole("button", { name: "Add it back" });
  await expect(async () => {
    if (await removeIt.isEnabled()) await removeIt.click({ timeout: 2_000 });
    await expect(addItBack).toBeEnabled({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.locator("[data-apps-status]")).toHaveText(
    "Contact me is removed from your apps.",
  );
}

/** Sean's thread: type and send. */
async function sendToSean(page: Page, text: string) {
  const composer = page.getByRole("main").getByRole("textbox", { name: "Write a message" });
  await expect(async () => {
    await composer.fill(text);
    await expect(composer).toHaveValue(text, { timeout: 500 });
  }).toPass();
  await composer.press("Enter");
}

test("removing Contact me while signed in signs this browser out first", { tag: "@dev" }, async ({
  page,
}) => {
  await signIn(page, "remove");
  const signOut = page.waitForRequest(
    (r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/me",
  );
  await removeContactMe(page);
  await signOut;
  expect(await me(page)).toBeNull();
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === "spn_session")).toBeUndefined();
  await expect(
    page
      .locator("[data-snackbar]")
      .getByText("Contact me removed and this browser signed out. Add it back from Profile.", {
        exact: true,
      }),
  ).toBeVisible();
});

test("with Contact me removed, Sean's thread asks the server nothing and keeps the message", async ({
  page,
}) => {
  await removeContactMe(page);

  const calls: string[] = [];
  page.on("request", (r) => {
    if (isContactCall(r)) calls.push(`${r.method()} ${r.url()}`);
  });
  await page.goto("/messages/sean-perez/");
  const text = `kept here ${Date.now()}`;
  await sendToSean(page, text);

  const bubble = page.locator("[data-chat-message]", { hasText: text });
  await expect(bubble).toHaveAttribute("data-status", "failed");
  await expect(bubble).toContainText("Not sent");
  // No Contact me opened (it is removed), no security check drawn.
  await expect(page.getByRole("button", { name: "Contact me", exact: true })).toHaveCount(0);
  await expect(page.getByRole("form", { name: "Security check" })).toHaveCount(0);
  const snackbar = page.locator("[data-snackbar]");
  await expect(snackbar.getByText(/Messages to Sean go through Contact me/)).toBeVisible();

  // Kept in this browser: still there after a reload.
  await page.reload();
  await expect(page.locator("[data-chat-message]", { hasText: text })).toHaveAttribute(
    "data-status",
    "failed",
  );

  // The snackbar's way back: Profile's "Your apps" (whose account section may read `/api/me`:
  // account calls are never gated, so the count is checked before it).
  await sendToSean(page, `${text} again`);
  const addBack = snackbar.getByRole("button", { name: "Add Contact me back" });
  await expect(addBack).toBeVisible();
  expect(calls).toEqual([]);
  await addBack.click();
  await expect(page).toHaveURL(/\/profile\/#your-apps$/);
  await expect(page.getByRole("button", { name: "Add back" })).toBeVisible();
});

test.describe("Profile's Sign out (never gated by the apps)", () => {
  // Asked for by the RULE 3 panel (opus, fable) on a4e294a. Service worker blocked so
  // `page.route` sees the POST (as below).
  test.use({ serviceWorkers: "block" });

  test("not reached: the alert shows and the session stays; then it signs out", { tag: "@dev" }, async ({
    page,
  }) => {
    await signIn(page, "profile-out");
    await page.goto("/profile/");
    const main = page.getByRole("main");
    const signOut = main.getByRole("button", { name: "Sign out", exact: true });
    await expect(signOut).toBeVisible();

    await page.route("**/api/me", (route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback(),
    );
    await expect(async () => {
      await signOut.click({ timeout: 2_000 });
      await expect(main.getByRole("alert")).toContainText("still signed in", { timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await page.unroute("**/api/me");
    expect(await me(page)).not.toBeNull();

    await signOut.click();
    await expect(main.getByRole("heading", { name: "Your account" })).toHaveCount(0);
    expect(await me(page)).toBeNull();
  });
});

test.describe("sign-out not reached", () => {
  // `page.route` must see the sign-out POST: with the service worker in the way, WebKit sent it on
  // to the network unrouted (failed 2 of 2 on desktop WebKit, 2026-12-08), as maps-directions.
  test.use({ serviceWorkers: "block" });
test("with Contact me removed (sign-out not reached), Delete my account still works", { tag: "@dev" }, async ({
  page,
}) => {
  await signIn(page, "delete", true);
  // The sign-out does not get through (as offline): removed all the same, "still signed in".
  await page.route("**/api/me", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );
  await removeContactMe(page);
  await expect(
    page.locator("[data-snackbar]").getByText(/this browser is still signed in/),
  ).toBeVisible();
  await page.unroute("**/api/me");
  expect((await me(page))?.verified).toBe(true);

  // Account calls are never gated by the apps: Profile's account section and its Delete.
  await page.goto("/profile/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Your account" })).toBeVisible();
  await main.getByRole("button", { name: "Delete my account" }).click();
  await page
    .getByRole("alertdialog", { name: "Delete your account?" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText("Account deleted").first()).toBeVisible();
  expect(await me(page)).toBeNull();
});
});

test("added back, Sean's thread goes through Contact me again", async ({ page }) => {
  await removeContactMe(page);
  await page.goto("/profile/");
  await page.getByRole("button", { name: "Add back" }).click();
  await expect(page.getByRole("link", { name: "Remove", exact: true })).toBeVisible();

  await page.goto("/messages/sean-perez/");
  const text = `via Contact me ${Date.now()}`;
  await sendToSean(page, text);
  const aside = page.locator("aside");
  await expect(aside.getByRole("textbox", { name: "Name" })).toBeFocused();
  await expect(aside.getByRole("textbox", { name: "Message" })).toHaveValue(text);
  await expect(page.getByRole("log").locator("p", { hasText: text })).toHaveCount(0);
});
