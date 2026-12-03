import { component$, useComputed$, useSignal, useTask$ } from "@qwik.dev/core";
import { List } from "@seanperez/ui";
import { NODE_KINDS, nodeLine, type DeviceNode } from "../rover/nodes";
import { metres, useRover } from "../rover/rover-context";
import { timeOfDay } from "../rover/time";
import { CameraView } from "./camera-view";
import { VehicleCommands } from "./vehicle-commands";

/**
 * The Devices companion (2026-12-03, owner: "just Devices, which is Jetson and Rover, and they have
 * their own sub nodes"). ONE list of expandable devices; each opens to its own sub-nodes:
 * - Jetson: CPU, GPU, temperature, power mode, a link to System.
 * - A vehicle: its commands first, then its parts (link, mode, home, speed, battery, GPS), the
 *   cameras riding on it (each opens to its video), its messages.
 * Like Home Assistant's device (its readings under its name) and QGroundControl / Mission Planner
 * (what you see belongs to the vehicle you opened). A device picked on the map opens here; opening
 * a vehicle makes it the followed one (its full state, messages and Drive).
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

export const DevicesPanel = component$(() => {
  const { nodes, selected, vehicle, feed } = useRover();
  const all = useComputed$(() => nodes.value?.nodes ?? []);
  // Top level: the Jetson and every vehicle; cameras sit under the vehicle they ride on.
  const top = useComputed$(() =>
    all.value.filter(
      (n) =>
        n.kind === "host" ||
        n.status.type === "vehicle" ||
        !all.value.some((p) => p.id === n.parent),
    ),
  );
  const followed = useComputed$(() =>
    feed.value.kind === "ok" ? feed.value.state : null,
  );
  const openGroups = useSignal<string[]>([]);

  // A device picked on the map: open it (a camera: its vehicle and itself).
  useTask$(({ track }) => {
    const id = track(() => selected.value);
    if (!id) return;
    const n = all.value.find((x) => x.id === id);
    const ids = [id, ...(n?.parent ? [n.parent] : [])];
    openGroups.value = [...new Set([...openGroups.value, ...ids])];
  });
  // The last vehicle opened becomes the followed one.
  useTask$(({ track }) => {
    const open = track(() => openGroups.value);
    const last = [...open]
      .reverse()
      .find(
        (id) => all.value.find((n) => n.id === id)?.status.type === "vehicle",
      );
    if (last && last !== vehicle.value) vehicle.value = last;
  });

  const children = (n: DeviceNode) =>
    all.value.filter((c) => c.parent === n.id && c.status.type !== "vehicle");

  // Signals read in JSX, never the component body (it does not re-run: rule Q12).
  return all.value.length === 0 ? (
    <p class="text-body-medium text-on-surface-variant m-0" role="status">
      {feed.value.kind === "not_configured"
        ? "Not set up: ROVER_BRIDGE_URL is not set on this Worker."
        : feed.value.kind === "loading"
          ? "Looking for devices…"
          : "Offline: the Jetson or its tunnel is not answering. Checking every second."}
    </p>
  ) : (
    <List.Root aria-label="Devices" bind:openGroups={openGroups}>
      {top.value.map((n) => (
        <List.Group key={n.id} value={n.id}>
          <List.GroupHeader
            label={n.name}
            startIcon={NODE_KINDS[n.kind].icon}
            supportingText={nodeLine(n)}
          />
          <List.GroupContent>
            {n.status.type === "host" ? (
              <>
                <List.Item
                  startIcon="computer"
                  headline={`${n.status.cpu_pct ?? "–"} %`}
                  supportingText="CPU"
                />
                <List.Item
                  startIcon="deployed_code"
                  headline={`${n.status.gpu_pct ?? "–"} %`}
                  supportingText="GPU"
                />
                <List.Item
                  startIcon="sensors"
                  headline={
                    n.status.temp_c != null
                      ? `${n.status.temp_c.toFixed(0)} °C`
                      : "–"
                  }
                  supportingText="Temperature (hottest sensor)"
                />
                <List.Item
                  startIcon="settings"
                  headline={n.status.power_mode ?? "–"}
                  supportingText="Power mode"
                />
                <List.Item
                  startIcon="open_in_full"
                  headline="Open System"
                  supportingText="Memory, disks, services"
                  href="/system/"
                />
              </>
            ) : n.status.type === "vehicle" ? (
              <>
                <li class="list-none px-4 py-2">
                  <VehicleCommands node={n} />
                </li>
                <List.Item
                  startIcon="sensors"
                  headline={n.online ? "Connected" : "No link"}
                  supportingText={
                    followed.value?.id === n.id && followed.value.age_s != null
                      ? `Last message ${followed.value.age_s} s ago`
                      : "Link"
                  }
                />
                <List.Item
                  startIcon="smart_toy"
                  headline={`${n.status.mode ?? "–"} · ${n.status.armed ? "Armed" : "Disarmed"}`}
                  supportingText="Mode and motors"
                />
                <List.Item
                  startIcon="home"
                  headline={
                    n.status.home && n.lngLat
                      ? `${metres([n.status.home.lon, n.status.home.lat], n.lngLat).toFixed(0)} m from home`
                      : "Home not set yet"
                  }
                  supportingText={
                    n.status.home
                      ? `Home ${n.status.home.lat.toFixed(5)}, ${n.status.home.lon.toFixed(5)}`
                      : "Set by the robot at its first GPS fix"
                  }
                />
                <List.Item
                  startIcon="directions"
                  headline={`${(n.speed ?? 0).toFixed(1)} m/s`}
                  supportingText="Speed"
                />
                <List.Item
                  startIcon="sensors"
                  headline={
                    n.status.battery_v != null
                      ? `${n.status.battery_v.toFixed(1)} V`
                      : "–"
                  }
                  supportingText="Battery"
                />
                <List.Item
                  startIcon="my_location"
                  headline={
                    n.status.gps_fix != null
                      ? (GPS_FIX[n.status.gps_fix] ?? String(n.status.gps_fix))
                      : "–"
                  }
                  supportingText={
                    n.status.sats != null
                      ? `GPS · ${n.status.sats} satellites`
                      : "GPS"
                  }
                />
                {children(n).map((c) => (
                  <List.Group key={c.id} value={c.id} open={false}>
                    <List.GroupHeader
                      label={c.name}
                      startIcon={NODE_KINDS[c.kind].icon}
                      supportingText={nodeLine(c)}
                    />
                    <List.GroupContent>
                      {c.status.type === "camera" && (
                        <li class="list-none px-4 py-2">
                          <CameraView name={c.id} label={c.name} />
                        </li>
                      )}
                      <List.Item
                        startIcon="open_in_full"
                        headline="Open the camera"
                        href={`/cameras/${c.id}/`}
                      />
                    </List.GroupContent>
                  </List.Group>
                ))}
                {followed.value?.id === n.id && (
                  <List.Group value={`${n.id}:messages`} open={false}>
                    <List.GroupHeader
                      label="Messages"
                      startIcon="chat"
                      supportingText={
                        followed.value.messages.length
                          ? `${followed.value.messages.length} from the robot`
                          : "None yet"
                      }
                    />
                    <List.GroupContent>
                      {[...followed.value.messages]
                        .sort((a, b) => b.t - a.t)
                        .map((m) => (
                          <List.Item
                            key={`${m.t}${m.text}`}
                            headline={m.text}
                            supportingText={timeOfDay(m.t)}
                          />
                        ))}
                    </List.GroupContent>
                  </List.Group>
                )}
              </>
            ) : (
              n.status.type === "camera" && (
                <li class="list-none px-4 py-2">
                  <CameraView name={n.id} label={n.name} />
                </li>
              )
            )}
          </List.GroupContent>
        </List.Group>
      ))}
    </List.Root>
  );
});
