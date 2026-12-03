import { $, component$, useComputed$, useSignal } from "@qwik.dev/core";
import { Button, useSnackbar } from "@seanperez/ui";
import type { DeviceNode } from "../rover/nodes";
import { metres, useRover } from "../rover/rover-context";

/**
 * A vehicle's safe commands (Hold, Return home, Go to point), at the top of its group in the
 * Devices list. Always sent to THIS vehicle (`vehicle: id`). Arming is not here: it stays on the
 * home LAN (QGroundControl). Results go to the app's snackbar.
 */
export const VehicleCommands = component$<{ node: DeviceNode }>(({ node }) => {
  const { target } = useRover();
  const { showSnackbar$ } = useSnackbar();
  const busy = useSignal("");
  const v = useComputed$(() =>
    node.status.type === "vehicle" ? node.status : null,
  );
  const targetFromHome = useComputed$(() => {
    const home = v.value?.home;
    return target.value && home
      ? metres([home.lon, home.lat], target.value)
      : null;
  });

  const send = $(async (body: Record<string, unknown>) => {
    busy.value = String(body.cmd);
    try {
      const res = await fetch("/rover/command/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, vehicle: node.id }),
      });
      const out = (await res.json().catch(() => ({
        ok: false,
        detail: `Error ${res.status}`,
      }))) as { ok: boolean; detail: string };
      await showSnackbar$({ message: `${node.name}: ${out.detail}` });
      if (out.ok && body.cmd === "goto") target.value = null;
    } catch {
      await showSnackbar$({ message: `${node.name}: offline` });
    } finally {
      busy.value = "";
    }
  });

  if (!node.capabilities.includes("hold"))
    return (
      <p class="text-body-small text-on-surface-variant m-0">
        Commands off: ROVER_COMMAND_KEY is not set on the Jetson or on this
        Worker.
      </p>
    );

  return (
    <div class="grid gap-2">
      <div class="flex flex-wrap gap-2">
        <Button
          look="filled"
          label="Hold"
          leadingIcon="cancel"
          isLoading={busy.value === "hold"}
          disabled={!node.online || !!busy.value}
          onClick$={() => send({ cmd: "hold" })}
        />
        <Button
          look="tonal"
          label="Return home"
          leadingIcon="home"
          isLoading={busy.value === "rtl"}
          disabled={!node.online || !!busy.value}
          onClick$={() => send({ cmd: "rtl" })}
        />
        <Button
          look="outlined"
          label="Go to point"
          leadingIcon="pin_drop"
          isLoading={busy.value === "goto"}
          disabled={
            !target.value ||
            !v.value?.armed ||
            !!busy.value ||
            (targetFromHome.value ?? Infinity) > (v.value.geofence_m ?? 0)
          }
          onClick$={() =>
            target.value &&
            send({ cmd: "goto", lon: target.value[0], lat: target.value[1] })
          }
        />
      </div>
      <p class="text-body-small text-on-surface-variant m-0">
        {!v.value?.armed
          ? "Disarmed: arm it from QGroundControl on the home network to move it."
          : target.value
            ? `Point ${targetFromHome.value?.toFixed(0)} m from home (limit ${v.value.geofence_m.toFixed(0)} m).`
            : `Click the map to pick a point within ${v.value.geofence_m.toFixed(0)} m of home.`}
      </p>
    </div>
  );
});
