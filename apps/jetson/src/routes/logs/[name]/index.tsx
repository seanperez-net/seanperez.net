import { component$, useComputed$, useSignal } from "@qwik.dev/core";
import { routeLoader$, type DocumentHead } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { Button, EmptyState, Layout, List } from "@seanperez/ui";
import { RoverMap, type RoverMapData } from "../../../components/rover-map";
import { Workspace } from "../../../components/workspace";
import { loadLogSummary } from "../../../rover/logs.server";
import { dateTime } from "../../../rover/time";

/**
 * One ArduPilot log (2026-12-02): the track on the map, the run's numbers (start, length,
 * distance, top speed, battery), mode changes, the vehicle's messages and errors, and Download
 * (.BIN for UAV Log Viewer / MAVExplorer / Mission Planner). Read-only; parsed on the Jetson.
 */
export const useLog = routeLoader$(async (ev) => {
  await requireAdmin(ev);
  ev.cacheControl({ noStore: true });
  return loadLogSummary(ev, ev.params.name);
});

const clock = (s: number) => {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};
const length = (s: number) =>
  s >= 3600
    ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`
    : s >= 60
      ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`
      : `${s.toFixed(1)} s`;

export default component$(() => {
  const log = useLog();
  const target = useSignal<[number, number] | null>(null);
  const pickable = useComputed$(() => false);
  // The map takes the live shape: start = "home", end = the rover's dot, no geofence.
  const mapData = useComputed$<RoverMapData | null>(() => {
    const t = log.value?.track ?? [];
    if (!t.length) return null;
    const [lon, lat] = t[t.length - 1];
    return {
      lat,
      lon,
      home: { lon: t[0][0], lat: t[0][1] },
      geofence_m: 0,
      track: t.map(([x, y]) => [x, y, 0] as [number, number, number]),
    };
  });
  const s = log.value;
  const started = s?.start_utc ? dateTime(s.start_utc) : null;

  return (
    <Layout.Pane role="primary" bleed aria-labelledby="log-title">
      <Layout.PaneHeader
        title={s ? `Log ${s.name.replace(".BIN", "")}` : "Log"}
        titleId="log-title"
        subtitle={
          s
            ? `${started ?? "Start time unknown"} · ${length(s.duration_s)}`
            : "Not readable"
        }
        backHref="/logs/"
        backLabel="All logs"
      />
      <Workspace>
        <div class="size-full overflow-y-auto p-[var(--layout-margin,16px)]">
          {!s ? (
            <EmptyState
              icon="article"
              headline="This log could not be read"
              description="The Jetson is not answering, or the file is cut short or not a log."
            />
          ) : (
            <div class="grid gap-6 lg:grid-cols-2">
              <div class="grid content-start gap-3">
                {mapData.value ? (
                  <div class="aspect-square overflow-hidden rounded-md lg:aspect-4/3">
                    <RoverMap
                      data={mapData}
                      target={target}
                      pickable={pickable}
                    />
                  </div>
                ) : (
                  <p class="text-body-medium text-on-surface-variant m-0">
                    No GPS track in this log.
                  </p>
                )}
                <div>
                  <Button
                    type="link"
                    look="tonal"
                    href={`/rover/logs/${s.name}/`}
                    reload
                    label="Download (.BIN)"
                    leadingIcon="download"
                  />
                </div>
              </div>

              <div class="grid content-start gap-6">
                <List.Root aria-label="This run">
                  <List.Item
                    startIcon="schedule"
                    headline={length(s.duration_s)}
                    supportingText={started ? `Started ${started}` : "Length"}
                  />
                  <List.Item
                    startIcon="directions"
                    headline={`${s.distance_m.toFixed(0)} m`}
                    supportingText={`Distance · top speed ${s.max_speed_ms.toFixed(1)} m/s`}
                  />
                  {s.battery && (
                    <List.Item
                      startIcon="sensors"
                      headline={`${s.battery.start.toFixed(1)} V → ${s.battery.end.toFixed(1)} V`}
                      supportingText={`Battery · lowest ${s.battery.min.toFixed(1)} V`}
                    />
                  )}
                  <List.Item
                    startIcon={s.errors.length ? "error" : "check"}
                    headline={
                      s.errors.length
                        ? `${s.errors.length} errors`
                        : "No errors"
                    }
                    supportingText="ArduPilot ERR entries"
                  />
                </List.Root>

                <section aria-labelledby="modes-title" class="grid gap-1">
                  <h2 id="modes-title" class="text-title-medium m-0">
                    Modes
                  </h2>
                  <ol class="text-body-medium m-0 grid list-none gap-1 p-0">
                    {s.modes.map((m, i) => (
                      <li key={i} class="flex gap-3">
                        <span class="text-on-surface-variant w-14 tabular-nums">
                          {clock(m.t)}
                        </span>
                        {m.mode}
                      </li>
                    ))}
                  </ol>
                </section>

                {s.errors.length > 0 && (
                  <section aria-labelledby="errors-title" class="grid gap-1">
                    <h2 id="errors-title" class="text-title-medium m-0">
                      Errors
                    </h2>
                    <ol class="text-body-medium m-0 grid list-none gap-1 p-0">
                      {s.errors.map((e, i) => (
                        <li key={i} class="flex gap-3">
                          <span class="text-on-surface-variant w-14 tabular-nums">
                            {clock(e.t)}
                          </span>
                          Subsystem {e.subsys}, code {e.code}
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                <section aria-labelledby="msgs-title" class="grid gap-1">
                  <h2 id="msgs-title" class="text-title-medium m-0">
                    Messages
                  </h2>
                  <ol class="text-body-medium m-0 grid list-none gap-1 p-0">
                    {s.messages.map((m, i) => (
                      <li key={i} class="flex gap-3">
                        <span class="text-on-surface-variant w-14 shrink-0 tabular-nums">
                          {clock(m.t)}
                        </span>
                        <span class="min-w-0 break-words">{m.text}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            </div>
          )}
        </div>
      </Workspace>
    </Layout.Pane>
  );
});

export const head: DocumentHead = ({ params }) => ({
  title: `Log ${params.name.replace(".BIN", "")} · Jetson`,
  meta: [{ name: "robots", content: "noindex", key: "robots" }],
});
