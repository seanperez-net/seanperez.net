import { component$, useComputed$ } from "@qwik.dev/core";
import { useLocation, type DocumentHead } from "@qwik.dev/router";
import { EmptyState, Layout } from "@seanperez/ui";
import { CameraView } from "../../../components/camera-view";
import { useCameras } from "../layout";

/**
 * One camera, as large as the pane allows (2026-12-02). The header's `fullscreen` puts the whole
 * pane (header + video) in full screen where the browser allows it (`Layout.PaneHeader`; not on
 * iPhone, where the pane already fills the width). Back goes to the list.
 */
export default component$(() => {
  const loc = useLocation();
  const cameras = useCameras();
  const cam = useComputed$(
    () => cameras.value?.find((c) => c.name === loc.params.name) ?? null,
  );
  return (
    <Layout.Pane role="primary" aria-labelledby="camera-title">
      <Layout.PaneHeader
        title={cam.value?.label ?? "Camera"}
        titleId="camera-title"
        backHref="/cameras/"
        backLabel="All cameras"
        fullscreen
      />
      {cam.value ? (
        <div class="min-h-0 flex-1">
          <CameraView name={cam.value.name} label={cam.value.label} fill />
        </div>
      ) : (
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
      )}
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
