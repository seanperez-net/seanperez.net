/**
 * Answers the Worker gives before the Qwik router (`src/entry.cloudflare-pages.tsx`), plain Web API
 * only so a node test can run them (`scripts/edge-gates-test.ts`).
 */

/**
 * Scanners' paths (`/wp-login.php`, `/.env`, `/xmlrpc.php`, ...) get a plain 404 before the router,
 * which rendered the whole 221 KB error page for each (0.49 s live, never cached: the adapter
 * stores only `ok` responses; audit 2026-12-29). The site has no such files.
 */
const PROBE =
  /\.(?:php\d?|aspx?|jsp|cgi|env|ini|bak|sql|sh|ya?ml|config)$|^\/(?:wp-|\.git\/|\.env|cgi-bin\/)/i;

const WWW = "www.";

/** A top-level page load: a GET / HEAD the browser marks `navigate`, or (no fetch metadata) asks for HTML. */
function isNavigation(request: Request): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (request.headers.get("Upgrade")) return false;
  const mode = request.headers.get("Sec-Fetch-Mode");
  if (mode) return mode === "navigate";
  return (request.headers.get("Accept") ?? "").includes("text/html");
}

/**
 * A response for `request` without the router, or null.
 *
 * A NAVIGATION to `www.` answers a 301 to the apex, path and query kept: www served its own copy of
 * every page with a www canonical (audit 2026-12-29). Only navigations: a tab already open on www
 * sends its own requests (form POSTs, loader JSON, the nodes WebSocket) to www, and a 301 to
 * another origin would fail them (proof panel 2026-12-29); they reach the router as before.
 * `private`: no shared cache keeps the 301.
 */
export function edgeGate(request: Request): Response | null {
  const url = new URL(request.url);
  if (url.hostname.startsWith(WWW) && isNavigation(request)) {
    url.hostname = url.hostname.slice(WWW.length);
    return new Response(null, {
      status: 301,
      headers: { Location: url.href, "Cache-Control": "private, max-age=3600" },
    });
  }
  if (PROBE.test(url.pathname)) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  return null;
}
