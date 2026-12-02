import { component$, useComputed$ } from "@qwik.dev/core";
import type { DocumentHead } from "@qwik.dev/router";
import { EmptyState, Layout } from "@seanperez/ui";
import { RoverMap } from "../../components/rover-map";
import { useRover } from "../../rover/rover-context";

/**
 * The map (2026-12-02, was `/rover/`), built like apps/web's Maps: the map fills the primary pane (`bleed`);
 * status, the safe commands and the robot's messages are the Rover panel in the supporting pane
 * (`routes/layout.tsx`, `components/rover-panel.tsx`). Its title is in the page's heading for
 * screen readers; the pane has no visible header (as Maps). Spec: repo `rover`,
 * `docs/specs/cloud-dashboard.md`.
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
  return (
    <Layout.Pane role="primary" bleed aria-labelledby="map-title">
      <h2 id="map-title" class="sr-only">
        Map
      </h2>
      {feed.value.kind === "offline" || feed.value.kind === "not_configured" ? (
        <div class="grid h-full place-items-center">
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
    </Layout.Pane>
  );
});

export const head: DocumentHead = {
  title: "Map · Jetson",
  meta: [{ name: "robots", content: "noindex", key: "robots" }],
};
