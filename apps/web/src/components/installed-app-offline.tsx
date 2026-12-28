import { $, component$, useOnDocument } from "@qwik.dev/core";

/**
 * Tells the service worker that the site runs as an INSTALLED app, so it stores the main pages
 * for offline use ("spn:installed", `routes/service-worker.ts` `SHELL_PAGES`; 2026-12-28). In a
 * browser tab it does nothing: there the worker stores only the offline page and the pages
 * visited, because each stored page is a server render on Workers Free.
 *
 * Installed = a `display-mode` other than `browser` (MDN "display-mode": standalone, fullscreen,
 * minimal-ui, window-controls-overlay), or iOS Safari's home-screen app (`navigator.standalone`).
 * The modes are listed rather than testing `not browser`, so a browser without the media feature
 * reads as a tab. Sent on every page load when idle; the worker skips the pages it already has.
 *
 * Set up when the browser is idle (`qidle`, as `update-notice.tsx`). Renders nothing.
 */
export const InstalledAppOffline = component$(() => {
  useOnDocument(
    "qidle",
    $(() => {
      const installed =
        [
          "standalone",
          "fullscreen",
          "minimal-ui",
          "window-controls-overlay",
        ].some((mode) => matchMedia(`(display-mode: ${mode})`).matches) ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (!installed || !navigator.serviceWorker) return;
      void navigator.serviceWorker.ready.then((registration) =>
        registration.active?.postMessage("spn:installed"),
      );
    }),
  );
  return <></>;
});
