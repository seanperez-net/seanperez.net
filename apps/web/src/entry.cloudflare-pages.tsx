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
  WEB_SECURITY_HEADERS,
  withSecurityHeaders,
} from "@seanperez/server/http/security-headers";
import render from "./entry.ssr";
import { handleNodesApi } from "./nodes/node-api.server";

declare global {
  // `Env` is generated from wrangler.jsonc into worker-configuration.d.ts (`pnpm cf-typegen`).
  // `Omit` first: the adapter types `env` as `Record<string, any>`, and intersecting with that
  // would keep every unknown binding name valid.
  type QwikRouterPlatform = Omit<PlatformCloudflareWorkers, "env"> & {
    env: Env;
  };
}

const qwikRouter = createQwikRouter({ render });

/**
 * Departure (QWIK-DEFAULTS.md 2026-11-24, "live nodes"): `/api/nodes*` is answered here, before
 * the Qwik router (WebSocket upgrades and device POSTs; `src/nodes/node-api.server.ts`).
 * Departure (QWIK-DEFAULTS.md 2026-11-25, "security headers"): every response the Worker makes
 * (router, nodes API, the adapter's edge-cache hits and its `env.ASSETS` fallback) gets the
 * security headers and, for HTML without one, `Cache-Control: no-cache`; 101 upgrades pass as
 * they are. Assets served before the Worker get the same headers from `public/_headers`.
 */
/**
 * Departure (QWIK-DEFAULTS.md 2026-12-29, "probe 404s"): scanners' paths (`/wp-login.php`,
 * `/.env`, `/xmlrpc.php`, ...) get a plain 404 before the router, which rendered the whole 221 KB
 * error page for each (0.49 s live, never cached: the adapter stores only `ok` responses; audit
 * 2026-12-29). The site has no such files.
 */
const PROBE = /\.(?:php\d?|aspx?|jsp|cgi|env|ini|bak|sql|sh|ya?ml|config)$|^\/(?:wp-|\.git\/|\.env|cgi-bin\/)/i;

const fetch: typeof qwikRouter = async (request, env, ctx) =>
  withSecurityHeaders(
    PROBE.test(new URL(request.url).pathname)
      ? new Response("Not Found", {
          status: 404,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        })
      : ((await handleNodesApi(request, env as unknown as Env, ctx)) ??
          (await qwikRouter(request, env, ctx))),
    WEB_SECURITY_HEADERS,
  );

export { fetch };
/**
 * Departure (QWIK-DEFAULTS.md 2026-11-25, "inbound mail"): the Email Worker handler for
 * sean@seanperez.net (`@seanperez/server/mail/inbound.server`, `packages/server/src/mail/inbound.server.ts`), on the same default export as `fetch`
 * (`public/_worker.js`).
 */
export { email } from "@seanperez/server/mail/inbound.server";
// The Durable Object class must be exported from the Worker's main module (`public/_worker.js`).
export { NodeHub } from "./nodes/node-hub.server";
