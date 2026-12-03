import type { RequestHandler } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { bridgeRequest } from "../../../rover/bridge.server";

/**
 * The Jetson's own health (2026-12-02), JSON for `/system/`, which polls it. READ-ONLY, as
 * `../state/`: it only GETs the bridge's `/api/system` (CPU, GPU, memory, temperatures, power
 * mode, disks, and the rover stack's containers from a `docker ps` the bridge never runs itself).
 * Gated by the root layout's `onRequest` (Access) and again here.
 */
export const onGet: RequestHandler = async (ev) => {
  await requireAdmin(ev);
  ev.headers.set("Cache-Control", "private, no-store");
  const bridge = bridgeRequest(ev);
  if (!bridge) {
    ev.json(503, { error: "not_configured" });
    return;
  }
  try {
    const res = await fetch(`${bridge.url}/api/system`, {
      headers: bridge.headers,
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) {
      ev.json(502, { error: "bridge_error", status: res.status });
      return;
    }
    ev.json(200, await res.json());
  } catch {
    ev.json(503, { error: "offline" });
  }
};
