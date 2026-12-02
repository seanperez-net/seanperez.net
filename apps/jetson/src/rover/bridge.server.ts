import type { RequestEventBase } from "@qwik.dev/router";

/**
 * How this Worker reaches the Jetson's bridge (repo `rover`, `bridge.py`), server only. Through
 * the Cloudflare Tunnel hostname `ROVER_BRIDGE_URL`, an Access app with a Service Auth policy:
 * the service token's two headers on every request. Commands add the bridge's own key
 * (`X-Rover-Key`), so a leaked service token alone cannot move the robot.
 * Unset URL: `null` (the page says "not connected"). Secrets from `platform.env`, as the
 * packages do (`@seanperez/server`'s `DataEnv`): `.dev.vars` under `vite dev`, Worker secrets in
 * production.
 */
export function bridgeRequest(ev: RequestEventBase) {
  const env = ev.platform.env;
  const base = env.ROVER_BRIDGE_URL;
  if (!base) return null;
  const headers: Record<string, string> = { Accept: "application/json" };
  const id = env.ROVER_ACCESS_CLIENT_ID;
  const secret = env.ROVER_ACCESS_CLIENT_SECRET;
  if (id && secret) {
    headers["CF-Access-Client-Id"] = id;
    headers["CF-Access-Client-Secret"] = secret;
  }
  const key = env.ROVER_COMMAND_KEY ?? "";
  return {
    url: base.replace(/\/$/, ""),
    headers,
    /** The bridge's command key, when set (32+ characters, as the bridge requires). */
    commandKey: key.length >= 32 ? key : null,
    canCommand: key.length >= 32,
  };
}
