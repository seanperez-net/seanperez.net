import {
  $,
  createContextId,
  useContext,
  useContextProvider,
  useOnDocument,
  useSignal,
  noSerialize,
  useTask$,
  type NoSerialize,
  type Signal,
} from "@qwik.dev/core";
import { isBrowser } from "@qwik.dev/core/build";
import type { NodesMessage } from "./nodes";

/**
 * The devices' live state, ONE connection for the app (2026-12-02; many devices and a WebSocket
 * 2026-12-03): the root layout provides it; the map and the Devices panel read it. A WebSocket to
 * `/rover/live` (dev: Vite passes it to the bridge; production: the Worker checks Access and passes
 * it through the tunnel, `entry.cloudflare-pages.tsx`) to the Jetson's bridge.py `/api/live`, which
 * pushes ONLY CHANGES: "nodes" (every device), "state" (the followed vehicle), "track" (its new
 * points), "trails" (other vehicles), "alert" (the Jetson running hot), "ping" (15 s). The page
 * sends `{"follow": id}`. Closed while the tab is hidden (as apps/web's live nodes); reconnects
 * after 1, 2, 4 ... 10 s. A parked rover costs about one small message every 10 s.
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
  /** The bridge's latest warning (the Jetson running hot), for the layout's snackbar. */
  alert: Signal<{ text: string; at: number } | null>;
}

const roverContextId = createContextId<RoverContext>("jetson-rover");

const TRACK_MAX = 3000; // as bridge.py

/** Metres between two [lon, lat] points (equirectangular; yard scale). */
export function metres(a: [number, number], b: [number, number]) {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  const r = Math.PI / 180;
  return 6371000 * Math.hypot((b[1] - a[1]) * r, (b[0] - a[0]) * r * k);
}

/** In the root layout: open the live connection and provide the context. */
export function useRoverProvider() {
  const feed = useSignal<RoverFeed>({ kind: "loading" });
  const target = useSignal<[number, number] | null>(null);
  const nodes = useSignal<NodesMessage | null>(null);
  const selected = useSignal<string | null>(null);
  const vehicle = useSignal<string | null>(null);
  const alert = useSignal<{ text: string; at: number } | null>(null);
  useContextProvider(roverContextId, {
    feed,
    target,
    nodes,
    selected,
    vehicle,
    alert,
  });

  const start = $(() => {
    let ws: WebSocket | null = null;
    let retry = 1000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let track: RoverState["track"] = [];
    let state: Omit<RoverState, "track"> | null = null;
    const show = () => {
      if (state) feed.value = { kind: "ok", state: { ...state, track } };
    };
    const follow = () => {
      if (ws?.readyState === WebSocket.OPEN && vehicle.value)
        ws.send(JSON.stringify({ follow: vehicle.value }));
    };

    // Why the socket failed: one plain request (only after a failure, never on a timer).
    const why = async () => {
      const res = await fetch("/rover/state/", { cache: "no-store" }).catch(
        () => null,
      );
      const { error } = ((await res?.json().catch(() => ({}))) ?? {}) as {
        error?: string;
      };
      feed.value = {
        kind:
          error === "not_configured" || error === "bridge_error"
            ? error
            : "offline",
      };
    };

    const open = () => {
      clearTimeout(timer);
      if (ws || document.hidden) return;
      const url = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/rover/live`;
      const sock = new WebSocket(url);
      ws = sock;
      let opened = false;
      sock.onopen = () => {
        opened = true;
        retry = 1000;
        follow();
      };
      sock.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as { type: string } & Record<
          string,
          unknown
        >;
        if (m.type === "nodes") {
          nodes.value = {
            ...(m as unknown as NodesMessage),
            trails: nodes.value?.trails ?? {},
          };
        } else if (m.type === "trails") {
          if (nodes.value)
            nodes.value = {
              ...nodes.value,
              trails: m.trails as NodesMessage["trails"],
            };
        } else if (m.type === "state") {
          const rest = { ...m };
          delete (rest as { type?: string }).type;
          if (state && state.id !== rest.id) track = [];
          state = rest as unknown as Omit<RoverState, "track">;
          show();
        } else if (m.type === "track") {
          const pts = m.points as RoverState["track"];
          track = m.reset ? pts : [...track, ...pts].slice(-TRACK_MAX);
          show();
        } else if (m.type === "alert") {
          alert.value = { text: String(m.text), at: Date.now() };
        }
      };
      sock.onclose = () => {
        if (ws !== sock) return;
        ws = null;
        if (!opened) void why();
        else feed.value = { kind: "offline" };
        if (!document.hidden) {
          timer = setTimeout(open, retry);
          retry = Math.min(retry * 2, 10000);
        }
      };
    };
    const close = () => {
      clearTimeout(timer);
      const sock = ws;
      ws = null;
      sock?.close();
    };

    // A hidden tab holds no connection (nothing is sent to a page nobody sees).
    document.addEventListener("visibilitychange", () =>
      document.hidden ? close() : open(),
    );
    open();
    return follow;
  });

  // Server-rendered: start on resume (`qinit`); rendered in the browser: start now (apps/web's
  // contact panel does the same). The followed vehicle changes: tell the bridge.
  const sendFollow = useSignal<NoSerialize<() => void> | null>(null);
  const boot = $(async () => {
    if (sendFollow.value) return;
    sendFollow.value = noSerialize(await start());
  });
  useOnDocument("qinit", boot);
  useTask$(({ track: watch }) => {
    watch(() => vehicle.value);
    if (!isBrowser) return;
    if (sendFollow.value) sendFollow.value();
    else void boot();
  });
}

export const useRover = () => useContext(roverContextId);
