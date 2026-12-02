import { component$, useComputed$ } from "@qwik.dev/core";
import { routeLoader$, type DocumentHead } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { Layout } from "@seanperez/ui";
import { CameraView } from "../../components/camera-view";
import { DrivePad } from "../../components/drive-pad";
import { loadCameras } from "../../rover/cameras.server";
import { useRover } from "../../rover/rover-context";

/** The rover's own camera (the first one riding on it), from `devices.yaml`. */
export const useRoverCamera = routeLoader$(async (ev) => {
  await requireAdmin(ev);
  ev.cacheControl({ noStore: true });
  const cams = await loadCameras(ev);
  return cams?.find((c) => c.vehicle === "rover") ?? null;
});

/**
 * Drive (2026-12-02): a bleed pane, its `Layout.PaneHeader` (mode / speed / armed as the
 * subtitle, full screen of the scaffold) and ONE body: the rover's camera with the drive controls
 * over it (`components/drive-pad.tsx`). The override for when the rover's own mission is not what
 * is wanted; the Rover panel's Hold / Return home stay beside it, in full screen too.
 */
export default component$(() => {
  const cam = useRoverCamera();
  const { feed } = useRover();
  const state = useComputed$(() =>
    feed.value.kind === "ok" ? feed.value.state : null,
  );
  const blocked = useComputed$(() => {
    const s = state.value;
    if (feed.value.kind === "loading") return "Connecting…";
    if (!s) return "Rover offline.";
    if (!s.commands) return "Driving is off: ROVER_COMMAND_KEY is not set.";
    if (!s.connected) return "No link to the robot.";
    if (!s.armed)
      return "Disarmed: arm it from QGroundControl on the home network to drive.";
    return null;
  });
  const maxSpeed = useComputed$(() => state.value?.drive_max_ms ?? 1);
  const subtitle = useComputed$(() =>
    state.value
      ? `${state.value.mode ?? "–"} · ${(state.value.speed ?? 0).toFixed(1)} m/s · ${state.value.armed ? "Armed" : "Disarmed"}`
      : feed.value.kind === "loading"
        ? "Connecting…"
        : "Rover offline",
  );
  return (
    <Layout.Pane role="primary" bleed aria-labelledby="drive-title">
      <Layout.PaneHeader
        title="Drive"
        titleId="drive-title"
        subtitle={subtitle.value}
        fullscreen
      />
      <div class="relative bg-black">
        {cam.value ? (
          <CameraView name={cam.value.name} label={cam.value.label} fill />
        ) : (
          <p class="text-body-medium absolute inset-0 m-0 grid place-items-center text-white">
            No camera on the rover in devices.yaml.
          </p>
        )}
        <div class="absolute inset-x-3 bottom-3">
          <DrivePad blocked={blocked} maxSpeed={maxSpeed} />
        </div>
      </div>
    </Layout.Pane>
  );
});

export const head: DocumentHead = {
  title: "Drive · Jetson",
  meta: [{ name: "robots", content: "noindex", key: "robots" }],
};
