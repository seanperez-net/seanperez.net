/**
 * A message arrived (2026-12-01, Messages settings): what the visitor asked for in Settings >
 * Notifications. Browser only; plain TS. Google Chat's two rows (Help 9951283): "Allow chat
 * notifications" = a system notification when the tab is not on screen (one on screen would only
 * repeat what the page shows), "Notification sounds" = a short sound. The settings are read at
 * the moment it arrives, so a change in Settings counts at once.
 */
import { readMessagesSettings } from "./settings";

/** A short two-note chime from Web Audio: no sound file to load. */
function playChime() {
  const Ctx = globalThis.AudioContext;
  if (!Ctx) return;
  try {
    const ctx = new Ctx();
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + i * 0.12;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.15, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
    setTimeout(() => void ctx.close(), 800);
  } catch {
    // A browser that refuses audio (no user gesture yet): stay silent.
  }
}

/** Announce an incoming message by the visitor's settings. */
export function announceIncoming(title: string, body: string, tag: string) {
  if (typeof document === "undefined") return;
  const settings = readMessagesSettings();
  if (settings.sound) playChime();
  if (
    settings.notify &&
    document.visibilityState === "hidden" &&
    "Notification" in globalThis &&
    Notification.permission === "granted"
  ) {
    try {
      new Notification(title, { body, tag });
    } catch {
      // Some mobile browsers allow notifications only from a service worker: nothing shown.
    }
  }
}
