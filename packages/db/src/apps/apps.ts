/**
 * The site apps the owner may switch off in the admin (2026-12-31): client-safe (no D1), so the
 * admin page's form schema and the site can import it. The queries are `app-settings.server.ts`.
 */
import * as v from "valibot";

/** Catalogue ids (`apps/web/src/apps/catalogue.ts`). Others are always on. */
export const SWITCHABLE_APPS = ["messages"] as const;
export type SwitchableApp = (typeof SWITCHABLE_APPS)[number];
export const switchableApp = v.picklist(SWITCHABLE_APPS);
