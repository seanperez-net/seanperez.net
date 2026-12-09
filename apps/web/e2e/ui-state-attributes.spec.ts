import { expect, test, type Locator, type Page } from "@playwright/test";

// Library state styled from attributes (rule U11, 2026-12-08). These components style their
// layouts from `data-*` / `aria-*` attributes read through Tailwind variants (`group-data-*/name:`,
// `data-[x=v]:`). A renamed attribute or a lost `group/name` still passes types, lint and the unit
// tests (the unit tests' DOM computes no CSS), so this spec asserts COMPUTED sizes on the
// `@seanperez/ui` playground (`pnpm dev:ui`, the third webServer in `playwright.config.ts`).
// Values: the M3 sizes each component's `.md` cites; measured equal to the old classes in
// Chrome on 2026-12-08. Asked for by the RULE 3 panel (opus, sonnet, fable) on ddacf7c / f6b64ce.

const UI = process.env.E2E_UI_URL ?? "http://localhost:5174";

const css = (loc: Locator, prop: string) =>
  loc.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

/** Picks an option of a playground knob (our `Select`, a combobox named by its label). */
async function knob(page: Page, name: string, option: string) {
  await page.getByRole("combobox", { name, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test.describe("library state from attributes", () => {
  test.skip(({ isMobile }) => isMobile, "playground pages at desktop sizes; compact set per test");

  test("time picker: vertical and horizontal dial, inline AM / PM type", async ({ page }) => {
    await page.goto(`${UI}/time-picker/`);
    const preview = page.locator("main");
    await preview.locator('button[aria-haspopup="dialog"]').first().click();
    const body = page.locator("dialog[open] [data-view]");
    await expect(body).toHaveAttribute("data-view", "dial");
    await expect(body).not.toHaveAttribute("data-horizontal");
    expect(await css(body, "padding-top")).toBe("12px");
    const am = body.getByRole("radio", { name: "AM" });
    expect(await am.evaluate((el) => el.getBoundingClientRect().height)).toBe(56);
    expect(await css(am, "font-size")).toBe("16px"); // title-medium (dialog)
    await page.keyboard.press("Escape");
    await expect(body).toBeHidden();

    await knob(page, "orientation (dial)", "horizontal");
    await preview.locator('button[aria-haspopup="dialog"]').first().click();
    await expect(body).toHaveAttribute("data-horizontal", "");
    expect(await css(body, "padding-top")).toBe("24px");
    const box = await body.getByRole("radio", { name: "AM" }).boundingBox();
    expect([box?.width, box?.height]).toEqual([100, 40]);
    await page.keyboard.press("Escape");

    // The inline picker's AM / PM: label-large (14px). Before 2026-12-08 the dialog's
    // title-medium was stacked on it and won, so this would have read 16px.
    await knob(page, "picker", "inline");
    const inlineAm = preview.getByRole("radio", { name: "AM" });
    expect(await css(inlineAm, "font-size")).toBe("14px");
  });

  test("date picker range: 360 x 640 dialog when wide, full screen when compact", async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.goto(`${UI}/date-picker/`);
    await knob(page, "picker", "modal");
    await knob(page, "mode (modal)", "range");
    await page.locator("main").getByRole("button", { name: "Select dates" }).click();
    const dialog = page.locator("dialog[data-date-picker-view]");
    await expect(dialog).toHaveAttribute("data-date-picker-view", "calendar");
    await expect(dialog).not.toHaveAttribute("data-date-picker-compact");
    const wide = await dialog.boundingBox();
    expect(Math.round(wide?.width ?? 0)).toBe(360);
    expect(Math.round(wide?.height ?? 0)).toBe(640);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // Compact: the attribute releases the fixed size and the dialog fills the window.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("main").getByRole("button", { name: "Select dates" }).click();
    await expect(dialog).toHaveAttribute("data-date-picker-compact", "");
    const compact = await dialog.boundingBox();
    expect(Math.round(compact?.width ?? 0)).toBe(390);
  });

  test("linear progress: wave box, empty indicator, track gap", async ({ page }) => {
    await page.goto(`${UI}/progress/`);
    const bar = page.locator("main [role=progressbar]").first();
    const indicator = bar.locator(":scope > div").first();
    const track = bar.locator(":scope > div.flex-1");
    expect(await bar.evaluate((el) => (el as HTMLElement).offsetHeight)).toBe(4);

    // By keyboard: the Checkbox's touch target covers its input, so a pointer check() never
    // lands on the input itself (same reason as messages-settings.spec.ts's switch).
    await page.getByRole("checkbox", { name: "wavy", exact: true }).focus();
    await page.keyboard.press("Space");
    await expect(bar).toHaveAttribute("data-wave", "");
    expect(await bar.evaluate((el) => (el as HTMLElement).offsetHeight)).toBe(10);
    expect(await css(indicator, "animation-name")).toBe("progress-wave");
    expect(await css(track, "margin-inline-start")).toBe("4px");

    const value = page.getByRole("spinbutton", { name: "value", exact: true });
    await value.fill("0");
    await value.press("Tab");
    await expect(bar).toHaveAttribute("data-empty", "");
    expect(await css(indicator, "display")).toBe("none");
    expect(await css(track, "margin-inline-start")).toBe("0px");
  });

  test("adaptive search: collapsed bar, trigger expands it, open padding", async ({ page }) => {
    await page.goto(`${UI}/search/`);
    const bar = page.locator("main [data-focus-indicator=search-view]");
    const trigger = page.locator("main [data-search-trigger]");
    await expect(bar).toHaveAttribute("data-expand", "collapsed");
    await expect(bar).toBeHidden();
    await expect(trigger).toBeVisible();

    await trigger.click();
    await expect(bar).toHaveAttribute("data-expand", "expanded");
    await expect(bar).toBeVisible();
    await expect(trigger).toBeHidden(); // sm:data-[expand=expanded]:hidden at 1280px
    await expect(bar).toHaveAttribute("data-open", "");
    // The padding transitions: poll until it settles.
    await expect.poll(() => css(bar, "padding-inline-start")).toBe("12px");

    await page.keyboard.press("Escape");
    await page.locator("main h1, main h2").first().click(); // blur: the view closes
    await expect(bar).not.toHaveAttribute("data-open");
    await expect.poll(() => css(bar, "padding-inline-start")).toBe("24px");
  });
});
