import type { RequestEventBase } from "@qwik.dev/router";

/**
 * How this Worker reaches the Jetson's video server (repo `rover`: MediaMTX, compose `video`),
 * server only (2026-12-02). Like `bridge.server.ts`: the tunnel hostname `CAMERA_URL` (MediaMTX's
 * WebRTC port, 8889) is an Access app with a Service Auth policy, so the same service token's two
 * headers go on every request. Only the WebRTC SIGNALING (WHEP: a few KB of SDP) passes here; the
 * video itself goes browser <-> Jetson directly on the home network, or through Cloudflare's TURN
 * relay when away (a tunnel cannot carry WebRTC media). Spec: repo `rover`,
 * `docs/specs/vehicle-architecture.md`, "Video plan".
 */
export function cameraRequest(ev: RequestEventBase) {
  const env = ev.platform.env;
  const base = env.CAMERA_URL;
  if (!base) return null;
  const headers: Record<string, string> = {};
  const id = env.ROVER_ACCESS_CLIENT_ID;
  const secret = env.ROVER_ACCESS_CLIENT_SECRET;
  if (id && secret) {
    headers["CF-Access-Client-Id"] = id;
    headers["CF-Access-Client-Secret"] = secret;
  }
  return { url: base.replace(/\/$/, ""), headers };
}

/** A MediaMTX path name, as the bridge's devices.yaml allows (`bridge.py`, CAMERA_NAME). */
export const CAMERA_NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** A WHEP session id (the last part of MediaMTX's `Location`). */
export const SESSION_ID = /^[A-Za-z0-9_-]{1,100}$/;

const STUN_ONLY: RTCIceServer[] = [{ urls: "stun:stun.cloudflare.com:3478" }];

/**
 * ICE servers for one viewer. With `CF_TURN_KEY_ID` + `CF_TURN_API_TOKEN` (a Cloudflare Realtime
 * TURN key): short-lived TURN credentials, so video also flows away from home. Without them:
 * STUN only (works on the home network). The API token never reaches the browser.
 */
export async function iceServers(
  ev: RequestEventBase,
): Promise<RTCIceServer[]> {
  const env = ev.platform.env;
  const keyId = env.CF_TURN_KEY_ID;
  const token = env.CF_TURN_API_TOKEN;
  if (!keyId || !token) return STUN_ONLY;
  try {
    const res = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 3600 }),
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!res.ok) return STUN_ONLY;
    const body = (await res.json()) as { iceServers?: RTCIceServer[] };
    return Array.isArray(body.iceServers) && body.iceServers.length
      ? body.iceServers
      : STUN_ONLY;
  } catch {
    return STUN_ONLY;
  }
}
