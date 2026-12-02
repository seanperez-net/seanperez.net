import type { RequestEvent, RequestHandler } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import {
  cameraRequest,
  CAMERA_NAME,
  SESSION_ID,
} from "../../../../rover/camera.server";

/**
 * WHEP signaling for one camera (2026-12-02), relayed to MediaMTX (`camera.server.ts`).
 *
 * - `POST` (body: the browser's SDP offer, ICE gathered first, so no trickle / PATCH) ->
 *   MediaMTX `POST /<name>/whep` -> the SDP answer, and `X-Session` = the session id from its
 *   `Location`. The browser never sees MediaMTX's address.
 * - `DELETE ?session=<id>` -> MediaMTX `DELETE /<name>/whep/<id>`: hang up.
 *
 * The root layout's `onRequest` already ran the Access gate; checked again here (endpoints are
 * the API). Same-origin only (the Origin header), as `rover/command/`.
 */
function checks(ev: RequestEvent) {
  const name = ev.params.name;
  if (!CAMERA_NAME.test(name)) {
    ev.json(404, { error: "no_such_camera" });
    return null;
  }
  if (ev.request.headers.get("Origin") !== ev.url.origin) {
    ev.json(403, { error: "cross_origin" });
    return null;
  }
  const cam = cameraRequest(ev);
  if (!cam) {
    ev.json(503, { error: "not_configured" });
    return null;
  }
  return { name, cam };
}

export const onPost: RequestHandler = async (ev) => {
  await requireAdmin(ev);
  ev.cacheControl({ noStore: true });
  const ok = checks(ev);
  if (!ok) return;
  const offer = await ev.request.text();
  if (!offer.startsWith("v=0") || offer.length > 20000) {
    ev.json(400, { error: "bad_offer" });
    return;
  }
  let res: Response;
  try {
    res = await fetch(`${ok.cam.url}/${ok.name}/whep`, {
      method: "POST",
      headers: { ...ok.cam.headers, "Content-Type": "application/sdp" },
      body: offer,
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    ev.json(503, { error: "offline" });
    return;
  }
  if (res.status === 404) {
    ev.json(404, { error: "camera_offline" });
    return;
  }
  const type = res.headers.get("Content-Type") ?? "";
  if (res.status !== 201 || !type.startsWith("application/sdp")) {
    ev.json(502, { error: "video_server_error" });
    return;
  }
  const session = (res.headers.get("Location") ?? "").split("/").pop() ?? "";
  ev.headers.set("Content-Type", "application/sdp");
  if (SESSION_ID.test(session)) ev.headers.set("X-Session", session);
  ev.send(201, await res.text());
};

export const onDelete: RequestHandler = async (ev) => {
  await requireAdmin(ev);
  ev.cacheControl({ noStore: true });
  const ok = checks(ev);
  if (!ok) return;
  const session = ev.url.searchParams.get("session") ?? "";
  if (!SESSION_ID.test(session)) {
    ev.json(400, { error: "bad_session" });
    return;
  }
  try {
    await fetch(`${ok.cam.url}/${ok.name}/whep/${session}`, {
      method: "DELETE",
      headers: ok.cam.headers,
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Gone already: MediaMTX ends a session whose peer stops answering by itself.
  }
  ev.send(204, "");
};
