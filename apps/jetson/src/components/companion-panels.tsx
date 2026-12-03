import { component$, useComputed$ } from "@qwik.dev/core";
import { Button } from "@seanperez/ui";
import { useRover } from "../rover/rover-context";
import { CameraView } from "./camera-view";
import { RoverMap } from "./rover-map";

/**
 * Companion panels for the supporting pane (2026-12-02): the map and the rover's camera beside
 * whatever the primary pane shows, as QGroundControl keeps map and video one tap apart (its Fly
 * View's picture-in-picture). Each is offered only on routes that do not already show it
 * (`routes/layout.tsx`). Same data as the full views (the layout's one poller), one link to open
 * the full view.
 */

export const MapPanel = component$(() => {
  const { feed, target } = useRover();
  const data = useComputed$(() =>
    feed.value.kind === "ok" ? feed.value.state : null,
  );
  // Picking a "Go to" point stays on the full map (bigger target, the Rover panel's button).
  const pickable = useComputed$(() => false);
  return (
    <div class="grid gap-3">
      <div class="aspect-square w-full overflow-hidden rounded-md">
        <RoverMap data={data} target={target} pickable={pickable} devices />
      </div>
      <Button
        type="link"
        look="tonal"
        label="Open the map"
        leadingIcon="open_in_full"
        href="/map/"
      />
    </div>
  );
});

export const CameraPanel = component$<{ name: string; label: string }>(
  ({ name, label }) => (
    <div class="grid gap-3">
      <CameraView name={name} label={label} />
      <Button
        type="link"
        look="tonal"
        label="Open the camera"
        leadingIcon="open_in_full"
        href={`/cameras/${name}/`}
      />
    </div>
  ),
);
