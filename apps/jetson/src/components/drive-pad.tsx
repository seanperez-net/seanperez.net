import {
  $,
  component$,
  useSignal,
  useTask$,
  useVisibleTask$,
} from "@qwik.dev/core";
import type { ReadonlySignal } from "@qwik.dev/core";
import { Button, useSnackbar } from "@seanperez/ui";
import { useRover } from "../rover/rover-context";

/**
 * Manual driving (2026-12-02): an OVERRIDE, not how the rover normally moves (it runs its own
 * missions; spec repo `rover`, `docs/specs/vehicle-architecture.md`).
 *
 * - Deliberate start: "Start driving" turns it on; then 10 frames per second go to
 *   `/rover/drive/` (`{v, w, seq}`), zeros included, so the bridge knows the driver is there.
 * - Inputs: arrow keys or W A S D (held keys, repeats ignored) and the on-screen stick (Pointer
 *   Events, `touch-action: none`). Native listeners added by the visible task, not `$` handlers:
 *   a control must not wait for a lazily loaded chunk on its first press.
 * - Ends by itself on: Stop / Space / Escape, the tab hidden, the window losing focus (a held key
 *   could not be released), the browser going offline, or the bridge refusing a frame (disarmed,
 *   outside the geofence). Ending sends one zero frame; the bridge's dead-man stops the robot
 *   0.5 s after the LAST frame anyway, and holds it after 1.5 s, whatever happens to this page.
 * - One frame in flight at a time: a slow link skips frames instead of queueing stale ones.
 */

const KEYS: Record<string, [number, number]> = {
  ArrowUp: [1, 0],
  KeyW: [1, 0],
  ArrowDown: [-1, 0],
  KeyS: [-1, 0],
  ArrowLeft: [0, -1],
  KeyA: [0, -1],
  ArrowRight: [0, 1],
  KeyD: [0, 1],
};
const FRAME_MS = 100;
const STICK_ID = "drive-stick";

/**
 * Hold: the rover stops where it is (`/rover/command/` hold).
 */
export const HoldButton = component$(() => {
  const { showSnackbar$ } = useSnackbar();
  const { feed } = useRover();
  const hold = $(async () => {
    const s = feed.value.kind === "ok" ? feed.value.state : null;
    const res = await fetch("/rover/command/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cmd: "hold", vehicle: s?.id }),
    }).catch(() => null);
    const out = (await res?.json().catch(() => null)) as {
      detail?: string;
    } | null;
    await showSnackbar$({
      message: `${s?.label ?? "Rover"}: ${out?.detail ?? "offline"}`,
    });
  });
  return (
    <Button look="tonal" label="Hold" leadingIcon="cancel" onClick$={hold} />
  );
});

export const DrivePad = component$<{
  /** Why driving is not possible now, or null when it is. */
  blocked: ReadonlySignal<string | null>;
  /** The bridge's speed cap (m/s), for the readout. */
  maxSpeed: ReadonlySignal<number>;
}>(({ blocked, maxSpeed }) => {
  const engaged = useSignal(false);
  /** The current input, -1..1 each: v forward, w right. */
  const input = useSignal({ v: 0, w: 0 });
  /** Knob offset in px, for the stick's drawing. */
  const knob = useSignal({ x: 0, y: 0 });
  const stopNote = useSignal<string | null>(null);
  const { feed, vehicle } = useRover();

  // Another vehicle picked (map or Devices panel) while driving: stop; never carry the stick over.
  useTask$(({ track }) => {
    track(() => vehicle.value);
    if (engaged.value) {
      engaged.value = false;
      stopNote.value = "Stopped: another vehicle was picked";
    }
  });

  // VISIBLE-TASK AUDIT 2026-12-02: KEEP — keyboard, pointer, focus and network events drive the robot; they must be live before the first press (no lazy handler), browser only
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ track, cleanup }) => {
    const on = track(() => engaged.value);
    if (!on) return;
    // The vehicle driven: fixed when driving starts.
    const vid = feed.value.kind === "ok" ? feed.value.state.id : undefined;
    const held = new Set<string>();
    let stick = { v: 0, w: 0 };
    let seq = Date.now();
    let inFlight = false;
    let ended = false;

    const update = () => {
      let v = stick.v;
      let w = stick.w;
      for (const k of held) {
        v += KEYS[k][0];
        w += KEYS[k][1];
      }
      input.value = {
        v: Math.max(-1, Math.min(1, v)),
        w: Math.max(-1, Math.min(1, w)),
      };
    };

    const send = async (v: number, w: number) => {
      seq += 1;
      const res = await fetch("/rover/drive/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ v, w, seq, vehicle: vid }),
        keepalive: true,
      });
      return {
        status: res.status,
        ...((await res.json().catch(() => ({}))) as {
          ok?: boolean;
          detail?: string;
        }),
      };
    };

    const end = (why: string | null) => {
      if (ended) return;
      ended = true;
      stopNote.value = why;
      engaged.value = false;
      // One zero frame (best effort); the bridge stops the robot without it too.
      void send(0, 0).catch(() => undefined);
    };

    const timer = setInterval(async () => {
      if (inFlight || ended) return;
      inFlight = true;
      try {
        const out = await send(input.value.v, input.value.w);
        // 409 "old frame" only means one overtook another; anything else not ok ends driving.
        if (!out.ok && out.detail !== "old frame") {
          end(out.detail ?? `Error ${out.status}`);
        }
      } catch {
        end("Rover offline");
      } finally {
        inFlight = false;
      }
    }, FRAME_MS);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "Escape") {
        e.preventDefault();
        end("Stopped");
        return;
      }
      if (!(e.code in KEYS)) return;
      e.preventDefault(); // arrows would scroll the page
      if (e.repeat) return;
      held.add(e.code);
      update();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (held.delete(e.code)) update();
    };
    const onBlur = () => end("Stopped: the window lost focus");
    const onHidden = () => {
      if (document.hidden) end("Stopped: the page was hidden");
    };
    const onOffline = () => end("Stopped: this device went offline");

    // The stick: a pointer pressed on it drives until released.
    const pad = document.getElementById(STICK_ID);
    let pointer: number | null = null;
    const move = (e: PointerEvent) => {
      if (!pad || e.pointerId !== pointer) return;
      const r = pad.getBoundingClientRect();
      const radius = r.width / 2;
      let x = e.clientX - (r.left + radius);
      let y = e.clientY - (r.top + radius);
      const len = Math.hypot(x, y);
      if (len > radius) {
        x = (x / len) * radius;
        y = (y / len) * radius;
      }
      knob.value = { x, y };
      stick = { v: -y / radius, w: x / radius };
      update();
    };
    const down = (e: PointerEvent) => {
      if (pointer !== null) return;
      pointer = e.pointerId;
      pad?.setPointerCapture(e.pointerId);
      move(e);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      pointer = null;
      knob.value = { x: 0, y: 0 };
      stick = { v: 0, w: 0 };
      update();
    };
    pad?.addEventListener("pointerdown", down);
    pad?.addEventListener("pointermove", move);
    pad?.addEventListener("pointerup", up);
    pad?.addEventListener("pointercancel", up);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onHidden);
    stopNote.value = null;

    cleanup(() => {
      clearInterval(timer);
      pad?.removeEventListener("pointerdown", down);
      pad?.removeEventListener("pointermove", move);
      pad?.removeEventListener("pointerup", up);
      pad?.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onHidden);
      if (!ended) end(null);
      input.value = { v: 0, w: 0 };
      knob.value = { x: 0, y: 0 };
    });
  });

  return (
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="bg-surface-container-highest/90 grid max-w-sm gap-2 rounded-md p-3">
        <div class="flex flex-wrap gap-2">
          {engaged.value ? (
            <Button
              look="filled"
              label="Stop driving"
              leadingIcon="cancel"
              onClick$={() => {
                engaged.value = false;
                stopNote.value = "Stopped";
              }}
            />
          ) : (
            <Button
              look="filled"
              label="Start driving"
              leadingIcon="directions_car"
              disabled={!!blocked.value}
              onClick$={() => {
                engaged.value = true;
              }}
            />
          )}
          <HoldButton />
        </div>
        <p class="text-body-small text-on-surface m-0" role="status">
          {engaged.value
            ? `Driving: arrow keys / W A S D or the stick, up to ${maxSpeed.value.toFixed(1)} m/s. Space or Esc stops.`
            : (blocked.value ??
              stopNote.value ??
              "Ready. Driving stops by itself if this page loses its link.")}
        </p>
      </div>
      <div
        id={STICK_ID}
        class={[
          "relative size-40 touch-none rounded-full border-2 select-none",
          engaged.value
            ? "border-primary bg-surface-container-highest/80"
            : "border-outline-variant bg-surface-container-highest/40 pointer-events-none opacity-60",
        ]}
        role="img"
        aria-label={`Drive stick: forward ${Math.round(input.value.v * 100)}%, turn ${Math.round(input.value.w * 100)}%`}
      >
        <span
          class="bg-primary absolute top-1/2 left-1/2 size-14 rounded-full shadow-md"
          style={{
            transform: `translate(calc(-50% + ${knob.value.x}px), calc(-50% + ${knob.value.y}px))`,
          }}
        />
      </div>
    </div>
  );
});
