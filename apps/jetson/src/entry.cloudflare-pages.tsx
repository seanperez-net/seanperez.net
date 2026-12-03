/*
 * WHAT IS THIS FILE?
 *
 * It's the entry point for Cloudflare Workers when building for production.
 *
 * Learn more about the Cloudflare Workers integration here:
 * - https://qwik.dev/docs/deployments/cloudflare-workers/
 *
 */
import {
  createQwikRouter,
  type PlatformCloudflarePages as PlatformCloudflareWorkers,
} from "@qwik.dev/router/middleware/cloudflare-pages";
import {
  JETSON_SECURITY_HEADERS,
  withSecurityHeaders,
} from "@seanperez/server/http/security-headers";
import {
  ACCESS_JWT_HEADER,
  verifyAccessToken,
} from "@seanperez/server/feed/access.server";
import render from "./entry.ssr";

declare global {
  // `Env` is generated from wrangler.jsonc into worker-configuration.d.ts (`pnpm cf-typegen`).
  // `Omit` first: the adapter types `env` as `Record<string, any>`, and intersecting with that
  // would keep every unknown binding name valid (QWIK-DEFAULTS.md, as apps/web).
  type QwikRouterPlatform = Omit<PlatformCloudflareWorkers, "env"> & {
    env: Env;
  };
}

const qwikRouter = createQwikRouter({ render });

/**
 * `/rover/live` (2026-12-03): the live WebSocket (`rover/rover-context.ts`), passed through the
 * Cloudflare Tunnel to the bridge's `/api/live`, before Qwik (a route handler cannot hand back a
 * socket). The same gate as every page (`requireAdmin`: Access token, the owner's email), plus
 * same-origin (a page elsewhere cannot open it with the owner's Access cookie), plus the tunnel's
 * service token. One Worker request per connection; the messages do not count as requests.
 * Not tested end to end yet (the tunnel is not set up): dev goes through Vite's proxy instead.
 */
async function live(request: Request, env: Env): Promise<Response> {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
    return new Response("WebSocket only", { status: 426 });
  const access = await verifyAccessToken(
    request.headers.get(ACCESS_JWT_HEADER),
    {
      teamDomain: env.ACCESS_TEAM_DOMAIN,
      audience: env.ACCESS_POLICY_AUD,
      allowedEmail: env.ACCESS_ALLOWED_EMAIL,
    },
  );
  if (!access.ok) {
    console.warn(`live: refused (${access.reason})`);
    return new Response("Forbidden", { status: 403 });
  }
  if (request.headers.get("Origin") !== new URL(request.url).origin)
    return new Response("Forbidden", { status: 403 });
  const base = env.ROVER_BRIDGE_URL?.replace(/\/$/, "");
  if (!base) return new Response("Not configured", { status: 503 });
  const headers = new Headers({ Upgrade: "websocket" });
  if (env.ROVER_ACCESS_CLIENT_ID && env.ROVER_ACCESS_CLIENT_SECRET) {
    headers.set("CF-Access-Client-Id", env.ROVER_ACCESS_CLIENT_ID);
    headers.set("CF-Access-Client-Secret", env.ROVER_ACCESS_CLIENT_SECRET);
  }
  // The bridge's 101 with its socket, handed back as is (Workers pass a WebSocket through).
  return globalThis.fetch(`${base}/api/live`, { headers });
}

/**
 * Departure (QWIK-DEFAULTS.md 2026-11-25, "security headers"): every Worker response gets the
 * security headers (the page's own `Cache-Control: private, no-store` from `routes/layout.tsx`
 * is kept). Assets served before the Worker get them from `public/_headers`.
 */
const fetch: typeof qwikRouter = async (request, env, ctx) =>
  new URL(request.url).pathname === "/rover/live"
    ? live(request, env as unknown as Env)
    : withSecurityHeaders(
        await qwikRouter(request, env, ctx),
        JETSON_SECURITY_HEADERS,
      );

export { fetch };
