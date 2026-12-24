import {
  $,
  Slot,
  component$,
  sync$,
  useComputed$,
  useId,
  useSignal,
  useVisibleTask$,
} from "@qwik.dev/core";
import type { QRL, Signal } from "@qwik.dev/core";
import { tv, type VariantProps } from "tailwind-variants/lite";
import { useBoundSignal } from "../../utils/use-bound-signal";
import { openPopover } from "../../utils/top-layer";
import {
  DEFAULT_SHEET_DETENTS,
  cycleDetent,
  detentIndex,
  detentIndexForKey,
  type SheetDetent,
} from "./sheet-detents";
import { attachSheetDrag } from "./sheet-drag";

/**
 * Material Design 3 STANDARD (non-modal) bottom sheet with detents: it sits at the bottom of the
 * window beside the page, which stays usable. No scrim, no focus trap, nothing is inert. (The
 * MODAL bottom sheet is `Modal position="bottom"`.)
 *
 * e-store's `Sheet` (`components/sheet/sheet.tsx`), smaller: no `anchor="container"`, no
 * bottom / floating yield (our layout has no bottom bar or floating buttons), no data-attribute
 * pass-through. See `sheet.md`.
 *
 * - A `popover="manual"` shown on the TOP LAYER once the page is live. Before that (SSR, no JS)
 *   the same element is `position: fixed` at the bottom edge: the author `display: flex` beats
 *   the UA's `[popover]:not(:popover-open) { display: none }`.
 * - Height is CSS: `--sheet-height` is the current detent's `size`, so SSR renders the right
 *   height with no measuring. A drag writes `--sheet-drag` in px and, on release, snaps to a
 *   detent. It animates `height`, not a transform, so content below the visible edge is never
 *   laid out off-screen; a keyboard focus below the visible edge raises the detent.
 * - The drag handle is a button (M3 accessibility: role button, labelled, in the tab order):
 *   Enter / Space cycle the detents, ArrowUp / ArrowDown / Home / End step them. That is also
 *   the single-pointer alternative to dragging (WCAG 2.5.7).
 *
 * @see https://m3.material.io/components/bottom-sheets/specs
 * @see https://m3.material.io/components/bottom-sheets/accessibility
 */
export const sheetVariants = tv({
  slots: {
    // `m-0 border-0 p-0 overflow-hidden` + the insets undo the UA popover box (inset 0, auto
    // margins, Canvas fill, border, padding, overflow auto). `max-w-160` = M3's 640dp cap.
    root: [
      "group/sheet fixed inset-x-0 top-auto bottom-0 z-auto mx-auto my-0 box-border flex w-full max-w-160 flex-col",
      "overflow-hidden border-0 p-0",
      "rounded-t-xl bg-surface-container-low text-on-surface shadow-1",
      "h-(--sheet-drag,var(--sheet-height)) max-h-full",
      "transition-[height] duration-medium-4 ease-emphasized motion-reduce:transition-none",
      "data-sheet-dragging:transition-none data-sheet-dragging:select-none",
    ],
    // M3 drag handle: 32×4 indicator in a 48dp touch target, full width so the whole top edge
    // is a grip. `touch-none`: a touch drag here is always the sheet's, never a page pan.
    handle: [
      "flex h-12 w-full shrink-0 cursor-grab touch-none items-center justify-center",
      "rounded-t-xl border-0 bg-transparent p-0 active:cursor-grabbing",
      "focus-ring-inward",
    ],
    grabber:
      "pointer-events-none h-1 w-8 rounded-full bg-on-surface-variant/40",
    // `touch-pan-x`: a vertical touch drag reaches the sheet's pointer listeners, a sideways
    // one still scrolls a chip row.
    header: "shrink-0 touch-pan-x",
    // At the largest detent (the root's `data-sheet-at-top`, which the drag code reads too) the
    // body scrolls itself; below it a vertical drag is the sheet's and a sideways one pans.
    body: [
      "min-h-0 flex-1 overscroll-contain pb-[env(safe-area-inset-bottom,0px)]",
      "touch-pan-x overflow-hidden",
      "group-data-sheet-at-top/sheet:touch-auto group-data-sheet-at-top/sheet:overflow-auto",
    ],
    status: "sr-only",
  },
});

export type SheetVariantProps = VariantProps<typeof sheetVariants>;

export interface SheetProps {
  /** Resting heights, smallest first. Default `DEFAULT_SHEET_DETENTS` (peek / half / full). */
  detents?: SheetDetent[];
  /** Initial detent id when not bound. Default: the first (smallest). */
  detent?: string;
  /** The current detent id, two-way. */
  "bind:detent"?: Signal<string>;
  /** Fires with the new detent id after a drag, a key or a tap on the handle moves the sheet. */
  onDetentChange$?: QRL<(id: string) => void>;
  /** Accessible name of the sheet region. */
  label?: string;
  /** Accessible name of the drag handle button. */
  handleLabel?: string;
  id?: string;
  class?: string;
}

export const Sheet = component$<SheetProps>(
  ({
    detents = DEFAULT_SHEET_DETENTS,
    detent,
    "bind:detent": bindDetent,
    onDetentChange$,
    label = "Sheet",
    handleLabel = "Resize sheet",
    id,
    class: className,
  }) => {
    const current = useBoundSignal(bindDetent, detent ?? detents[0]?.id ?? "");
    const announce = useSignal("");
    const rootRef = useSignal<HTMLElement>();
    const localId = useId();
    const bodyId = `${localId}-body`;
    const index = useComputed$(() => detentIndex(detents, current.value));

    const setIndex = $((i: number) => {
      const d = detents[i];
      if (!d) return;
      announce.value = d.label ?? d.id;
      if (d.id === current.value) return;
      current.value = d.id;
      onDetentChange$?.(d.id);
    });

    // Native listeners: a drag needs synchronous pointer capture and click swallowing, which a
    // lazily loaded `$()` handler cannot give. `document-ready`: a popover is `display: none`
    // to the intersection observer until shown. (e-store's reason, kept: the last resort applies.)
    // VISIBLE-TASK AUDIT 2026-11-25: KEEP — drag needs synchronous pointer capture and native listeners; popover is display:none so document-ready (docs best-practices sync$ note)
    // eslint-disable-next-line qwik/no-use-visible-task
    useVisibleTask$(
      ({ cleanup }) => {
        const el = rootRef.value;
        if (!el) return;
        if (el.popover) openPopover(el);
        // The drag, snap, Escape cancel and focus reveal (`sheet-drag.ts`, shared with
        // `Layout.SupportingPane` below 600px).
        cleanup(
          attachSheetDrag(el, {
            detents,
            getIndex: () => detentIndex(detents, current.value),
            setIndex: (i) => void setIndex(i),
          }),
        );
      },
      { strategy: "document-ready" },
    );

    // Derived in `useComputed$`, not read in the body (Q12; e-store read them in the body).
    const atTop = useComputed$(() => index.value === detents.length - 1);
    const size = useComputed$(() => detents[index.value]?.size ?? "");
    const v = sheetVariants();

    return (
      <section
        ref={rootRef}
        id={id}
        aria-label={label}
        popover="manual"
        data-sheet=""
        data-sheet-detent={current.value}
        data-sheet-at-top={atTop.value ? "" : undefined}
        style={{ "--sheet-height": size.value }}
        class={[v.root(), className]}
      >
        <button
          type="button"
          class={v.handle()}
          aria-label={handleLabel}
          aria-expanded={index.value > 0}
          aria-controls={bodyId}
          data-sheet-handle=""
          onClick$={() => setIndex(cycleDetent(index.value, detents.length))}
          onKeyDown$={[
            sync$((e: KeyboardEvent) => {
              if (
                e.key === "ArrowUp" ||
                e.key === "ArrowDown" ||
                e.key === "Home" ||
                e.key === "End"
              ) {
                e.preventDefault();
              }
            }),
            $((e: KeyboardEvent) => {
              const next = detentIndexForKey(
                e.key,
                index.value,
                detents.length,
              );
              if (next !== null) return setIndex(next);
            }),
          ]}
        >
          <span class={v.grabber()} aria-hidden="true" />
        </button>
        <div class={v.header()} data-sheet-header="">
          <Slot name="header" />
        </div>
        <div
          id={bodyId}
          class={v.body()}
          data-sheet-body=""
        >
          <Slot />
        </div>
        <span class={v.status()} aria-live="polite" data-sheet-status="">
          {announce.value}
        </span>
      </section>
    );
  },
);
