import type { RequestHandler } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import * as v from "valibot";
import { NODE_ID } from "../../../rover/nodes";
import { bridgeRequest } from "../../../rover/bridge.server";

/**
 * The rover's SAFE commands (2026-12-02, owner): Hold, Return home, Go to a point. Nothing else:
 * no arm / disarm, no parameters, no manual driving. Arming stays on the home LAN
 * (QGroundControl), so a disarmed robot cannot be moved from here at all; the bridge also refuses
 * a "go to" farther than its geofence from home and more than one command per second.
 *
 * Gated by the root layout (Access) and again here. Same-origin only: a cross-site page could
 * not send this JSON anyway (CORS preflight), and the Origin check makes that explicit.
 */
/** Which vehicle (a node id from `/rover/nodes/`); none: the bridge's first vehicle. */
const vehicleId = v.optional(v.pipe(v.string(), v.regex(NODE_ID)));

const commandSchema = v.variant("cmd", [
  v.strictObject({ cmd: v.literal("hold"), vehicle: vehicleId }),
  v.strictObject({ cmd: v.literal("rtl"), vehicle: vehicleId }),
  v.strictObject({
    cmd: v.literal("goto"),
    vehicle: vehicleId,
    lat: v.pipe(v.number(), v.minValue(-90), v.maxValue(90)),
    lon: v.pipe(v.number(), v.minValue(-180), v.maxValue(180)),
  }),
]);

export const onPost: RequestHandler = async (ev) => {
  await requireAdmin(ev);
  ev.headers.set("Cache-Control", "private, no-store");
  if (ev.request.headers.get("Origin") !== ev.url.origin) {
    ev.json(403, { ok: false, detail: "Forbidden" });
    return;
  }
  const bridge = bridgeRequest(ev);
  if (!bridge?.commandKey) {
    ev.json(503, {
      ok: false,
      detail: "Commands are not set up on this Worker",
    });
    return;
  }
  const parsed = v.safeParse(
    commandSchema,
    await ev.request.json().catch(() => null),
  );
  if (!parsed.success) {
    ev.json(400, { ok: false, detail: "Unknown command" });
    return;
  }
  try {
    const res = await fetch(`${bridge.url}/api/command`, {
      method: "POST",
      headers: {
        ...bridge.headers,
        "Content-Type": "application/json",
        "X-Rover-Key": bridge.commandKey,
      },
      body: JSON.stringify(parsed.output),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.headers.get("content-type")?.includes("json")) {
      ev.json(502, {
        ok: false,
        detail: "The rover's link answered without data",
      });
      return;
    }
    ev.json(res.status, await res.json());
  } catch {
    ev.json(503, { ok: false, detail: "Rover offline" });
  }
};
