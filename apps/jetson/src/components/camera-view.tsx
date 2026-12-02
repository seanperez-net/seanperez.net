import { component$, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import { Icon } from "@seanperez/ui";

/**
 * One live camera (2026-12-02): WebRTC playback (WHEP) of a MediaMTX path on the Jetson, through
 * this Worker's `/cameras/<name>/whep/` (signaling only; `camera.server.ts`). ICE is gathered
 * before the offer is sent (no trickle), with the servers from `/cameras/ice/` (TURN when set).
 *
 * Resilient by design, lowest in the order of importance (spec "aviate, navigate, communicate"):
 * - Connects only while on screen and the tab is visible; hangs up when hidden (saves the uplink,
 *   and a battery camera's battery later).
 * - A failed or dropped connection retries with backoff (2, 4, 8, max 15 s); the browser going
 *   offline shows "You're offline" and retries when it comes back.
 * - Muted, inline, autoplay: browsers allow muted autoplay; phones would go full screen without
 *   `playsinline`.
 */

type Status = "connecting" | "live" | "offline" | "no-network" | "not-set-up";

const LABEL: Record<Status, string> = {
  connecting: "Connecting…",
  live: "Live",
  offline: "Camera offline, retrying",
  "no-network": "You're offline",
  "not-set-up": "Video not set up on this Worker",
};

export const CameraView = component$<{
  name: string;
  label: string;
  /** Fill the parent (the single-camera page) instead of a 16:9 tile. */
  fill?: boolean;
}>(({ name, label, fill }) => {
  const video = useSignal<HTMLVideoElement>();
  const status = useSignal<Status>("connecting");

  // VISIBLE-TASK AUDIT 2026-12-02: KEEP — RTCPeerConnection and the <video> element are browser only, and connecting only once on screen is the point (as map-view.tsx)
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ cleanup }) => {
    const found = video.value;
    if (!found) return;
    // Kept as a typed const: a hoisted function below would lose the `if` narrowing.
    const el: HTMLVideoElement = found;
    let pc: RTCPeerConnection | null = null;
    let session: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = 2000;
    let stopped = false;
    const base = `/cameras/${encodeURIComponent(name)}/whep/`;

    const hangUp = () => {
      pc?.close();
      pc = null;
      if (session) {
        // keepalive: still sent when the page is closing.
        void fetch(`${base}?session=${encodeURIComponent(session)}`, {
          method: "DELETE",
          keepalive: true,
        }).catch(() => undefined);
        session = null;
      }
      el.srcObject = null;
    };

    const retry = () => {
      hangUp();
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      timer = setTimeout(connect, delay);
      delay = Math.min(delay * 2, 15000);
    };

    async function connect() {
      if (stopped || document.hidden) return;
      if (!navigator.onLine) {
        status.value = "no-network";
        return;
      }
      status.value = "connecting";
      try {
        const ice = (await (await fetch("/cameras/ice/")).json()) as {
          iceServers?: RTCIceServer[];
        };
        const peer = new RTCPeerConnection({
          iceServers: ice.iceServers ?? [],
        });
        pc = peer;
        peer.addTransceiver("video", { direction: "recvonly" });
        peer.ontrack = (e) => {
          el.srcObject = e.streams[0] ?? new MediaStream([e.track]);
          void el.play().catch(() => undefined);
        };
        peer.onconnectionstatechange = () => {
          if (pc !== peer) return;
          if (peer.connectionState === "connected") {
            status.value = "live";
            delay = 2000;
          } else if (
            peer.connectionState === "failed" ||
            peer.connectionState === "disconnected"
          ) {
            status.value = navigator.onLine ? "offline" : "no-network";
            retry();
          }
        };
        await peer.setLocalDescription(await peer.createOffer());
        // Non-trickle WHEP: wait for every candidate (at most 2 s), then send one offer.
        await new Promise<void>((done) => {
          if (peer.iceGatheringState === "complete") return done();
          const t = setTimeout(done, 2000);
          peer.onicegatheringstatechange = () => {
            if (peer.iceGatheringState === "complete") {
              clearTimeout(t);
              done();
            }
          };
        });
        const res = await fetch(base, {
          method: "POST",
          headers: { "Content-Type": "application/sdp" },
          body: peer.localDescription?.sdp ?? "",
        });
        if (res.status === 503) {
          const { error } = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          if (error === "not_configured") {
            status.value = "not-set-up";
            hangUp();
            return;
          }
        }
        if (res.status !== 201) throw new Error(String(res.status));
        session = res.headers.get("X-Session");
        if (pc !== peer) return; // hidden / unmounted meanwhile
        await peer.setRemoteDescription({
          type: "answer",
          sdp: await res.text(),
        });
      } catch {
        status.value = navigator.onLine ? "offline" : "no-network";
        retry();
      }
    }

    const onVisibility = () => {
      if (document.hidden) {
        clearTimeout(timer);
        hangUp();
      } else if (!pc) {
        delay = 2000;
        void connect();
      }
    };
    const onOnline = () => {
      delay = 2000;
      clearTimeout(timer);
      hangUp();
      void connect();
    };
    const onOffline = () => {
      status.value = "no-network";
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    void connect();
    cleanup(() => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      hangUp();
    });
  });

  return (
    <div
      class={[
        "relative overflow-hidden bg-black",
        fill ? "size-full" : "aspect-video w-full rounded-md",
      ]}
    >
      <video
        ref={video}
        class="size-full object-contain"
        muted
        autoplay
        playsInline
        aria-label={`${label}, live video`}
      />
      <p
        role="status"
        class={[
          "text-label-medium absolute top-2 left-2 m-0 flex items-center gap-1 rounded-sm px-2 py-1",
          status.value === "live"
            ? "bg-error text-on-error"
            : "bg-surface-container-highest text-on-surface",
        ]}
      >
        {status.value === "live" && <Icon name="sensors" size="sm" />}
        {LABEL[status.value]}
      </p>
    </div>
  );
});
