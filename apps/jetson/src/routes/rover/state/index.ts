import type { RequestHandler } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { bridgeRequest } from "../../../rover/bridge.server";
import { NODE_ID } from "../../../rover/nodes";

/**
 * The rover's live state (2026-12-02), JSON for `../index.tsx`, which polls it. Read-only: it
 * only ever GETs. The root layout's `onRequest` gates it (Access, fails closed); checked again
 * here as apps/admin's loaders do. Commands are `../command/`.
 *
 * The data comes from the Jetson (repo `rover`, `bridge.py`) through a Cloudflare Tunnel:
 * `ROVER_BRIDGE_URL` (e.g. https://rover-api.seanperez.net) is its own Access app with a Service
 * Auth policy, so this Worker sends the service token's two headers and nobody else gets in.
 * The browser never talks to the Jetson. Dev: ROVER_BRIDGE_URL=http://127.0.0.1:8100 with the
 * Jetson's `docker compose up -d`, no token.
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
    // One vehicle (`?vehicle=<node id>`); none: the bridge's first vehicle.
    const vehicle = ev.url.searchParams.get("vehicle");
    const query =
      vehicle && NODE_ID.test(vehicle)
        ? `?vehicle=${encodeURIComponent(vehicle)}`
        : "";
    const res = await fetch(`${bridge.url}/api/state${query}`, {
      headers: bridge.headers,
      signal: AbortSignal.timeout(3000),
    });
    // Access answers a missing or wrong token with a login page or a 403, not JSON.
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) {
      ev.json(502, { error: "bridge_error", status: res.status });
      return;
    }
    // The bridge's JSON plus whether this Worker can send commands (the key is set here).
    const body = (await res.json()) as Record<string, unknown>;
    ev.json(200, {
      ...body,
      commands: body.commands === true && bridge.canCommand,
    });
  } catch {
    // The Jetson is off, or the tunnel is down.
    ev.json(503, { error: "offline" });
  }
};
