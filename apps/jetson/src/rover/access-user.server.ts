import type { RequestEventBase } from "@qwik.dev/router";
import { ACCESS_JWT_HEADER } from "@seanperez/server/feed/access.server";

/**
 * Who is signed in (2026-12-02): the email in Cloudflare Access's application token
 * (`Cf-Access-Jwt-Assertion`). Only read AFTER `requireAdmin` verified that same token for this
 * request (the root layout's `onRequest`, again in the loader), so its payload is trusted here
 * and only decoded, not re-verified. `vite dev` has no Access in front: a placeholder.
 */
export function accessUser(ev: RequestEventBase): { email: string } | null {
  if (import.meta.env.DEV) return { email: "dev@localhost" };
  const token = ev.request.headers.get(ACCESS_JWT_HEADER);
  const part = token?.split(".")[1];
  if (!part) return null;
  try {
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const payload = JSON.parse(json) as { email?: unknown };
    return typeof payload.email === "string" ? { email: payload.email } : null;
  } catch {
    return null;
  }
}
