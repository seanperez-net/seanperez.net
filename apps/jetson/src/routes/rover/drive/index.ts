import type { RequestHandler } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import * as v from "valibot";
import { NODE_ID } from "../../../rover/nodes";
import { bridgeRequest } from "../../../rover/bridge.server";

/**
 * One manual-drive frame (2026-12-02): `{v, w, seq}`, v = forward share of the bridge's speed cap
 * (-1..1, negative = reverse), w = turn share of its turn-rate cap (-1..1, right +). The Drive page
 * sends 10 per second while driving is on, zeros included.
 *
 * Safety lives in the bridge, not here (repo `rover`, `bridge.py`): it refuses a disarmed robot
 * or one outside the geofence, drops old frames (`seq`), re-sends the last frame to the robot
 * itself, STOPS it 0.5 s after the last frame and switches to HOLD after 1.5 s. So a dropped
 * connection, a closed tab or a crashed browser stops the robot. Never arms.
 *
 * Gated like `rover/command/`: Access (root layout + here), same origin, the bridge's key.
 */
const frameSchema = v.strictObject({
  v: v.pipe(v.number(), v.minValue(-1), v.maxValue(1)),
  w: v.pipe(v.number(), v.minValue(-1), v.maxValue(1)),
  seq: v.pipe(v.number(), v.integer(), v.minValue(0)),
  /** Which vehicle (a node id); none: the bridge's first vehicle. */
  vehicle: v.optional(v.pipe(v.string(), v.regex(NODE_ID))),
});

export const onPost: RequestHandler = async (ev) => {
  await requireAdmin(ev);
  ev.headers.set("Cache-Control", "private, no-store");
  if (ev.request.headers.get("Origin") !== ev.url.origin) {
    ev.json(403, { ok: false, detail: "Forbidden" });
    return;
  }
  const bridge = bridgeRequest(ev);
  if (!bridge?.commandKey) {
    ev.json(503, { ok: false, detail: "Driving is not set up on this Worker" });
    return;
  }
  const parsed = v.safeParse(
    frameSchema,
    await ev.request.json().catch(() => null),
  );
  if (!parsed.success) {
    ev.json(400, { ok: false, detail: "Bad drive frame" });
    return;
  }
  try {
    const res = await fetch(`${bridge.url}/api/drive`, {
      method: "POST",
      headers: {
        ...bridge.headers,
        "Content-Type": "application/json",
        "X-Rover-Key": bridge.commandKey,
      },
      body: JSON.stringify(parsed.output),
      // Short: a late frame is worthless (the next one is 100 ms behind it).
      signal: AbortSignal.timeout(1500),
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
