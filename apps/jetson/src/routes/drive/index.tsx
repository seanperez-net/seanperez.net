import { component$, useComputed$ } from "@qwik.dev/core";
import { routeLoader$, type DocumentHead } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { FullscreenButton, Layout } from "@seanperez/ui";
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

const STAGE_ID = "drive-stage";

/**
 * Drive (2026-12-02): the rover's camera filling the pane, with the drive controls over it
 * (`components/drive-pad.tsx`) and a full-screen button for the whole stage (phone in landscape,
 * or a laptop). The override for when the rover's own mission is not what is wanted; the Rover
 * panel's Hold / Return home stay beside it.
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
  return (
    <Layout.Pane role="primary" bleed aria-labelledby="drive-title">
      <h2 id="drive-title" class="sr-only">
        Drive
      </h2>
      <div id={STAGE_ID} class="relative size-full bg-black">
        {cam.value ? (
          <CameraView name={cam.value.name} label={cam.value.label} fill />
        ) : (
          <p class="text-body-medium absolute inset-0 m-0 grid place-items-center text-white">
            No camera on the rover in devices.yaml.
          </p>
        )}
        <div class="text-label-large bg-surface-container-highest/90 text-on-surface absolute top-2 right-14 flex gap-3 rounded-sm px-3 py-1">
          <span>{state.value?.mode ?? "–"}</span>
          <span>{(state.value?.speed ?? 0).toFixed(1)} m/s</span>
          <span>{state.value?.armed ? "Armed" : "Disarmed"}</span>
        </div>
        <div class="absolute top-1 right-1">
          <FullscreenButton targetId={STAGE_ID} look="standard" />
        </div>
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
