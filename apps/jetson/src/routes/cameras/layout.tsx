import { component$, Slot } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { loadCameras } from "../../rover/cameras.server";

export type { Camera } from "../../rover/cameras.server";

/** The cameras (2026-12-02), for the list and each camera's page (`cameras.server.ts`). */
export const useCameras = routeLoader$(async (ev) => {
  await requireAdmin(ev);
  ev.cacheControl({ noStore: true });
  return loadCameras(ev);
});

export default component$(() => <Slot />);
