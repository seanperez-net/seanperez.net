import { component$ } from "@qwik.dev/core";
import type { DocumentHead } from "@qwik.dev/router";
import { Card, EmptyState, Layout } from "@seanperez/ui";
import { CameraView } from "../../components/camera-view";
import { Workspace } from "../../components/workspace";
import { useCameras } from "./layout";

/**
 * Every camera, live (2026-12-02): the rover's own and, as they are added to `devices.yaml`, the
 * property's (Pi cameras, IP cameras, later Ring). A tile opens the camera on its own page (full
 * screen there). Like every view, a bleed pane whose ONE body is the `Workspace` (bottom panel with
 * Messages / Terminal); the list scrolls inside the view with the pane's usual margin. Spec: repo `rover`, `docs/specs/vehicle-architecture.md`.
 */
export default component$(() => {
  const cameras = useCameras();
  return (
    <Layout.Pane role="primary" bleed aria-labelledby="cameras-title">
      <Layout.PaneHeader title="Cameras" titleId="cameras-title" />
      <Workspace>
        <div class="size-full overflow-y-auto p-[var(--layout-margin,16px)]">
          {cameras.value === null ? (
            <EmptyState
              icon="location_off"
              headline="Jetson offline"
              description="The camera list comes from the Jetson, which is not answering. Reload to try again."
              live
            />
          ) : cameras.value.length === 0 ? (
            <EmptyState
              icon="videocam"
              headline="No cameras yet"
              description="Add them to devices.yaml on the Jetson."
            />
          ) : (
            <ul class="m-0 grid list-none grid-cols-1 gap-4 p-0 lg:grid-cols-2">
              {cameras.value.map((cam) => (
                <li key={cam.name}>
                  <Card.Root
                    as="link"
                    href={`/cameras/${cam.name}/`}
                    variant="filled"
                    aria-labelledby={`cam-${cam.name}`}
                  >
                    <Card.Media>
                      <CameraView name={cam.name} label={cam.label} />
                    </Card.Media>
                    <Card.Header>
                      <Card.Title id={`cam-${cam.name}`} size="medium">
                        {cam.label}
                      </Card.Title>
                      {(cam.sees || cam.vehicle) && (
                        <Card.Description>
                          {cam.sees ?? `On the ${cam.vehicle}`}
                        </Card.Description>
                      )}
                    </Card.Header>
                  </Card.Root>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Workspace>
    </Layout.Pane>
  );
});

export const head: DocumentHead = {
  title: "Cameras · Jetson",
  meta: [{ name: "robots", content: "noindex", key: "robots" }],
};
