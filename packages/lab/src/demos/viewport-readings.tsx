/**
 * `ViewportReadings`: what the browser says about the screen, live. Moved 2026-11-30 from the
 * top of the site's `/lab/tap-zone/` (apps/web, WIP-only) and widened to all four insets and the
 * media queries. Used by the Viewport demo and, as before, at the top of the Tap zone demo.
 *
 * Browser-only measuring (viewport sizes and the insets exist only there): when the list becomes
 * visible (`qvisible`, which also fires after a client-side navigation, unlike `qinit`), and on
 * every window resize / scroll / orientationchange and visual-viewport resize / scroll (the
 * browser's bar showing or hiding, pinch zoom, the keyboard).
 *
 * The rows are our `List` (rule B1, rows to read: non-interactive, compact density).
 */
import { $, component$, useOn, useOnWindow, useStore } from "@qwik.dev/core";
import { List } from "@seanperez/ui";

type Reading = { name: string; value: string };

/** The one of `values` whose `(<feature>: <value>)` matches, else "none". */
const whichMatches = (feature: string, values: string[]) =>
  values.find((value) => matchMedia(`(${feature}: ${value})`).matches) ??
  "none";

export const ViewportReadings = component$<{ "aria-label"?: string }>(
  (props) => {
    const state = useStore<{ readings: Reading[]; bound: boolean }>({
      readings: [],
      bound: false,
    });

    const measure$ = $(() => {
      // The height a CSS length resolves to, measured on a hidden fixed probe.
      const probe = (css: string) => {
        const el = document.createElement("div");
        el.style.cssText = `position:fixed;inset-inline-start:0;top:0;width:1px;visibility:hidden;pointer-events:none;height:${css}`;
        document.documentElement.appendChild(el);
        const h = el.getBoundingClientRect().height;
        el.remove();
        return `${Math.round(h)}px`;
      };
      const vv = window.visualViewport;
      const inset = (side: string) =>
        probe(`env(safe-area-inset-${side}, 0px)`);
      state.readings = [
        {
          name: "innerWidth x innerHeight",
          value: `${window.innerWidth} x ${window.innerHeight}px`,
        },
        {
          name: "visualViewport width x height",
          value: vv
            ? `${Math.round(vv.width)} x ${Math.round(vv.height)}px`
            : "not supported",
        },
        {
          name: "visualViewport offsetTop / scale",
          value: vv ? `${Math.round(vv.offsetTop)}px / ${vv.scale}` : "-",
        },
        {
          name: "screen width x height",
          value: `${screen.width} x ${screen.height}px`,
        },
        { name: "devicePixelRatio", value: String(window.devicePixelRatio) },
        {
          name: "safe-area-inset top / right / bottom / left",
          value: ["top", "right", "bottom", "left"].map(inset).join(" / "),
        },
        {
          name: "--safe-tap-bottom",
          value: probe("var(--safe-tap-bottom, 0px)"),
        },
        {
          name: "100svh / 100lvh / 100dvh",
          value: `${probe("100svh")} / ${probe("100lvh")} / ${probe("100dvh")}`,
        },
        {
          name: "display-mode",
          value: whichMatches("display-mode", [
            "fullscreen",
            "standalone",
            "minimal-ui",
            "browser",
          ]),
        },
        {
          name: "pointer / any-pointer",
          value: `${whichMatches("pointer", ["coarse", "fine", "none"])} / ${whichMatches("any-pointer", ["coarse", "fine", "none"])}`,
        },
        {
          name: "hover / any-hover",
          value: `${whichMatches("hover", ["hover", "none"])} / ${whichMatches("any-hover", ["hover", "none"])}`,
        },
        {
          name: "orientation",
          value: `${whichMatches("orientation", ["portrait", "landscape"])} (${screen.orientation?.type ?? "-"})`,
        },
      ];
    });

    // The visual viewport is not the window: its events are its own. Bound once, from the
    // first measure (no Qwik hook listens on `window.visualViewport`).
    const start$ = $(() => {
      measure$();
      if (state.bound || !window.visualViewport) return;
      state.bound = true;
      window.visualViewport.addEventListener("resize", () => measure$());
      window.visualViewport.addEventListener("scroll", () => measure$());
    });

    useOn("qvisible", start$);
    useOnWindow(["resize", "scroll", "orientationchange"], measure$);

    // A DOM element as the root: `useOn` attaches to the component's own element.
    return (
      <div>
        <List.Root
          density="compact"
          padding="none"
          aria-label={props["aria-label"] ?? "Viewport readings"}
        >
          {state.readings.map((reading) => (
            <List.Item
              key={reading.name}
              headline={reading.name}
              trailingSupportingText={reading.value}
            />
          ))}
        </List.Root>
      </div>
    );
  },
);
