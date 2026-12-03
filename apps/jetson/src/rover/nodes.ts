import type { IconName } from "@seanperez/ui";

/**
 * Every device as a NODE (2026-12-03): the shape of seanperez.net's apps/web nodes
 * (`apps/web/src/components/map-nodes.ts` MapNode, `nodes/node-schema.ts` NodesMessage), extended for the rover
 * dashboard: kinds rover / camera / host, `parent` (camera -> vehicle -> the Jetson), a `status` per kind and
 * `capabilities`. A local copy until the Mac moves the shared part into `packages/nodes`
 * (docs/devices-as-nodes.md). The bridge builds it: `GET /api/nodes` (repo rover, bridge.py).
 */

/** apps/web's kinds + rover, camera, host (the computer the others hang off: the Jetson). */
export type NodeKind =
  | "rover"
  | "drone"
  | "boat"
  | "camera"
  | "sensor"
  | "host"
  | "gateway"
  | "computer";

export type NodeCapability = "hold" | "rtl" | "goto" | "drive" | "video";

export type NodeStatus =
  | {
      type: "vehicle";
      sysid: number;
      armed: boolean | null;
      mode: string | null;
      gps_fix: number | null;
      sats: number | null;
      home: { lat: number; lon: number } | null;
      battery_v: number | null;
      geofence_m: number;
    }
  | { type: "camera"; facing_deg: number | null; sees: string | null }
  | {
      type: "host";
      cpu_pct: number | null;
      gpu_pct: number | null;
      temp_c: number | null;
      power_mode: string | null;
    };

export interface DeviceNode {
  id: string;
  name: string;
  kind: NodeKind;
  /** [lng, lat]; null until the device reports a position. */
  lngLat: [number, number] | null;
  heading: number | null;
  speed: number | null;
  /** 0..100, null when unknown or mains powered. */
  battery: number | null;
  online: boolean;
  /** ms */
  ts: number | null;
  /** The device it hangs off (Home Assistant's `via_device`): camera -> vehicle -> host. */
  parent: string | null;
  status: NodeStatus;
  capabilities: NodeCapability[];
}

export interface NodesMessage {
  v: 1;
  type: "nodes";
  at: number;
  nodes: DeviceNode[];
  /** Per vehicle: [lng, lat] points, newest last. */
  trails: Record<string, [number, number][]>;
}

export const NODE_KINDS: Record<NodeKind, { label: string; icon: IconName }> = {
  rover: { label: "Rover", icon: "smart_toy" },
  drone: { label: "Drone", icon: "drone" },
  boat: { label: "Boat", icon: "directions_boat" },
  camera: { label: "Camera", icon: "videocam" },
  sensor: { label: "Sensor", icon: "sensors" },
  host: { label: "Computer", icon: "computer" },
  gateway: { label: "Gateway", icon: "router" },
  computer: { label: "Computer", icon: "computer" },
};

export const isVehicle = (n: DeviceNode) => n.status.type === "vehicle";

/** Node ids, as the bridge and apps/web check them. */
export const NODE_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;

/** One line under a device's name. */
export function nodeLine(n: DeviceNode): string {
  const s = n.status;
  if (!n.online) return "Offline";
  if (s.type === "vehicle")
    return `${s.mode ?? "–"} · ${s.armed ? "Armed" : "Disarmed"}${n.lngLat ? "" : " · no position yet"}`;
  if (s.type === "camera") return s.sees ?? "Live video";
  return `CPU ${s.cpu_pct ?? "–"} %${s.temp_c != null ? ` · ${s.temp_c.toFixed(0)} °C` : ""}`;
}
