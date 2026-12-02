import * as v from "valibot";
import { readLocalDoc, withLocalLock, writeLocalDoc } from "../local-store";
import type { MapRoute } from "./map-services";

/**
 * Routes kept in the visitor's browser (owner 2026-12-02: "yeah do that we have the opfs etc"):
 * a reload, a revisit or no network shows the last routes without asking the router again.
 * Directions and the demo devices' road loops (`map-nodes-programs.ts`) both fetch through
 * `fetchRouteThrough`, so both are kept.
 *
 * - Where: ONE document, `maps.routes`, through the site's storage seam (`local-store.ts`: OPFS,
 *   else IndexedDB). A cache of this device, not the visitor's data: not a `changeLocalDoc` doc,
 *   never in `SYNC_DOCS`.
 * - Kept: the newest `MAX_ROUTES`; served for `FRESH_MS` (roads rarely change in a week), older
 *   only when the router cannot be reached (`staleRoute`).
 * - Stored data is untrusted (schemas rule S5): the document is parsed on every read, each route
 *   on its own, so one bad entry never loses the others; a document that fails reads as empty.
 * - The stops of a stored route may be the visitor's own location: it stays in THEIR browser, as
 *   the camera does (never in the URL, never sent anywhere).
 */
const DOC = "maps.routes";
const MAX_ROUTES = 20;
const FRESH_MS = 7 * 24 * 60 * 60 * 1000;

const LngLatSchema = v.strictTuple([
  v.pipe(v.number(), v.minValue(-180), v.maxValue(180)),
  v.pipe(v.number(), v.minValue(-90), v.maxValue(90)),
]);
const RouteSchema = v.object({
  mode: v.picklist(["car", "bike", "foot"]),
  distanceM: v.pipe(v.number(), v.finite(), v.minValue(0)),
  durationS: v.pipe(v.number(), v.finite(), v.minValue(0)),
  steps: v.array(
    v.object({
      text: v.pipe(v.string(), v.maxLength(500)),
      distanceM: v.pipe(v.number(), v.finite(), v.minValue(0)),
    }),
  ),
  coordinates: v.array(LngLatSchema),
});
const EntrySchema = v.object({
  key: v.pipe(v.string(), v.maxLength(4000)),
  savedAt: v.pipe(v.number(), v.safeInteger()),
  route: RouteSchema,
});
type Entry = v.InferOutput<typeof EntrySchema>;

/** The stored entries, newest first; bad ones dropped. Empty when unset or unreadable. */
function parseDoc(raw: unknown): Entry[] {
  const doc = v.safeParse(
    v.object({ v: v.literal(1), routes: v.array(v.unknown()) }),
    raw,
  );
  if (!doc.success) return [];
  return doc.output.routes.flatMap((entry) => {
    const parsed = v.safeParse(EntrySchema, entry);
    return parsed.success ? [parsed.output] : [];
  });
}

/** One read per page load; later writes update it in place. */
let loaded: Promise<Entry[]> | null = null;
const entries = () => (loaded ??= readLocalDoc(DOC).then(parseDoc, () => []));

async function find(key: string, maxAge: number) {
  if (typeof window === "undefined") return null;
  const hit = (await entries()).find((e) => e.key === key);
  return hit && Date.now() - hit.savedAt <= maxAge ? hit.route : null;
}

/** A stored route for this request, saved within the last week, or null. */
export const freshRoute = (key: string): Promise<MapRoute | null> =>
  find(key, FRESH_MS);

/** A stored route of any age (the router could not be reached), or null. */
export const staleRoute = (key: string): Promise<MapRoute | null> =>
  find(key, Infinity);

/** Keeps `route` as the newest entry. Failures are ignored: the route is still shown. */
export async function storeRoute(key: string, route: MapRoute): Promise<void> {
  if (typeof window === "undefined") return;
  await withLocalLock(DOC, async () => {
    // Under the lock: another tab may have written since this page read the document.
    const current = parseDoc(await readLocalDoc(DOC));
    const next = [
      { key, savedAt: Date.now(), route },
      ...current.filter((e) => e.key !== key),
    ].slice(0, MAX_ROUTES);
    loaded = Promise.resolve(next);
    await writeLocalDoc(DOC, { v: 1, routes: next });
  }).catch(() => undefined);
}
