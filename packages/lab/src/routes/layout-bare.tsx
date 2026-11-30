/**
 * The named layout `bare` (Qwik Router "Named Layout": a route file `index@bare.tsx` uses this
 * INSTEAD of `layout.tsx`, the whole chain). No app shell: the DOCUMENT scrolls, so a phone
 * browser minimizes its own bar on scroll, which the scaffold (fixed to the screen height, its
 * panes scroll inside) never lets it do. Owner 2026-11-30: "give tap zone its own layout".
 * A plain `<main>` on purpose (rule L1 is for pages inside the scaffold; this page measures the
 * browser without it).
 */
import { component$, Slot } from "@qwik.dev/core";

export default component$(() => {
  return (
    <main class="bg-surface text-on-surface min-h-dvh p-4">
      <Slot />
    </main>
  );
});
