/**
 * `TapZone`: measures, on a real phone, how close to the bottom edge a tap still reaches the
 * page (owner 2026-11-29: "build the test page"). Safari takes taps near the bottom edge to show
 * its own toolbar (WebKit bug 194235); no document gives the height of that zone on iOS 26, so
 * `--safe-tap-bottom` (40px floor, controls at 56px; `@seanperez/ui` global.css) was a margin
 * until this page measured it. Owner, 2026-11-30, Safari: lowest tap 12px with the bar small,
 * 48px with it full. Research and results: `.claude/notes/browser-bottom-bar-2026-11-29.md`.
 *
 * Moved 2026-11-30 from the site's WIP-only `/lab/tap-zone/` (apps/web) into this package, same
 * behaviour and numbers.
 *
 * How: a fixed band 160px tall on the bottom edge, ruled every 10px. Every pointerdown / click
 * that REACHES the page is logged with its distance from the bottom of the layout viewport; a tap
 * the browser keeps for itself never arrives, so the lowest logged distance is the answer.
 *
 * The band is a measuring surface, not a control: plain elements (no library component has this
 * shape, rule U7). Reset is our `Button`, the readings and the log are our `List`.
 */
import { $, component$, useStore } from "@qwik.dev/core";
import { Button, List } from "@seanperez/ui";
import { ViewportReadings } from "./viewport-readings";

const BAND = 160;
const RULES = Array.from({ length: BAND / 10 }, (_, i) => i * 10);

type Hit = { kind: "down" | "click"; px: number; at: string };

export const TapZone = component$(() => {
  const state = useStore<{ hits: Hit[] }>({ hits: [] });

  const record = $((kind: Hit["kind"], clientY: number) => {
    const px = Math.round(window.innerHeight - clientY);
    const at = new Date().toLocaleTimeString();
    state.hits = [{ kind, px, at }, ...state.hits].slice(0, 40);
  });

  const lowest = (kind: Hit["kind"]) => {
    const list = state.hits
      .filter((hit) => hit.kind === kind)
      .map((hit) => hit.px);
    return list.length ? `${Math.min(...list)}px` : "none yet";
  };

  return (
    <div class="text-body-medium text-on-surface grid content-start gap-4 pb-50">
      <List.Root padding="none" aria-label="Lowest taps">
        <List.Item
          headline="Lowest pointerdown"
          trailingSupportingText={lowest("down")}
        />
        <List.Item
          headline="Lowest click"
          trailingSupportingText={lowest("click")}
        />
      </List.Root>
      <p>
        Scroll down a little so the browser's bar shrinks, then tap the striped
        band at the bottom, starting high and moving lower. A tap that does not
        appear in the list below was kept by the browser. Repeat with the bar
        shown. The lowest logged distance is how close a button can sit.
      </p>
      <ViewportReadings />
      <Button
        look="outlined"
        label="Reset"
        onClick$={() => (state.hits = [])}
      />
      <List.Root
        density="compact"
        padding="none"
        aria-label="Taps that reached the page"
      >
        {state.hits.map((hit, i) => (
          <List.Item
            key={`${hit.at}-${i}`}
            headline={`${hit.kind} at ${hit.px}px from the bottom`}
            trailingSupportingText={hit.at}
          />
        ))}
      </List.Root>

      {/* The band: fixed on the layout viewport's bottom edge, ruled every 10px. */}
      <div
        data-tap-band
        class="bg-tertiary-container text-on-tertiary-container fixed inset-x-0 bottom-0 z-50 touch-manipulation select-none"
        style={{ height: `${BAND}px` }}
        onPointerDown$={(event) => record("down", event.clientY)}
        onClick$={(event) => record("click", event.clientY)}
      >
        {RULES.map((px) => (
          <div
            key={px}
            class="border-on-tertiary-container/40 text-label-small absolute inset-x-0 border-b ps-2"
            style={{ bottom: `${px}px` }}
          >
            {px % 20 === 0 ? px : ""}
          </div>
        ))}
      </div>
    </div>
  );
});
