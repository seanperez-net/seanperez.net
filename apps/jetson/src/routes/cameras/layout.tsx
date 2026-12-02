import { component$, Slot } from "@qwik.dev/core";
import { routeLoader$ } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { bridgeRequest } from "../../rover/bridge.server";

/** One camera as the bridge gives it (`bridge.py` `/api/devices`): never its address. */
export interface Camera {
  name: string;
  label: string;
  /** The vehicle it rides on (shown at that vehicle's position). */
  vehicle?: string;
  at?: { lat: number; lon: number; facing_deg?: number };
  sees?: string;
}

/**
 * The cameras (2026-12-02), from the Jetson's device registry (`devices.yaml`, repo `rover`) via
 * the bridge, for the list and each camera's page. `null`: the bridge did not answer.
 */
export const useCameras = routeLoader$(async (ev) => {
  await requireAdmin(ev);
  ev.cacheControl({ noStore: true });
  const bridge = bridgeRequest(ev);
  if (!bridge) return null;
  try {
    const res = await fetch(`${bridge.url}/api/devices`, {
      headers: bridge.headers,
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { cameras?: Camera[] };
    return Array.isArray(body.cameras) ? body.cameras : [];
  } catch {
    return null;
  }
});

export default component$(() => <Slot />);
