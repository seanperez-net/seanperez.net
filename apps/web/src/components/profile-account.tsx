import {
  $,
  component$,
  isBrowser,
  useOnDocument,
  useSignal,
  useTask$,
} from "@qwik.dev/core";
import { routeAction$ } from "@qwik.dev/router";
import { Button, List, useSnackbar } from "@seanperez/ui";
import { deleteOwnAccount } from "@seanperez/db/account/account.server";
import { clearSessionCookie, sessionOf } from "@seanperez/server/account/contact.server";
import { ME_CHANGED_EVENT, fetchMe, signOutMe, type Me } from "../account/me";
import { ConfirmDialog } from "./contacts-dialogs";
import { SectionCard } from "./section-card";

/**
 * "Your account" on /profile/ (owner, 2026-11-25, "DECIDED" (3)): the contact account this
 * browser is signed in to (made by Contact me), and "Delete my account". Shown only with a
 * session (`/api/me`, read in the browser: never in a loader, which the service worker would
 * keep). No email address is shown (no-email rule).
 *
 * The action is a POST (`routeAction$`; re-exported from `routes/profile/index.tsx`, a route
 * boundary file, Qwik rc.5 "Action"), same-origin only (Qwik Router's `checkOrigin`, rule Q8),
 * and reads the account from the session COOKIE alone: it takes no field from the browser. What
 * goes and who may: `deleteOwnAccount` (`account/account.server.ts`): only a browser that
 * confirmed the address (an unverified session may be a stranger who typed it), so the button
 * is shown only then.
 */

/** The section's heading id (the list is labelled by it). */
const ACCOUNT_ID = "profile-account";

export const ACCOUNT_DELETED_NOTICE = "Account deleted";

// Re-exported from routes/profile/index.tsx (see the file comment).
// eslint-disable-next-line qwik/loader-location
export const useDeleteMyAccount = routeAction$(
  async (_data, { platform, cookie, url, cacheControl, fail, headers }) => {
    cacheControl({ noStore: true });
    const env = platform.env;
    // Not gated on `accountsOpen`: a session made while accounts were on can always be deleted.
    const session = await sessionOf(env, cookie, url);
    if (!session) {
      clearSessionCookie(cookie, url);
      return fail(401, { message: "This browser is not signed in." });
    }
    let result;
    try {
      result = await deleteOwnAccount(env.DB, session);
    } catch (error) {
      console.error("account: delete failed", (error as Error).name);
      return fail(500, {
        message: "Your account could not be deleted. Please try again later.",
      });
    }
    if (result.kind === "verify-first") {
      return fail(403, {
        message:
          "Confirm your email in Contact me first, then you can delete the account here.",
      });
    }
    // Deleted, or already gone: either way this browser is signed out.
    clearSessionCookie(cookie, url);
    // And this browser's data for the site goes too (audit M4, 2026-11-25): a shared device keeps
    // nothing of the deleted account. MDN Clear-Site-Data (read 2026-11-25): "cache" = the HTTP
    // cache; "storage" = localStorage, sessionStorage, IndexedDB, file system data and the service
    // worker registrations (with it the SW's caches and offline pages). Chrome 61+, Firefox 63+,
    // Safari 17+ (MDN compat data); secure contexts only; an older browser just keeps its data.
    // The confirm dialog says so. Cookies are not cleared: the session cookie is already gone.
    headers.set("Clear-Site-Data", '"cache", "storage"');
    return { deleted: true };
  },
  { invalidate: [] },
);

export const ProfileAccount = component$(() => {
  const del = useDeleteMyAccount();
  const { showSnackbar$ } = useSnackbar();
  const me = useSignal<Me | null>(null);
  const confirmOpen = useSignal(false);
  const error = useSignal("");
  const readMe = $(async () => {
    me.value = await fetchMe();
  });
  // Server-rendered page: read on resume (`qinit`); rendered in the browser (a client
  // navigation to /profile/): read right away. Again when this tab signs in, verifies or signs
  // out (Contact me). As `contact-panel.tsx` reads it.
  useOnDocument("qinit", readMe);
  useOnDocument(ME_CHANGED_EVENT, readMe);
  useTask$(() => {
    if (isBrowser) return readMe();
  });
  const confirm$ = $(async () => {
    error.value = "";
    const { value } = await del.submit();
    if (value.failed) {
      error.value = value.message ?? "Your account could not be deleted.";
      return;
    }
    me.value = null;
    document.dispatchEvent(new CustomEvent(ME_CHANGED_EVENT));
    await showSnackbar$({ message: ACCOUNT_DELETED_NOTICE });
  });
  return (
    // Placement only: no box of its own, so the page's grid gap appears only with the section.
    <div class="contents">
      {me.value && (
        <SectionCard id={ACCOUNT_ID} title="Your account" full>
          <List.Root aria-labelledby={ACCOUNT_ID}>
            <List.Item
              startIcon="person"
              // Unverified: `/api/me` gives no name (it may be another person's account).
              headline={me.value.name || "Your contact account"}
              supportingText={
                me.value.verified
                  ? "Made by Contact me. Email confirmed."
                  : "Email not confirmed yet. Confirm it in Contact me to delete the account here; unconfirmed accounts are deleted after 7 days."
              }
              // Only a browser that confirmed the address may delete (`deleteOwnAccount`).
              end={
                me.value.verified ? (
                <Button
                  look="text"
                  leadingIcon="delete"
                  label="Delete my account"
                  isLoading={del.isRunning}
                  onClick$={() => {
                    confirmOpen.value = true;
                  }}
                />
                ) : undefined
              }
            />
            {/* Sign out here too (2026-12-08, app-system plan D3): Contact me's own Sign out goes
                when the visitor removes that app, and a sign-out that failed offline must stay
                possible. Account calls are never gated by the apps. */}
            <List.Item
              startIcon="logout"
              headline="Sign out of this browser"
              supportingText="Ends this browser's session. Your account and messages stay."
              end={
                <Button
                  look="text"
                  label="Sign out"
                  onClick$={async () => {
                    error.value = "";
                    if (!(await signOutMe())) {
                      error.value =
                        "Couldn't reach the site. You are still signed in; try again when you're online.";
                      return;
                    }
                    me.value = null;
                  }}
                />
              }
            />
          </List.Root>
          {error.value && (
            <p role="alert" class="px-4 pb-4 text-body-medium text-error">
              {error.value}
            </p>
          )}
        </SectionCard>
      )}
      <ConfirmDialog
        open={confirmOpen}
        title="Delete your account?"
        // Says the browser part plainly (audit M4): the action sends Clear-Site-Data.
        description="Your account, your messages to Sean and its sign-in on every browser are deleted from the site's server. Everything this site saved in this browser is cleared too: your contacts, messages, profile edits, settings and offline pages. This can't be undone."
        confirmLabel="Delete"
        onConfirm$={confirm$}
      />
    </div>
  );
});
