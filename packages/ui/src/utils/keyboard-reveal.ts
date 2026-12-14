/**
 * Keeps a focused text field above the on-screen keyboard (NEW 2026-12-11, not in e-store).
 *
 * Safari on iOS reveals a focused field by shifting the whole visual viewport; it does not scroll
 * an INNER scroller. Our page never scrolls (the scaffold is one screen tall: panes, sheets and
 * dialogs scroll inside themselves), so a field below the keyboard stayed hidden, and the
 * keyboard bar's next / previous arrows moved focus to fields the visitor could not see (owner,
 * iOS simulator, 2026-12-11). `interactive-widget=resizes-content` would shrink the page above
 * the keyboard, but only Chrome on Android supports it.
 *
 * On `focusin` of a text field, once the keyboard has settled (the visual viewport's `resize`, or
 * a short wait when it was already up), the field's nearest scroller is scrolled by just enough
 * to bring the field `GAP` px above the visible area's bottom edge (`visualViewport`, MDN). One
 * document listener, set up by `Layout.Root`; no effect where nothing covers the page.
 */

const GAP = 16;

const isTextField = (el: Element): el is HTMLElement =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLElement && el.isContentEditable) ||
  (el instanceof HTMLInputElement &&
    !["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"].includes(
      el.type,
    ));

const scrollerOf = (el: HTMLElement): HTMLElement | null => {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight
    ) {
      return node;
    }
  }
  return null;
};

function reveal(field: HTMLElement) {
  const viewport = window.visualViewport;
  if (!viewport || document.activeElement !== field) return;
  // The visible area in layout-viewport coordinates (what `getBoundingClientRect` uses).
  const visibleBottom = viewport.offsetTop + viewport.height;
  if (visibleBottom >= window.innerHeight - 1) return; // nothing covers the page
  const scroller = scrollerOf(field);
  if (!scroller) return;
  const box = field.getBoundingClientRect();
  const top = Math.max(scroller.getBoundingClientRect().top, viewport.offsetTop);
  const below = box.bottom + GAP - visibleBottom;
  const above = top + GAP - box.top;
  if (below > 0) scroller.scrollBy({ top: Math.min(below, -above) });
  else if (above > 0) scroller.scrollBy({ top: -above });
}

/** The `focusin` handler `Layout.Root` puts on the document. */
export function revealFocusedField(event: Event) {
  const field = event.target;
  const viewport = window.visualViewport;
  if (!(field instanceof Element) || !isTextField(field) || !viewport) return;
  // The keyboard may still be opening: wait for the viewport to settle, and try once anyway
  // (it was already up when focus moved between fields with the keyboard bar's arrows).
  const onResize = () => reveal(field);
  viewport.addEventListener("resize", onResize, { once: true });
  setTimeout(() => {
    viewport.removeEventListener("resize", onResize);
    reveal(field);
  }, 350);
}
