import { component$ } from "@qwik.dev/core";
import { routeLoader$, type DocumentHead } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { EmptyState, Layout, List } from "@seanperez/ui";
import { Workspace } from "../../components/workspace";
import { loadLogs } from "../../rover/logs.server";
import { dateTime } from "../../rover/time";

/**
 * Logs (2026-12-02): the vehicle's ArduPilot dataflash logs on the Jetson, newest first
 * (docs/blueos-audit.md item 3). Each opens its summary (track, modes, messages, download).
 * Read-only. SITL writes one per run into the rover repo's `logs/`.
 */
export const useLogs = routeLoader$(async (ev) => {
  await requireAdmin(ev);
  ev.cacheControl({ noStore: true });
  return loadLogs(ev);
});

export const sizeText = (b: number) =>
  b >= 1e9
    ? `${(b / 1e9).toFixed(1)} GB`
    : b >= 1e6
      ? `${(b / 1e6).toFixed(1)} MB`
      : `${Math.max(1, Math.round(b / 1e3))} kB`;


export default component$(() => {
  const logs = useLogs();
  return (
    <Layout.Pane role="primary" bleed aria-labelledby="logs-title">
      <Layout.PaneHeader
        title="Logs"
        titleId="logs-title"
        subtitle={
          logs.value
            ? `${logs.value.length} on the Jetson`
            : "Jetson not answering"
        }
      />
      <Workspace>
        <div class="size-full overflow-y-auto p-[var(--layout-margin,16px)]">
          {logs.value === null ? (
            <EmptyState
              icon="article"
              headline="Jetson not answering"
              description="The logs come from the bridge (repo rover, docker compose up -d). Reload to try again."
              live
            />
          ) : logs.value.length === 0 ? (
            <EmptyState
              icon="article"
              headline="No logs yet"
              description="ArduPilot writes one each time the vehicle runs."
            />
          ) : (
            <List.Root aria-labelledby="logs-title">
              {logs.value.map((l) => (
                <List.Item
                  key={l.name}
                  href={`/logs/${l.name}/`}
                  startIcon="article"
                  headline={l.name}
                  supportingText={`${dateTime(l.mtime)} · ${sizeText(l.size)}${l.active ? " · recording now" : ""}`}
                  endIcon="chevron_right"
                />
              ))}
            </List.Root>
          )}
        </div>
      </Workspace>
    </Layout.Pane>
  );
});

export const head: DocumentHead = {
  title: "Logs · Jetson",
  meta: [{ name: "robots", content: "noindex", key: "robots" }],
};
