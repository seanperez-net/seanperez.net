import { useComputed$ } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { getOffApps } from "@seanperez/db/apps/app-settings.server";
import type { SwitchableApp } from "@seanperez/db/apps/apps";

/**
 * The apps the OWNER turned off in the admin (2026-12-31; D1 `app_setting`, plan and panel:
 * `.claude/notes/admin-app-switch-plan-2026-12-31.md`). Not the visitor's own removals
 * (`apps.local`, `my-apps.ts`): those are theirs, this is the site's.
 *
 * Root layout loader (re-exported from `routes/layout.tsx`, as `useOwnerLinks`): the rail is in
 * every page's HTML, so `serializationStrategy: "always"` (rule Q7). Cost: `getOffApps` keeps the
 * answer in this isolate's memory for a minute; `cacheControl: 60` lets the browser reuse the
 * loader JSON for a minute on client navigations. In development both are off (`pnpm dev`, e2e),
 * so a switch shows on the next page there.
 */
// Re-exported from routes/layout.tsx (see above).
// eslint-disable-next-line qwik/loader-location
export const useOffApps = routeLoader$(
  ({ platform }) =>
    getOffApps(platform.env.DB, import.meta.env.DEV ? { ttlMs: 0 } : undefined),
  {
    serializationStrategy: "always",
    cacheControl: import.meta.env.DEV ? "no-cache" : 60,
  },
);

/** Whether the owner has this app on (read in JSX or a computed, rule Q12). */
export function useAppOn(id: SwitchableApp) {
  const off = useOffApps();
  return useComputed$(() => !off.value.includes(id));
}
