import { Workspace } from "../../../components/workspace";
import { component$, useComputed$ } from "@qwik.dev/core";
import { useLocation, type DocumentHead } from "@qwik.dev/router";
import { EmptyState, Layout } from "@seanperez/ui";
import { CameraView } from "../../../components/camera-view";
import { useCameras } from "../layout";

/**
 * One camera (2026-12-02): a bleed pane, its `Layout.PaneHeader` (back to the list, full screen
 * of the scaffold where the browser allows it; not on iPhone) and ONE body, the video, filling
 * the body row edge to edge.
 */
export default component$(() => {
  const loc = useLocation();
  const cameras = useCameras();
  const cam = useComputed$(
    () => cameras.value?.find((c) => c.name === loc.params.name) ?? null,
  );
  return (
    <Layout.Pane role="primary" bleed aria-labelledby="camera-title">
      <Layout.PaneHeader
        title={cam.value?.label ?? "Camera"}
        titleId="camera-title"
        backHref="/cameras/"
        backLabel="All cameras"
        fullscreen
      />
      <Workspace>
        {cam.value ? (
          <CameraView name={cam.value.name} label={cam.value.label} fill />
        ) : (
          <div class="grid size-full place-items-center">
            <EmptyState
              icon="videocam"
              headline={
                cameras.value === null ? "Jetson offline" : "No such camera"
              }
              description={
                cameras.value === null
                  ? "Reload to try again."
                  : "It is not in devices.yaml on the Jetson."
              }
            />
          </div>
        )}
      </Workspace>
    </Layout.Pane>
  );
});

export const head: DocumentHead = ({ resolveValue, params }) => {
  const cam = resolveValue(useCameras)?.find((c) => c.name === params.name);
  return {
    title: `${cam?.label ?? "Camera"} · Jetson`,
    meta: [{ name: "robots", content: "noindex", key: "robots" }],
  };
};
