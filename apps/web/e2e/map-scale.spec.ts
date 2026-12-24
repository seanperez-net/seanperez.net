import { expect, test } from "@playwright/test";

// Owner 2026-12-15: the ruler "needs to always be accurate", whatever the info button does; the
// info button is on the other side, clear of the side panel's toggle.
const R = 6371008.8; // metres, MapLibre's own earth radius (`LngLat.distanceTo`)

/** The bar's drawn width against the width its label should have at this latitude and zoom. */
const ruler = (page: import("@playwright/test").Page) =>
  page.evaluate((radius) => {
    const el = document.querySelector<HTMLElement>(".maplibregl-ctrl-scale")!;
    const [, n, unit] = /^([\d.]+)\s*(\w+)$/.exec(el.textContent!.trim())!;
    const metres = Number(n) * (unit === "km" ? 1000 : 1);
    const [lat, , z] = new URL(location.href).searchParams
      .get("at")!
      .replace("z", "")
      .split(",")
      .map(Number);
    const perPx =
      (Math.cos((lat * Math.PI) / 180) * 2 * Math.PI * radius) / (512 * 2 ** z);
    return { drawn: el.getBoundingClientRect().width, right: metres / perPx };
  }, R);

for (const at of ["25.892487,-80.249132,11.4z", "60.17,24.94,14.2z", "25.9,-80.2,8z"])
  test(`map ruler is true to its label, credits open or folded (${at})`, async ({ page }) => {
    await page.goto(`/maps/?at=${at}`);
    const scale = page.locator(".maplibregl-ctrl-scale");
    await expect(scale).toHaveText(/\d/);
    const info = page.locator(".maplibregl-ctrl-attrib-button");
    const credits = page.locator(".maplibregl-ctrl-attrib");
    for (let i = 0; i < 3; i++) {
      const { drawn, right } = await ruler(page);
      expect(Math.abs(drawn - right), `${drawn}px drawn, ${right}px true`).toBeLessThanOrEqual(1.5);
      // Nothing overlaps: credits | ruler | toggle.
      const s = (await scale.boundingBox())!;
      const c = (await credits.boundingBox())!;
      const b = (await info.boundingBox())!;
      expect(c.x + c.width).toBeLessThan(s.x);
      expect(b.x + b.width).toBeLessThan(s.x);
      const toggle = page.getByRole("button", { name: "Show side panel" });
      if (await toggle.isVisible()) {
        const t = (await toggle.boundingBox())!;
        const apart = s.x + s.width <= t.x || t.y + t.height <= s.y || s.y + s.height <= t.y;
        expect(apart, "the ruler and the side panel's toggle overlap").toBe(true);
      }
      await info.click();
    }
  });
