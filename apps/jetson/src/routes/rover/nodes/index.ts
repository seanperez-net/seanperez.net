import type { RequestHandler } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { bridgeRequest } from "../../../rover/bridge.server";

/**
 * Every device as a node (2026-12-03), JSON for the root layout's poller: the bridge's `/api/nodes`
 * (`rover/nodes.ts`). READ-ONLY. Gated by the root layout's `onRequest` (Access) and again here.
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
    const res = await fetch(`${bridge.url}/api/nodes`, {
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
