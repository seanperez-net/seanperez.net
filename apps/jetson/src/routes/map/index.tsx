import { Workspace } from "../../components/workspace";
import { component$, useComputed$ } from "@qwik.dev/core";
import type { DocumentHead } from "@qwik.dev/router";
import { EmptyState, Layout } from "@seanperez/ui";
import { RoverMap } from "../../components/rover-map";
import { metres, useRover } from "../../rover/rover-context";

/**
 * The map (2026-12-02): a bleed pane (layout.md "bleed") with its `Layout.PaneHeader` in the
 * title row of the pane's ruler grid and ONE body, the map, filling the body row edge to edge.
 * The header's full screen takes the scaffold (the Rover panel stays beside it). Status, the safe
 * commands and messages are the Rover companion (`routes/layout.tsx`).
 */
export default component$(() => {
  const { feed, target } = useRover();
  // Read in computeds, not the component body (rule Q12).
  const data = useComputed$(() =>
    feed.value.kind === "ok" ? feed.value.state : null,
  );
  // A click picks a "Go to" point only when one could be accepted.
  const pickable = useComputed$(
    () => !!data.value?.commands && !!data.value.armed,
  );
  // From the robot's own data: its mode and how far it is from the home IT reports.
  const subtitle = useComputed$(() => {
    const s = data.value;
    if (feed.value.kind === "loading") return "Connecting…";
    if (!s) return "Rover offline";
    const far =
      s.home && s.lat != null && s.lon != null
        ? ` · ${metres([s.home.lon, s.home.lat], [s.lon, s.lat]).toFixed(0)} m from home`
        : "";
    return `Rover ${s.mode ?? "–"}${far}`;
  });
  return (
    <Layout.Pane role="primary" bleed aria-labelledby="map-title">
      <Layout.PaneHeader
        title="Map"
        titleId="map-title"
        subtitle={subtitle.value}
        fullscreen
      />
      <Workspace>
        {feed.value.kind === "offline" ||
        feed.value.kind === "not_configured" ? (
          <div class="grid size-full place-items-center">
            <EmptyState
              icon="location_off"
              headline="Rover offline"
              description="No data from the Jetson. The Rover panel says why."
              live
            />
          </div>
        ) : (
          <RoverMap data={data} target={target} pickable={pickable} />
        )}
      </Workspace>
    </Layout.Pane>
  );
});

export const head: DocumentHead = {
  title: "Map · Jetson",
  meta: [{ name: "robots", content: "noindex", key: "robots" }],
};
