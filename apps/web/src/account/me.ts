/**
 * The visitor's contact account as `/api/me` tells THIS browser (client side). `null`: no
 * session. Never the email address (no-email rule, plan 1.5). Read with `cache: "no-store"`: the
 * answer is private and changes on sign-in; the endpoint also says `no-store`, which the service
 * worker never keeps (`routes/service-worker.ts` `storable`).
 */
export interface Me {
  /** The account's name, for a VERIFIED browser only; "" when unverified (`/api/me`). */
  name: string;
  /** This browser confirmed the address (link or code). */
  verified: boolean;
}

export const ME_PATH = "/api/me";

/** Fired on `document` after this tab's session changed (sent, verified, signed out). */
export const ME_CHANGED_EVENT = "spn:me-changed";

export async function fetchMe(): Promise<Me | null> {
  try {
    const res = await fetch(ME_PATH, {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!res.ok) return null;
    const body = (await res.json()) as Me | null;
    return body && typeof body.name === "string"
      ? { name: body.name, verified: body.verified === true }
      : null;
  } catch {
    // Offline: no session as far as this page knows.
    return null;
  }
}

/**
 * Signs this browser out (`POST /api/me`). `false` when the server was not reached or refused
 * (2026-12-08: it threw offline before; the callers now keep showing the session instead).
 */
export async function signOutMe(): Promise<boolean> {
  try {
    const res = await fetch(ME_PATH, { method: "POST", credentials: "same-origin" });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  document.dispatchEvent(new CustomEvent(ME_CHANGED_EVENT));
  return true;
}

/**
 * How `signOutIfSignedIn` ended: no session to end, ended on the server, or not reached (offline,
 * an error): the browser may still be signed in.
 */
export type SignOutResult = "none" | "signed-out" | "failed";

/**
 * Removing Contact me signs this browser out FIRST (2026-12-08, app-system plan D6, RULE 3 panel
 * 3/3): the server deletes the session row (`POST /api/me`), so a removed app leaves no live
 * connection behind. Asks `GET /api/me` before posting, so a browser with no session sends
 * nothing but that read (`apps-tutorial.spec.ts`: a removal without an account posts nothing).
 * Unlike `fetchMe`, a failed read is NOT "no session": it says `failed`, and the caller tells the
 * visitor they may still be signed in. Never throws.
 */
export async function signOutIfSignedIn(): Promise<SignOutResult> {
  try {
    const res = await fetch(ME_PATH, {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!res.ok) return "failed";
    // Not JSON (an offline page from the service worker, say) is not an answer: `failed`.
    if ((await res.json()) === null) return "none";
  } catch {
    return "failed";
  }
  return (await signOutMe()) ? "signed-out" : "failed";
}
