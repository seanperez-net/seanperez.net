import type { RequestEventBase } from "@qwik.dev/router";
import { bridgeRequest } from "./bridge.server";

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
 * The cameras in the Jetson's device registry (`devices.yaml`, repo `rover`), via the bridge.
 * `null`: the bridge did not answer. For the Cameras pages' and the Drive page's loaders.
 */
export async function loadCameras(
  ev: RequestEventBase,
): Promise<Camera[] | null> {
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
}
