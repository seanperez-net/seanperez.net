import { component$ } from "@qwik.dev/core";
import {
  DocumentHeadTags,
  RouterOutlet,
  ServiceWorkerRegister,
  useLocation,
  useQwikRouter,
} from "@qwik.dev/router";

import { ThemeModeScript } from "@seanperez/ui";

import "./global.css";

export default component$(() => {
  useQwikRouter();
  // Read the URL in the JSX below, not here: a read in the body subscribes the root, and a
  // client navigation would then re-render it (useQwikRouter throws). QWIK-DEFAULTS.md 2026-11-23.
  const loc = useLocation();

  /**
   * This is the root of a QwikRouter site. It contains the document's `<head>` and `<body>`. You can adjust them as you see fit.
   */

  return (
    <>
      <head>
        <meta charset="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1.0, viewport-fit=cover"
        />
        {/* PWA (2026-12-02): icons from `public/icons/icon.svg` (README), the manifest, the
            toolbar colour (the scaffold's surface-container, as apps/web) and the worker below.
            No og:/twitter: tags: nothing here is shared or indexed. The manifest is fetched WITH
            credentials (`crossorigin`): without the Access cookie, Access would redirect it and
            the app could not be installed. */}
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <meta
          name="theme-color"
          content="#ededf4"
          media="(prefers-color-scheme: light)"
        />
        <meta
          name="theme-color"
          content="#1d2024"
          media="(prefers-color-scheme: dark)"
        />
        <link
          rel="manifest"
          href="/manifest.json"
          crossOrigin="use-credentials"
        />
        {/* These pages are never indexed (also `public/robots.txt`). */}
        <meta name="robots" content="noindex" />

        {/* The saved light / dark mode, applied before first paint (`dark` class on <html>). */}
        <ThemeModeScript />

        <DocumentHeadTags />

        <link rel="canonical" href={loc.url.href} />

        {/* Registers `routes/service-worker.ts` (offline page only; nothing live is stored). */}
        <ServiceWorkerRegister />
      </head>
      <body>
        <RouterOutlet />
      </body>
    </>
  );
});
