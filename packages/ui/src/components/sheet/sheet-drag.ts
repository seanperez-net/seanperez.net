import { snapDetentIndex, type SheetDetent } from "./sheet-detents";

/**
 * A bottom sheet's drag, fling snap, Escape cancel and focus reveal on ONE element (e-store's
 * `Sheet`, moved out of `sheet.tsx` on 2026-12-23 so `Layout.SupportingPane` is the same sheet
 * below 600px; owner: "I thought we had a bottom sheet that had drag handles"). Native listeners:
 * a drag needs synchronous pointer capture and click swallowing, which a lazy `$()` cannot give.
 *
 * The element is the sheet: its height is `var(--sheet-drag, var(--sheet-height))`. A drag
 * writes `--sheet-drag` in px; a release snaps to a detent (`setIndex`). `[data-sheet-body]` is
 * the part that scrolls once the element has `data-sheet-at-top` (the largest detent).
 *
 * `enabled`: when false a press does nothing (the supporting pane from 600px, beside the page).
 * Returns the cleanup.
 */
export function attachSheetDrag(
  el: HTMLElement,
  options: {
    detents: SheetDetent[];
    getIndex: () => number;
    setIndex: (index: number) => void;
    enabled?: () => boolean;
    /**
     * Where a drag may start (a selector). Unset: anywhere but a scrolling body at the top detent
     * (`Sheet`). The supporting pane: its handle and title row, so its content scrolls and its
     * controls work at every height (pre-push review 2026-12-23: a drag in the content resized it).
     */
    grip?: string;
    /**
     * Set: a drag may go below the smallest detent, and a release that snaps nearer to 0 than to
     * it (a flick down included) closes the sheet (M3 bottom sheets guidelines, read 2026-12-29:
     * sheets "close completely"; owner 2026-12-29: "why doesnt the drag handle close the drawer
     * when it goes down"). It slides out from the height it was dropped at.
     */
    onClose?: () => void;
  },
): () => void {
  const { detents, getIndex, setIndex, enabled = () => true, grip, onClose } =
    options;

  /**
   * Each detent's height in px, measured on the element itself (so a percentage means the same
   * as in its CSS, whatever its containing block): set, read, restore, with no transition and no
   * paint in between.
   */
  const measure = (): number[] => {
    const dragging = el.hasAttribute("data-sheet-dragging");
    const drag = el.style.getPropertyValue("--sheet-drag");
    el.setAttribute("data-sheet-dragging", "");
    const out = detents.map((d) => {
      el.style.setProperty("--sheet-drag", d.size);
      return el.getBoundingClientRect().height;
    });
    if (drag) el.style.setProperty("--sheet-drag", drag);
    else el.style.removeProperty("--sheet-drag");
    if (!dragging) el.removeAttribute("data-sheet-dragging");
    return out;
  };

  let drag: {
    pointerId: number;
    startY: number;
    startH: number;
    heights: number[];
    active: boolean;
    lastY: number;
    lastT: number;
    v: number;
    h: number;
  } | null = null;
  let swallowClick = false;

  const settle = (i: number) => {
    const d = detents[i];
    if (d) el.style.setProperty("--sheet-height", d.size);
    el.removeAttribute("data-sheet-dragging");
    el.style.removeProperty("--sheet-drag");
    setIndex(i);
  };

  const onDown = (e: PointerEvent) => {
    if (drag || !enabled() || (e.pointerType === "mouse" && e.button !== 0))
      return;
    const t = e.target as Element | null;
    if (grip && !t?.closest(grip)) return;
    // At the top detent the body scrolls; a drag starts only on the handle or header.
    if (t?.closest("[data-sheet-body]") && el.hasAttribute("data-sheet-at-top"))
      return;
    const h = el.getBoundingClientRect().height;
    drag = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startH: h,
      // Measured once it is a drag (below), never on the press: resizing the element under a
      // finger made WebKit drop the tap's pointerup and click (the handle did nothing, 2026-12-23).
      heights: [],
      active: false,
      lastY: e.clientY,
      lastT: e.timeStamp,
      v: 0,
      h,
    };
  };

  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dy = drag.startY - e.clientY;
    if (!drag.active) {
      if (Math.abs(dy) < 6) return;
      drag.active = true;
      drag.heights = measure();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // A pointer that is no longer active (a synthetic event): drag without capture.
      }
      el.setAttribute("data-sheet-dragging", "");
    }
    const min = onClose ? 0 : Math.min(...drag.heights);
    const max = Math.max(...drag.heights);
    drag.h = Math.min(max, Math.max(min, drag.startH + dy));
    const dt = e.timeStamp - drag.lastT;
    if (dt > 0) {
      const inst = (drag.lastY - e.clientY) / dt;
      drag.v = drag.v * 0.2 + inst * 0.8;
    }
    drag.lastY = e.clientY;
    drag.lastT = e.timeStamp;
    el.style.setProperty("--sheet-drag", `${drag.h}px`);
  };

  const onUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    if (!d.active) return;
    // The click that follows a drag must not press the handle or a row under it.
    swallowClick = true;
    setTimeout(() => (swallowClick = false), 0);
    // A pause before release is not a flick.
    const v = e.timeStamp - d.lastT > 100 ? 0 : d.v;
    if (onClose && snapDetentIndex([0, ...d.heights], d.h, v) === 0) {
      // Keep the dropped height (`--sheet-drag`) while it slides out, then let it go.
      el.removeAttribute("data-sheet-dragging");
      const done = () => el.style.removeProperty("--sheet-drag");
      el.addEventListener("transitionend", done, { once: true });
      setTimeout(done, 1000);
      onClose();
      return;
    }
    settle(snapDetentIndex(d.heights, d.h, v));
  };

  const onCancel = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const active = drag.active;
    drag = null;
    if (active) settle(getIndex());
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !drag?.active) return;
    // Escape cancels the drag only: not also a close of the sheet (the supporting pane's
    // Escape), pre-push review 2026-12-23.
    e.stopPropagation();
    drag = null;
    settle(getIndex());
  };

  // Window capture runs before qwikloader's document listeners.
  const onClick = (e: MouseEvent) => {
    if (!swallowClick) return;
    swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  };

  // Keyboard focus on body content clipped below the current detent raises the sheet to the
  // smallest detent that shows it whole (the largest, which scrolls, when none does). Only
  // `:focus-visible` (a key, or a text field): a tap on a half-visible row does not throw it open.
  const body = el.querySelector<HTMLElement>("[data-sheet-body]");
  let revealTimer: ReturnType<typeof setTimeout> | undefined;
  const onFocusIn = (e: FocusEvent) => {
    const t = e.target as HTMLElement | null;
    if (!enabled() || !body || !t || drag?.active || !t.matches(":focus-visible"))
      return;
    const atTop = el.hasAttribute("data-sheet-at-top");
    const sheetBox = el.getBoundingClientRect();
    const bodyBox = body.getBoundingClientRect();
    const box = t.getBoundingClientRect();
    if (!atTop) {
      const contentBottom = box.bottom - bodyBox.top + body.scrollTop;
      const needed = bodyBox.top - sheetBox.top + contentBottom;
      if (body.scrollTop === 0 && needed <= sheetBox.height + 1) return;
      const heights = measure();
      let next = heights.findIndex((h) => h + 1 >= needed);
      if (next < 0) next = detents.length - 1;
      body.scrollTop = 0;
      settle(next);
      if (next !== detents.length - 1) return;
    }
    clearTimeout(revealTimer);
    const reveal = () => {
      if (document.activeElement !== t) return;
      const b = body.getBoundingClientRect();
      const r = t.getBoundingClientRect();
      if (r.bottom > b.bottom) body.scrollTop += r.bottom - b.bottom;
      else if (r.top < b.top) body.scrollTop -= b.top - r.top;
    };
    const ms = parseFloat(getComputedStyle(el).transitionDuration) * 1000 || 0;
    revealTimer = setTimeout(reveal, atTop ? 0 : ms + 20);
  };

  el.addEventListener("pointerdown", onDown);
  // On the window, not the sheet: a mouse leaves the sheet at once when its handle (on the top
  // edge) is dragged up, before the 6px that start a drag (and capture); a touch stays on its
  // target, so this showed only with a mouse (2026-12-23). Filtered by the press's `pointerId`.
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
  el.addEventListener("focusin", onFocusIn);
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("click", onClick, true);

  return () => {
    el.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    el.removeEventListener("focusin", onFocusIn);
    clearTimeout(revealTimer);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("click", onClick, true);
  };
}

