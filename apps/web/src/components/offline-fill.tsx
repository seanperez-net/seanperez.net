import { $, component$, useOnDocument } from "@qwik.dev/core";

/**
 * Asks the service worker to store the rest of the app for offline use ("spn:fill",
 * `routes/service-worker.ts` `fill`; plan `.claude/notes/sw-background-fill-plan-2026-12-28.md`).
 *
 * Asked when the browser is idle (`qidle`, after Qwik's own loading), only once a worker controls
 * the page, and again every `AGAIN_MS` until
 * the worker answers that every file is stored: the browser may stop a worker mid-fill, and a
 * visitor who stays on one page should still end up with the whole app. A tab never runs two
 * fills: the worker joins the asks into one run. The worker itself backs off while the page's own
 * requests are in flight (its `SLOTS`). It cannot see the requests a page made BEFORE it took
 * control (a first visit: the page loaded with no worker), so after `controllerchange` the first ask
 * waits `AFTER_TAKEOVER_MS` for those to finish (measured 2026-12-28 with every build file slowed
 * to 300 ms: asking at once put 6 requests in flight in the first half second, over the 4).
 *
 * Not with Data Saver on (`navigator.connection.saveData`, Chromium only; other browsers fill):
 * then it only asks the worker to delete the old builds' caches ("spn:prune").
 * Renders nothing.
 */
const AGAIN_MS = 30_000;
const AFTER_TAKEOVER_MS = 2_000;

export const OfflineFill = component$(() => {
  useOnDocument(
    "qidle",
    $(() => {
      const sw = navigator.serviceWorker;
      const connection = (
        navigator as Navigator & { connection?: { saveData?: boolean } }
      ).connection;
      if (!sw) return;
      // Data Saver: nothing downloaded, but the old builds' caches are deleted.
      if (connection?.saveData) return sw.controller?.postMessage("spn:prune");
      let done = false;
      const ask = () => {
        const worker = sw.controller;
        if (done || !worker) return;
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => {
          channel.port1.close();
          if (event.data === true) {
            done = true;
            clearInterval(timer);
          }
        };
        worker.postMessage("spn:fill", [channel.port2]);
      };
      const timer = setInterval(ask, AGAIN_MS);
      sw.addEventListener("controllerchange", () =>
        setTimeout(ask, AFTER_TAKEOVER_MS),
      );
      ask();
    }),
  );
  return <></>;
});
