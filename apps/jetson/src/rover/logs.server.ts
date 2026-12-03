import type { RequestEventBase } from "@qwik.dev/router";
import { bridgeRequest } from "./bridge.server";

/** ArduPilot dataflash logs on the Jetson (repo `rover`, bridge.py `/api/logs`), server only. */

export interface LogEntry {
  name: string;
  size: number;
  /** Unix seconds */
  mtime: number;
  /** Still being written (the vehicle is running). */
  active: boolean;
}

export interface LogSummary {
  name: string;
  start_utc: number | null;
  duration_s: number;
  distance_m: number;
  max_speed_ms: number;
  battery: { start: number; end: number; min: number } | null;
  modes: { t: number; mode: string }[];
  messages: { t: number; text: string }[];
  errors: { t: number; subsys: number; code: number }[];
  /** [lon, lat] */
  track: [number, number][];
}

/** The bridge's log file names: 8 digits + .BIN. Anything else never reaches the bridge. */
export const LOG_NAME = /^[0-9]{8}\.BIN$/;

async function bridgeJson<T>(ev: RequestEventBase, path: string, ms: number) {
  const bridge = bridgeRequest(ev);
  if (!bridge) return null;
  try {
    const res = await fetch(`${bridge.url}${path}`, {
      headers: bridge.headers,
      signal: AbortSignal.timeout(ms),
    });
    if (!res.ok || !res.headers.get("content-type")?.includes("json"))
      return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** The logs, newest first; null when the Jetson does not answer. */
export const loadLogs = async (ev: RequestEventBase) =>
  (await bridgeJson<{ logs: LogEntry[] }>(ev, "/api/logs", 3000))?.logs ?? null;

/** One log's summary (parsed on the Jetson; seconds for a big log the first time). */
export const loadLogSummary = (ev: RequestEventBase, name: string) =>
  LOG_NAME.test(name)
    ? bridgeJson<LogSummary>(ev, `/api/logs/${name}/summary`, 20000)
    : Promise.resolve(null);
