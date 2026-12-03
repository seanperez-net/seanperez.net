import { $, component$, useComputed$, useSignal } from "@qwik.dev/core";
import { Button, List, useSnackbar } from "@seanperez/ui";
import { metres, useRover } from "../rover/rover-context";
import { timeOfDay } from "../rover/time";

/**
 * The Rover companion panel (supporting pane, 2026-12-02): status as an M3 list, the safe
 * commands, the robot's messages (newest first). Reads the layout's one poller (`rover/rover-context.ts`).
 * Command results go to the app's snackbar. Arming is not here: it stays on the home LAN.
 */

const GPS_FIX = [
  "No GPS",
  "No fix",
  "2D fix",
  "3D fix",
  "DGPS",
  "RTK float",
  "RTK fixed",
  "Static",
];

export const RoverPanel = component$(() => {
  const { feed, target } = useRover();
  const { showSnackbar$ } = useSnackbar();
  const busy = useSignal("");
  // Read in computeds and JSX, not the component body (rule Q12).
  const state = useComputed$(() =>
    feed.value.kind === "ok" ? feed.value.state : null,
  );
  const fromHome = useComputed$(() => {
    const s = state.value;
    return s?.home && s.lat != null && s.lon != null
      ? metres([s.home.lon, s.home.lat], [s.lon, s.lat])
      : null;
  });
  const targetFromHome = useComputed$(() => {
    const home = state.value?.home;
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
        // The vehicle this panel shows (the followed one), never "whichever is first".
        body: JSON.stringify({ ...body, vehicle: state.value?.id }),
      });
      const out = (await res.json().catch(() => ({
        ok: false,
        detail: `Error ${res.status}`,
      }))) as { ok: boolean; detail: string };
      await showSnackbar$({
        message: `${state.value?.label ?? "Rover"}: ${out.detail}`,
      });
      if (out.ok && body.cmd === "goto") target.value = null;
    } catch {
      await showSnackbar$({ message: "Rover offline" });
    } finally {
      busy.value = "";
    }
  });

  return (
    <div class="grid content-start gap-4">
      {feed.value.kind !== "ok" ? (
        <p class="text-body-medium text-on-surface-variant m-0" role="status">
          {feed.value.kind === "loading"
            ? "Connecting…"
            : feed.value.kind === "not_configured"
              ? "Not set up: ROVER_BRIDGE_URL is not set on this Worker."
              : "Offline: the Jetson or its tunnel is not answering. Checking every second."}
        </p>
      ) : (
        <>
          <List.Root aria-label="Rover status">
            <List.Item
              startIcon="sensors"
              headline={
                state.value?.connected ? "Connected" : "No link to the robot"
              }
              supportingText={
                state.value?.age_s != null
                  ? `Last message ${state.value.age_s} s ago`
                  : undefined
              }
            />
            <List.Item
              startIcon="smart_toy"
              headline={`${state.value?.mode ?? "–"} · ${state.value?.armed ? "Armed" : "Disarmed"}`}
              supportingText="Mode and motors"
            />
            <List.Item
              startIcon="home"
              headline={
                fromHome.value != null
                  ? `${fromHome.value.toFixed(0)} m from home`
                  : "Home not set yet"
              }
              supportingText={
                state.value?.home
                  ? `Home ${state.value.home.lat.toFixed(5)}, ${state.value.home.lon.toFixed(5)} (set by the robot)`
                  : "The robot sets home when it gets a GPS fix"
              }
            />
            <List.Item
              startIcon="directions"
              headline={`${(state.value?.speed ?? 0).toFixed(1)} m/s`}
              supportingText="Speed"
              trailingSupportingText={
                state.value?.battery != null
                  ? `${state.value.battery.toFixed(1)} V`
                  : undefined
              }
            />
            <List.Item
              startIcon="my_location"
              headline={
                state.value?.gps_fix != null
                  ? (GPS_FIX[state.value.gps_fix] ??
                    String(state.value.gps_fix))
                  : "–"
              }
              supportingText={
                state.value?.sats != null
                  ? `${state.value.sats} satellites`
                  : "GPS"
              }
            />
          </List.Root>

          <section aria-labelledby="rover-commands" class="grid gap-2">
            <h3
              id="rover-commands"
              class="text-title-small text-on-surface m-0"
            >
              Commands
            </h3>
            {state.value?.commands ? (
              <>
                <div class="flex flex-wrap gap-2">
                  <Button
                    look="filled"
                    label="Hold"
                    leadingIcon="cancel"
                    isLoading={busy.value === "hold"}
                    disabled={!state.value.connected || !!busy.value}
                    onClick$={() => send({ cmd: "hold" })}
                  />
                  <Button
                    look="tonal"
                    label="Return home"
                    leadingIcon="home"
                    isLoading={busy.value === "rtl"}
                    disabled={!state.value.connected || !!busy.value}
                    onClick$={() => send({ cmd: "rtl" })}
                  />
                  <Button
                    look="outlined"
                    label="Go to point"
                    leadingIcon="pin_drop"
                    isLoading={busy.value === "goto"}
                    disabled={
                      !target.value ||
                      !state.value.armed ||
                      !!busy.value ||
                      (targetFromHome.value ?? Infinity) >
                        state.value.geofence_m
                    }
                    onClick$={() =>
                      target.value &&
                      send({
                        cmd: "goto",
                        lon: target.value[0],
                        lat: target.value[1],
                      })
                    }
                  />
                </div>
                <p class="text-body-small text-on-surface-variant m-0">
                  {!state.value.armed
                    ? "Disarmed: arm it from QGroundControl on the home network to move it."
                    : target.value
                      ? `Point ${targetFromHome.value?.toFixed(0)} m from home (limit ${state.value.geofence_m.toFixed(0)} m).`
                      : `Click the map to pick a point within ${state.value.geofence_m.toFixed(0)} m of home.`}
                </p>
              </>
            ) : (
              <p class="text-body-small text-on-surface-variant m-0">
                Off: ROVER_COMMAND_KEY is not set on the Jetson or on this
                Worker.
              </p>
            )}
          </section>

          <section aria-labelledby="rover-messages" class="grid gap-1">
            <h3
              id="rover-messages"
              class="text-title-small text-on-surface m-0"
            >
              Robot messages
            </h3>
            {state.value?.messages.length ? (
              <List.Root aria-label="Robot messages" padding="none">
                {[...state.value.messages]
                  .sort((a, b) => b.t - a.t)
                  .map((m: { t: number; text: string }) => (
                    <List.Item
                      key={`${m.t}${m.text}`}
                      headline={m.text}
                      supportingText={timeOfDay(m.t)}
                    />
                  ))}
              </List.Root>
            ) : (
              <p class="text-body-small text-on-surface-variant m-0">
                None yet.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
});
