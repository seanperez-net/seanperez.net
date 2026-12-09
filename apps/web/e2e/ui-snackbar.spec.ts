import { expect, test, type Page } from "@playwright/test";

// Snackbar dismissal (2026-12-08, owner: "Message deleted · Undo" could not be closed). On the
// `@seanperez/ui` playground (`pnpm dev:ui`, the third webServer in `playwright.config.ts`).
// - An action snackbar never leaves by itself (M3), so its close button shows by default;
//   `showClose: false` drops it.
// - Swipe to dismiss on touch / pen (HOUSE): 45px threshold, horizontal, a mouse drag ignored.
//   Driven with synthetic PointerEvents (Playwright's mouse is `pointerType: "mouse"`).
// Asked for by the RULE 3 panel (sonnet) on f8bfa11 / b6de2da.

const UI = process.env.E2E_UI_URL ?? "http://localhost:5174";

const open = (page: Page) => page.locator("[data-snackbar]:popover-open");

async function show(page: Page) {
  await page.getByRole("button", { name: "Show snackbar" }).click();
  await expect(open(page)).toBeVisible();
}

/** Drags the snackbar's message sideways by `dx` with one pointer of `pointerType`. */
async function drag(page: Page, dx: number, pointerType: "touch" | "mouse") {
  await page.evaluate(
    ([dx, pointerType]) => {
      const message = document.querySelector(
        "[data-snackbar]:popover-open > div > div",
      )!;
      const r = message.getBoundingClientRect();
      const x = r.left + 20;
      const y = r.top + r.height / 2;
      const fire = (type: string, clientX: number) =>
        message.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerType: pointerType as string,
            pointerId: 7,
            isPrimary: true,
            clientX,
            clientY: y,
          }),
        );
      fire("pointerdown", x);
      fire("pointermove", x + (dx as number));
      fire("pointerup", x + (dx as number));
    },
    [dx, pointerType] as const,
  );
}

test.describe("snackbar dismissal", () => {
  test.skip(({ isMobile }) => isMobile, "playground pages at desktop sizes");

  test.beforeEach(async ({ page }) => {
    // The page's default snackbar has the action "Undo": it stays until closed (M3).
    await page.goto(`${UI}/snackbar/`);
  });

  test("an action snackbar has a close button by default; it closes it", async ({ page }) => {
    await show(page);
    const close = open(page).getByRole("button", { name: "Dismiss" });
    await expect(open(page).getByRole("button", { name: "Undo" })).toBeVisible();
    await close.click();
    await expect(open(page)).toHaveCount(0);
  });

  test("showClose off drops the close button", async ({ page }) => {
    await page.getByRole("combobox", { name: "showClose", exact: true }).click();
    await page.getByRole("option", { name: "off", exact: true }).click();
    await show(page);
    await expect(open(page).getByRole("button", { name: "Undo" })).toBeVisible();
    await expect(open(page).getByRole("button", { name: "Dismiss" })).toHaveCount(0);
  });

  test("touch swipe: short springs back, past the threshold closes; a mouse drag does nothing", async ({
    page,
  }) => {
    await show(page);
    const surface = open(page).locator("> div");
    await expect(surface).toHaveCSS("touch-action", "pan-y");

    await drag(page, 20, "touch");
    await expect(surface).toHaveCSS("translate", "0px");
    await expect(open(page)).toBeVisible();

    await drag(page, 120, "mouse");
    await expect(surface).not.toHaveAttribute("data-swiped");
    await expect(open(page)).toBeVisible();

    await drag(page, 80, "touch");
    await expect(open(page)).toHaveCount(0);
  });
});
