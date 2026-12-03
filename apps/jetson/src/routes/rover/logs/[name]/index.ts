import type { RequestHandler } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { bridgeRequest } from "../../../../rover/bridge.server";
import { LOG_NAME } from "../../../../rover/logs.server";

/**
 * Download one ArduPilot log (.BIN) from the Jetson (2026-12-02). READ-ONLY: streams the
 * bridge's `/api/logs/<name>` through; the name must be 8 digits + .BIN. Gated by the root
 * layout's `onRequest` (Access) and again here.
 */
export const onGet: RequestHandler = async (ev) => {
  await requireAdmin(ev);
  const name = ev.params.name;
  const bridge = bridgeRequest(ev);
  if (!LOG_NAME.test(name) || !bridge) {
    ev.json(404, { error: "not_found" });
    return;
  }
  const res = await fetch(`${bridge.url}/api/logs/${name}`, {
    headers: bridge.headers,
  }).catch(() => null);
  if (!res?.ok || !res.body) {
    ev.json(res ? 502 : 503, { error: res ? "bridge_error" : "offline" });
    return;
  }
  const headers = new Headers({
    "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename="${name}"`,
    "Cache-Control": "private, no-store",
  });
  const len = res.headers.get("content-length");
  if (len) headers.set("Content-Length", len);
  ev.send(new Response(res.body, { status: 200, headers }));
};
