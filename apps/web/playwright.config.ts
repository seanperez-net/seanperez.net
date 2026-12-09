import { defineConfig, devices } from "@playwright/test";

/**
 * Safari-engine checks (2026-11-24, owner: "set up playwright webkit"). Chrome is checked by hand
 * through the browser tools; this runs the same checks on WebKit, desktop and an emulated iPhone.
 * Not real iOS Safari: the owner's phone / the iOS simulator stay the final check.
 *
 *   pnpm test:e2e                 # all projects
 *   pnpm test:e2e --project=iphone
 *   pnpm test:e2e:build           # against the BUILT Worker (run `pnpm build` first)
 *
 * `E2E_BUILD=1` (the `test:e2e:build` script, 2026-11-30): serves the build with `wrangler dev`
 * (local only, 127.0.0.1:8787) and skips tests tagged `@dev`, which need `pnpm dev`: dev mail
 * and `/api/dev-mail`, `?presence-test=fast`, imports from `/src/`, and the WIP-only routes and
 * Assistant (`demo/wip.ts`, off in builds).
 *
 * Pattern from e-store `packages/ui/playwright.config.ts`. The dev server is reused if it is
 * running; our Vite listens on IPv6 only, so the URL is `[::1]`, not `localhost`.
 */
const BUILD = !!process.env.E2E_BUILD;
const baseURL =
  process.env.E2E_URL ??
  (BUILD ? "http://127.0.0.1:8787/" : "http://[::1]:5173/");

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  grepInvert: BUILD ? /@dev/ : undefined,
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    {
      name: "webkit",
      use: {
        ...devices["Desktop Safari"],
        viewport: { width: 1280, height: 800 },
      },
    },
    { name: "iphone", use: { ...devices["iPhone 17 Pro"] } },
    // Chrome-only races (2026-12-01): only tests tagged `@chromium` (the floating drawer card's
    // link click, which WebKit does not reproduce). Chrome stays checked by hand otherwise.
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
      grep: /@chromium/,
    },
  ],
  webServer: [
    {
      command: BUILD
        ? "pnpm exec wrangler dev --port 8787 --ip 127.0.0.1"
        : "pnpm dev",
      url: baseURL,
      reuseExistingServer: true,
      timeout: 180_000,
    },
    // The admin app (2026-11-25): `contact-verify.spec.ts` reads the inbox there. Its dev server
    // shares this app's local D1 (`apps/admin/vite.config.ts`).
    {
      command: "pnpm --dir ../admin dev",
      url: process.env.E2E_ADMIN_URL ?? "http://[::1]:5180/",
      reuseExistingServer: true,
      timeout: 180_000,
    },
    // The `@seanperez/ui` playground (2026-12-08): `ui-state-attributes.spec.ts` measures the
    // library's attribute-driven layouts there (computed CSS, which the unit tests cannot see).
    {
      command: "pnpm --dir ../.. dev:ui",
      url: process.env.E2E_UI_URL ?? "http://localhost:5174/",
      reuseExistingServer: true,
      timeout: 180_000,
    },
  ],
});
