/**
 * `/lab/tap-zone/`: measures, on a real phone, how close to the bottom edge a tap still reaches
 * the page (owner 2026-11-29: "build the test page"). Safari takes taps near the bottom edge to
 * show its own toolbar (WebKit bug 194235); no document gives the height of that zone on iOS 26,
 * so `--safe-tap-bottom` (40px floor, controls at 56px; `@seanperez/ui` global.css) is a margin
 * over the reported 44 / 50px until this page measures it. Research:
 * `.claude/notes/browser-bottom-bar-2026-11-29.md`.
 *
 * How: a fixed band 160px tall on the bottom edge, ruled every 10px. Every pointerdown / click
 * that REACHES the page is logged with its distance from the bottom of the layout viewport; a tap
 * the browser keeps for itself never arrives, so the lowest logged distance is the answer. The
 * page is long so it can be scrolled to minimize the browser's bar; the numbers at the top say
 * what the viewport and the safe-area inset read in each state.
 *
 * WIP (release switch, `demo/wip.ts`): a 404 in production builds; open it on `pnpm dev -- --host`
 * from the phone (same Wi-Fi): `http://<this Mac's address>:5173/lab/tap-zone/`.
 *
 * The band is a measuring surface, not a control: plain elements (no library component has this
 * shape, rule U7). Reset is our `Button`.
 */
import {
  $,
  component$,
  useOnDocument,
  useOnWindow,
  useStore,
} from "@qwik.dev/core";
import type { DocumentHead, RequestHandler } from "@qwik.dev/router";
import { Button } from "@seanperez/ui";
import { WIP } from "../../../demo/wip";

export const onGet: RequestHandler = ({ error }) => {
  if (!WIP) throw error(404, "Not found");
};

const BAND = 160;
const RULES = Array.from({ length: BAND / 10 }, (_, i) => i * 10);

type Hit = { kind: "down" | "click"; px: number; at: string };

type Metrics = Record<string, string>;

export default component$(() => {
  const state = useStore<{ hits: Hit[]; metrics: Metrics }>({
    hits: [],
    metrics: {},
  });

  const record = $((kind: Hit["kind"], clientY: number) => {
    const px = Math.round(window.innerHeight - clientY);
    const at = new Date().toLocaleTimeString();
    state.hits = [{ kind, px, at }, ...state.hits].slice(0, 40);
  });

  // Browser-only measuring (viewport sizes and the inset exist only there): when Qwik starts on
  // the page, and on every resize and scroll (the browser's bar showing / hiding).
  const measure$ = $(() => {
    const probe = (css: string) => {
      const el = document.createElement("div");
      el.style.cssText = `position:fixed;inset-inline-start:0;top:0;width:1px;visibility:hidden;pointer-events:none;height:${css}`;
      document.documentElement.appendChild(el);
      const h = el.getBoundingClientRect().height;
      el.remove();
      return `${Math.round(h)}px`;
    };
    state.metrics = {
      innerHeight: `${window.innerHeight}px`,
      "visualViewport.height": `${Math.round(window.visualViewport?.height ?? 0)}px`,
      "screen.height": `${screen.height}px`,
      "env(safe-area-inset-bottom)": probe("env(safe-area-inset-bottom, 0px)"),
      "--safe-tap-bottom": probe("var(--safe-tap-bottom, 0px)"),
      "100svh / 100lvh / 100dvh": `${probe("100svh")} / ${probe("100lvh")} / ${probe("100dvh")}`,
      "display-mode browser": String(
        matchMedia("(display-mode: browser)").matches,
      ),
      "pointer coarse": String(matchMedia("(pointer: coarse)").matches),
    };
  });
  useOnDocument("qinit", measure$);
  useOnWindow(["resize", "scroll"], measure$);

  const lowest = (kind: Hit["kind"]) => {
    const list = state.hits
      .filter((hit) => hit.kind === kind)
      .map((hit) => hit.px);
    return list.length ? `${Math.min(...list)}px` : "none yet";
  };

  return (
    <div class="col-span-full grid w-full gap-4 p-4 pb-[200vh] text-body-medium text-on-surface">
      <h1 class="text-title-large">Tap zone test</h1>
      <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-title-medium">
        <dt class="text-on-surface-variant">Lowest pointerdown</dt>
        <dd>{lowest("down")}</dd>
        <dt class="text-on-surface-variant">Lowest click</dt>
        <dd>{lowest("click")}</dd>
      </dl>
      <p>
        Scroll down a little so the browser's bar shrinks, then tap the striped
        band at the bottom, starting high and moving lower. A tap that does not
        appear in the list below was kept by the browser. Repeat with the bar
        shown. The lowest logged distance is how close a button can sit.
      </p>
      <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {Object.entries(state.metrics).flatMap(([name, value]) => [
          <dt key={`${name}-t`} class="text-on-surface-variant">
            {name}
          </dt>,
          <dd key={`${name}-d`}>{value}</dd>,
        ])}
      </dl>
      <Button
        look="outlined"
        label="Reset"
        onClick$={() => (state.hits = [])}
      />
      <ol class="grid gap-1" aria-label="Taps that reached the page">
        {state.hits.map((hit, i) => (
          <li key={`${hit.at}-${i}`}>
            {hit.at}: {hit.kind} at {hit.px}px from the bottom
          </li>
        ))}
      </ol>

      {/* The band: fixed on the layout viewport's bottom edge, ruled every 10px. */}
      <div
        class="fixed inset-x-0 bottom-0 z-50 touch-manipulation bg-tertiary-container text-on-tertiary-container select-none"
        style={{ height: `${BAND}px` }}
        onPointerDown$={(event) => record("down", event.clientY)}
        onClick$={(event) => record("click", event.clientY)}
      >
        {RULES.map((px) => (
          <div
            key={px}
            class="absolute inset-x-0 border-b border-on-tertiary-container/40 ps-2 text-label-small"
            style={{ bottom: `${px}px` }}
          >
            {px % 20 === 0 ? px : ""}
          </div>
        ))}
      </div>
    </div>
  );
});

export const head: DocumentHead = {
  title: "Tap zone test",
  meta: [{ name: "robots", content: "noindex" }],
};
