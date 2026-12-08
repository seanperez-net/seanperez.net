import { $, component$, useOnDocument } from "@qwik.dev/core";
import { useSnackbar } from "@seanperez/ui";

/**
 * "New version available · Reload" (audit L2, owner 2026-12-07: "do the snackbar one").
 *
 * After a deploy the new service worker takes over open tabs at once (`skipWaiting` + `claim`,
 * `routes/service-worker.ts`), which fires `controllerchange` here. A tab still running the old
 * build keeps working from the previous build's cache, which the worker keeps for ONE more deploy;
 * left open across two deploys its buttons would stop working, so the visitor is told and reloads
 * when it suits them (chosen over a silent reload, which could drop half-typed text).
 *
 * Shown only when the tab's build differs from the worker's: the page has Qwik's fingerprint of
 * its build as `<html q:manifest-hash>`, and the worker answers "spn:build?" with its own
 * (`BUILD.qwik`, written by `scripts/sw-manifest.ts`). So nothing shows on a first visit, nor
 * after a navigation that already loaded the new build (pages are network first, so a returning
 * visitor's first page after a deploy IS the new build; the RULE 3 panel's finding, 2026-12-07),
 * nor when the worker is removed (no controller to ask). A worker that does not answer (one from
 * before this change) shows nothing. Once per tab; the snackbar has an action, so it stays until
 * used (M3) or closed.
 *
 * Set up when the browser is idle (`qidle`: the same as `useVisibleTask$`'s `document-idle`,
 * installed `core.mjs` ~16362), with no element and nothing on the server. The event is on
 * `navigator.serviceWorker`, which `useOnWindow` / `useOnDocument` cannot listen to.
 *
 * Inside the site's one `Snackbar.Root` (`routes/layout.tsx`). Renders nothing.
 */
export const UpdateNotice = component$(() => {
  const { showSnackbar$ } = useSnackbar();
  useOnDocument(
    "qidle",
    $(() => {
      const sw = navigator.serviceWorker;
      const mine = document.documentElement.getAttribute("q:manifest-hash");
      if (!sw || !mine) return;
      let shown = false;
      sw.addEventListener("controllerchange", () => {
        const worker = sw.controller;
        if (!worker || shown) return;
        const channel = new MessageChannel();
        const timer = setTimeout(() => channel.port1.close(), 5000);
        channel.port1.onmessage = (event) => {
          clearTimeout(timer);
          channel.port1.close();
          if (shown || typeof event.data !== "string" || event.data === mine)
            return;
          shown = true;
          void showSnackbar$({
            message: "New version available",
            action: "Reload",
            showClose: true,
            onAction$: $(() => location.reload()),
          });
        };
        worker.postMessage("spn:build?", [channel.port2]);
      });
    }),
  );
  return <></>;
});
