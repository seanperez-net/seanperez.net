import {
  component$,
  useComputed$,
  useSignal,
  useVisibleTask$,
} from "@qwik.dev/core";
import type { DocumentHead } from "@qwik.dev/router";
import { Card, EmptyState, Layout, List, Progress } from "@seanperez/ui";
import { Workspace } from "../../components/workspace";

/**
 * System (2026-12-02): the Jetson's own health, READ-ONLY (docs/blueos-audit.md items 1 and 2).
 * Gauges (CPU, GPU, memory, disks), temperatures (warned from 80 °C: no heatsink yet), power
 * mode, uptime, and the rover stack's services. Polls `/rover/system/` every 5 s while shown.
 * Nothing here changes the machine: restarts and power stay in a terminal for now.
 */

interface SystemState {
  cpu_pct: number | null;
  gpu_pct: number | null;
  mem: { used: number; total: number };
  load: [number, number, number];
  uptime_s: number;
  temps: { name: string; c: number }[];
  power_mode: string | null;
  disks: { name: string; used: number; total: number }[];
  services: { name: string; state: string; status: string }[] | null;
  services_age_s: number | null;
}

type Feed =
  | { kind: "loading" }
  | { kind: "ok"; state: SystemState }
  | { kind: "offline" | "not_configured" | "bridge_error" };

const POLL_MS = 5000;
/** No heatsink yet (/data/CLAUDE.md): warn early. Xavier throttles far higher. */
const HOT_C = 80;

const gb = (b: number) => `${(b / 1e9).toFixed(1)} GB`;
const uptime = (s: number) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
};

const Gauge = component$<{
  label: string;
  value: number | null;
  detail: string;
}>((props) => (
  <Card.Root variant="filled">
    <Card.Header>
      <Card.Title size="medium">{props.label}</Card.Title>
      <Card.Description>{props.detail}</Card.Description>
    </Card.Header>
    <div class="px-4 pb-4">
      <Progress.Linear
        value={props.value ?? 0}
        max={100}
        aria-label={props.label}
        valueText={props.detail}
      />
    </div>
  </Card.Root>
));

export default component$(() => {
  const feed = useSignal<Feed>({ kind: "loading" });

  // VISIBLE-TASK AUDIT 2026-12-02: KEEP — polls only while this page is shown (stops on leave via cleanup), browser only
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ cleanup }) => {
    const poll = async () => {
      try {
        const res = await fetch("/rover/system/", { cache: "no-store" });
        if (res.ok) {
          feed.value = { kind: "ok", state: (await res.json()) as SystemState };
          return;
        }
        const { error } = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        feed.value = {
          kind:
            error === "not_configured" || error === "bridge_error"
              ? error
              : "offline",
        };
      } catch {
        feed.value = { kind: "offline" };
      }
    };
    void poll();
    const timer = setInterval(() => {
      if (!document.hidden) void poll();
    }, POLL_MS);
    cleanup(() => clearInterval(timer));
  });

  const s = useComputed$(() =>
    feed.value.kind === "ok" ? feed.value.state : null,
  );
  const hottest = useComputed$(() =>
    s.value?.temps.length ? Math.max(...s.value.temps.map((t) => t.c)) : null,
  );
  const subtitle = useComputed$(() => {
    if (!s.value)
      return feed.value.kind === "loading"
        ? "Connecting…"
        : "Jetson not answering";
    return `${s.value.power_mode ?? "Power mode unknown"} · up ${uptime(s.value.uptime_s)}${
      hottest.value != null ? ` · ${hottest.value.toFixed(0)} °C` : ""
    }`;
  });

  return (
    <Layout.Pane role="primary" bleed aria-labelledby="system-title">
      <Layout.PaneHeader
        title="System"
        titleId="system-title"
        subtitle={subtitle.value}
      />
      <Workspace>
        <div class="size-full overflow-y-auto p-[var(--layout-margin,16px)]">
          {!s.value ? (
            feed.value.kind === "loading" ? null : (
              <EmptyState
                icon="computer"
                headline="Jetson not answering"
                description={
                  feed.value.kind === "not_configured"
                    ? "ROVER_BRIDGE_URL is not set."
                    : "The bridge (repo rover, docker compose up -d) is not reachable."
                }
                live
              />
            )
          ) : (
            <div class="grid gap-6">
              <section aria-labelledby="health-title" class="grid gap-3">
                <h2 id="health-title" class="text-title-medium m-0">
                  Health
                </h2>
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <Gauge
                    label="CPU"
                    value={s.value.cpu_pct}
                    detail={`${s.value.cpu_pct ?? "–"} % · load ${s.value.load.map((l) => l.toFixed(2)).join(" ")}`}
                  />
                  <Gauge
                    label="GPU"
                    value={s.value.gpu_pct}
                    detail={`${s.value.gpu_pct ?? "–"} %`}
                  />
                  <Gauge
                    label="Memory"
                    value={(100 * s.value.mem.used) / (s.value.mem.total || 1)}
                    detail={`${gb(s.value.mem.used)} of ${gb(s.value.mem.total)}`}
                  />
                  {s.value.disks.map((d) => (
                    <Gauge
                      key={d.name}
                      label={d.name}
                      value={(100 * d.used) / (d.total || 1)}
                      detail={`${gb(d.total - d.used)} free of ${gb(d.total)}`}
                    />
                  ))}
                </div>
              </section>

              <section aria-labelledby="temps-title" class="grid gap-1">
                <h2 id="temps-title" class="text-title-medium m-0">
                  Temperatures
                </h2>
                <List.Root aria-labelledby="temps-title">
                  {s.value.temps.map((t) => (
                    <List.Item
                      key={t.name}
                      startIcon={t.c >= HOT_C ? "error" : "sensors"}
                      headline={`${t.c.toFixed(1)} °C`}
                      supportingText={
                        t.c >= HOT_C
                          ? `${t.name} · hot (no heatsink yet)`
                          : t.name
                      }
                    />
                  ))}
                </List.Root>
              </section>

              <section aria-labelledby="services-title" class="grid gap-1">
                <h2 id="services-title" class="text-title-medium m-0">
                  Services
                </h2>
                <p class="text-body-small text-on-surface-variant m-0">
                  The rover stack's containers (repo rover, compose). Read-only
                  {s.value.services_age_s != null
                    ? ` · checked ${s.value.services_age_s.toFixed(0)} s ago`
                    : ""}
                  .
                </p>
                {s.value.services === null ? (
                  <p class="text-body-medium m-0">
                    No list yet: start the compose service "status".
                  </p>
                ) : (
                  <List.Root aria-labelledby="services-title">
                    {s.value.services.map((svc) => (
                      <List.Item
                        key={svc.name}
                        startIcon={
                          svc.state === "running"
                            ? "check"
                            : svc.state === "restarting"
                              ? "restart_alt"
                              : "error"
                        }
                        headline={svc.name}
                        supportingText={svc.status}
                      />
                    ))}
                  </List.Root>
                )}
              </section>
            </div>
          )}
        </div>
      </Workspace>
    </Layout.Pane>
  );
});

export const head: DocumentHead = {
  title: "System · Jetson",
  meta: [{ name: "robots", content: "noindex", key: "robots" }],
};
