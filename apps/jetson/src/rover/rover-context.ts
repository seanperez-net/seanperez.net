import {
  $,
  createContextId,
  useContext,
  useContextProvider,
  useOnDocument,
  useSignal,
  useTask$,
  type Signal,
} from "@qwik.dev/core";
import { isBrowser } from "@qwik.dev/core/build";
import type { NodesMessage } from "./nodes";

/**
 * The devices' live state, ONE poller for the app (2026-12-02; many devices 2026-12-03): the root
 * layout provides it; the map and the Devices panel read it. Every second while the tab is visible:
 * `/rover/nodes/` (every device, `rover/nodes.ts`) and `/rover/state/?vehicle=` (the FOLLOWED
 * vehicle's full state: track, home, messages). This Worker -> tunnel -> the Jetson's bridge.py.
 */

/** bridge.py's `/api/state`, plus `commands` (this Worker can send them). */
export interface RoverState {
  /** The vehicle's node id (devices.yaml name), label and MAVLink system id. */
  id: string;
  label: string;
  sysid: number;
  connected: boolean;
  armed: boolean | null;
  mode: string | null;
  lat: number | null;
  lon: number | null;
  heading: number | null;
  speed: number | null;
  battery: number | null;
  gps_fix: number | null;
  sats: number | null;
  /** The home the robot itself reports (MAVLink HOME_POSITION), not a place we assume. */
  home: { lat: number; lon: number } | null;
  geofence_m: number;
  age_s: number | null;
  commands: boolean;
  /** Manual driving is on (a driver's frames are arriving at the bridge). */
  driving: boolean;
  /** The bridge's drive speed cap, m/s (v = 1 is this). */
  drive_max_ms: number;
  messages: { t: number; text: string }[];
  /** [lon, lat, speed], one point per 0.3 m moved. */
  track: [number, number, number][];
}

export type RoverFeed =
  | { kind: "loading" }
  | { kind: "ok"; state: RoverState }
  | { kind: "offline" | "not_configured" | "bridge_error" };

export interface RoverContext {
  feed: Signal<RoverFeed>;
  /** The point picked on the map for "Go to" ([lon, lat]), or null. */
  target: Signal<[number, number] | null>;
  /** Every device (null until the first answer). */
  nodes: Signal<NodesMessage | null>;
  /** The device picked on the map or in the Devices panel (any kind); null = the first vehicle. */
  selected: Signal<string | null>;
  /** The vehicle `feed` follows and commands / Drive act on; null = the bridge's first vehicle. */
  vehicle: Signal<string | null>;
}

const roverContextId = createContextId<RoverContext>("jetson-rover");

const POLL_MS = 1000;

/** Metres between two [lon, lat] points (equirectangular; yard scale). */
export function metres(a: [number, number], b: [number, number]) {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  const r = Math.PI / 180;
  return 6371000 * Math.hypot((b[1] - a[1]) * r, (b[0] - a[0]) * r * k);
}

/** In the root layout: start the poller and provide the context. */
export function useRoverProvider() {
  const feed = useSignal<RoverFeed>({ kind: "loading" });
  const target = useSignal<[number, number] | null>(null);
  const nodes = useSignal<NodesMessage | null>(null);
  const selected = useSignal<string | null>(null);
  const vehicle = useSignal<string | null>(null);
  useContextProvider(roverContextId, {
    feed,
    target,
    nodes,
    selected,
    vehicle,
  });

  const pollNodes = $(async () => {
    const res = await fetch("/rover/nodes/", { cache: "no-store" }).catch(
      () => null,
    );
    if (res?.ok) nodes.value = (await res.json()) as NodesMessage;
  });

  const poll = $(async () => {
    try {
      void pollNodes();
      const q = vehicle.value
        ? `?vehicle=${encodeURIComponent(vehicle.value)}`
        : "";
      const res = await fetch(`/rover/state/${q}`, { cache: "no-store" });
      if (res.ok) {
        feed.value = { kind: "ok", state: (await res.json()) as RoverState };
        return;
      }
      // `/rover/state/`'s error kinds; anything else (the Access gate's 403) reads as offline.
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
  });
  const start = $(() => {
    void poll();
    // A hidden tab does not poll (as apps/web's live nodes close their socket while hidden).
    setInterval(() => {
      if (!document.hidden) void poll();
    }, POLL_MS);
  });
  // Server-rendered: start on resume (`qinit`); rendered in the browser: start now (apps/web's
  // contact panel does the same).
  useOnDocument("qinit", start);
  useTask$(() => {
    if (isBrowser) return start();
  });
}

export const useRover = () => useContext(roverContextId);
