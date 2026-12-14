import {
  $,
  Slot,
  component$,
  isServer,
  useComputed$,
  useContext,
  useContextProvider,
  useId,
  useOnDocument,
  useSignal,
  useTask$,
} from "@qwik.dev/core";
import type { JSXOutput, PropsOf, QRL, Signal } from "@qwik.dev/core";
import { Link, useLocation } from "@qwik.dev/router";
import type { PrefetchStrategy } from "@qwik.dev/router";
import { tv } from "tailwind-variants/lite";
import { useBoundSignal } from "../../utils/use-bound-signal";
import { freshJsx } from "../../utils/jsx-prop";
import { Icon } from "../icon";
import type { IconName } from "../icon";
import { FullscreenButton } from "../fullscreen-button";
import { FAB } from "../fab";
import { IconButton } from "../icon-button";
import { Modal } from "../modal";
import { NavigationRail } from "../navigation-rail";
import type { NavigationRailRootProps } from "../navigation-rail";
import { RippleProvider } from "../ripple/ripple";
import { Separator } from "../separator";
import { ThemeToggle } from "../theme-toggle";
import { TooltipProvider } from "../tooltip/tooltip-provider";
import { TopAppBar } from "../top-app-bar";
import type { TopAppBarProps } from "../top-app-bar";
import { rovingKeys } from "../../utils/roving-focus";
import { revealFocusedField } from "../../utils/keyboard-reveal";
import { openPopover } from "../../utils/top-layer";
import { useThemeProvider } from "../../theme/theme-context";
import type { ThemeProps } from "../../theme/theme-context";
import { layoutContextId } from "./layout-context";
import type {
  LayoutCompanion,
  LayoutConfig,
  LayoutContextValue,
  LayoutDrawerItem,
  LayoutDrawerType,
} from "./layout-context";

/**
 * The Material 3 scaffold. https://m3.material.io/foundations/layout/scaffold/overview
 *
 * Two rails, two panes, all direct children of ONE grid (`layout-scaffold`, in
 * `tokens/layout/layout.css`), each on its own named track:
 *
 *   Rail | Drawer | Pane (primary) | SupportingPane | CompanionRail
 *
 *   Rail             <nav>    the navigation rail, leading edge. Its menu button opens and
 *                             closes the Drawer.
 *   Drawer           <aside>  the rail's drawer, docked beside it, under the app bar.
 *   Pane             <main>   the primary pane: the page.
 *   SupportingPane   <aside>  the second pane, beside the primary one.
 *   CompanionRail    <nav>    the trailing rail. Its buttons open and close the SupportingPane.
 *
 * The AppBar runs above the panes, from the rail's end to the far edge; the Footer sits in the
 * bottom margin. Grid placement comes from the `scaffold-*` utilities, the inner grids from the
 * `layout-*-rulers` utilities; the classes here add only surface, shape and type.
 */
export const layoutVariants = tv({
  slots: {
    root: [
      "layout-scaffold",
      "bg-surface-container",
      "font-plain",
      "text-body-large",
      "text-on-surface",
    ],
    skipLink: [
      // Not on paper (2026-11-25, the résumé's print view; `layout.css` "@media print").
      "print:hidden",
      "fixed",
      // Safe areas (2026-11-29): below the status bar / notch.
      "top-[calc(var(--safe-top)+--spacing(3))]",
      "inset-s-[max(--spacing(4),var(--safe-inline-start))]",
      "z-(--z-scaffold-skip)",
      "translate-y-[-200%]",
      "rounded-full",
      "bg-primary",
      "px-6",
      "py-2.5",
      "text-label-large",
      "text-on-primary",
      "shadow-3",
      "focus:translate-y-0",
    ],
    // `TopAppBar` and `NavigationRail` bring their own styles; these only place them.
    appBar: ["scaffold-appbar", "z-(--z-scaffold-app-bar)"],
    // Below 600px only, where there is no rail: the menu button and the theme switch.
    appBarMenu: ["sm:hidden"],
    appBarTheme: ["sm:hidden"],
    // The app bar's side-panel opener: below 600px only, and not while the page shows its own
    // control for the panel (`data-layout-opens-support`, e.g. Messages' header: Contact me,
    // Details), so one panel never has two openers on screen (owner 2026-11-29: "hide it where
    // the header already opens the panel").
    appBarSidePanel: [
      "sm:hidden",
      "[:root:has([data-layout-opens-support])_&]:hidden",
    ],
    rail: ["scaffold-rail", "z-(--z-scaffold-rail)", "max-sm:hidden"],
    // e-store's rail FAB box (`nav-rail.tsx` `data-qds-nav-rail-fab`: `py-3`, centred in the icon
    // column). M3: a FAB nested in the rail rests at elevation level 0 (navigation rail
    // guidelines, read 2026-11-24); level 1 on hover (ours: the FAB's own one-step rise).
    railFab: [
      // Pinned at the top of the scrolling destinations (2026-11-29): the create action stays in
      // reach while the destinations scroll under it, on the rail's own fill.
      "sticky",
      "top-0",
      "z-1",
      "bg-surface-container",
      "flex",
      "w-full",
      "shrink-0",
      "items-center",
      "justify-center",
      "py-3",
      "**:data-qds-fab:shadow-none",
      "**:data-qds-fab:hover:shadow-1",
      "**:data-qds-fab:focus-visible:shadow-none",
      "**:data-qds-fab:active:shadow-none",
    ],

    // e-store's floating drawer (`Layout.Drawer`, `drawerType="floating"`): the sub-navigation of
    // a rail destination with children, from 600px. Floating: a `popover="manual"` card beside the
    // rail while that destination is hovered or focused, with a pointer arrow at it. Docked (the
    // rail's menu button): the same card in the scaffold's nav track, for the current section.
    // The outer box carries no surface (it holds the card and the arrow); the browser's popover
    // box (inset, margin, border, padding, Canvas) is reset here.
    drawer: [
      "group/drawer",
      "scaffold-nav",
      "hidden",
      "m-0",
      "border-0",
      "p-0",
      "bg-transparent",
      "overflow-visible",
      "text-on-surface",
      // Docked, from 600px: a grid item in the nav track.
      // The `<aside>` keeps `popover="manual"` docked too (only its classes change): an author
      // `display` beats the browser's closed-popover `display: none`, and these undo the popover
      // box (fixed, inset 0, fit-content size).
      "sm:data-[docked=true]:flex",
      "data-[docked=true]:static",
      "data-[docked=true]:size-auto",
      "data-[docked=true]:min-h-0",
      // e-store's and the reference app's `me-1`: 4px before the primary pane.
      "data-[docked=true]:me-1",
      "data-[docked=true]:min-w-0",
      // Slide, not reflow (`layout.css` "Slide, not reflow", NEW 2026-11-24): the track clips a
      // card of the final width (the track less the 4px `me-1`), riding on the track's moving END
      // edge, so the rows slide out from behind the rail instead of re-wrapping at each width.
      "data-[docked=true]:layout-slide",
      "data-[docked=true]:justify-end",
      "data-[docked=true]:[--layout-slide-size:calc(var(--layout-drawer-panel-width)-var(--spacing))]",
      // Floating, from 600px: shown while open (a bare `flex` would show the closed popover).
      "sm:data-[docked=false]:open:flex",
      "data-[docked=false]:fixed",
      "data-[docked=false]:inset-auto",
      "data-[docked=false]:w-(--layout-drawer-panel-width)",
      // Top layer: from the app bar's foot (inline `top`) to the scaffold's bottom row, the
      // panes' own edges; in a short window the full height (`layout.css`).
      "data-[docked=false]:h-auto",
      "data-[docked=false]:bottom-[var(--layout-scaffold-bottom,var(--layout-edge-bottom))]",
    ],
    // The card: e-store's `--layout-drawer-bg`, floating with a shadow (ours: level 2, as a menu).
    drawerCard: [
      "relative",
      "z-10",
      "flex",
      "min-h-0",
      "w-full",
      "flex-1",
      "flex-col",
      "overflow-hidden",
      "group-data-[docked=true]/drawer:layout-slide-content",
      // Floating only: the card, with the pane's corners (`--layout-pane-radius`, `layout.css`).
      // Docked it has NO surface, corners or shadow: it sits on the scaffold's surface beside
      // the rail, as e-store's (`layout.tsx` ~1874-1882) and the reference app's (vendure
      // `layout.tsx` 1024-1036) docked drawer (owner 2026-11-23).
      "group-data-[docked=false]/drawer:rounded-(--layout-pane-radius)",
      "group-data-[docked=false]/drawer:bg-(--layout-drawer-bg)",
      "group-data-[docked=false]/drawer:shadow-2",
    ],
    // e-store's chat-bubble pointer: a 12px square turned 45deg, half under the card's edge.
    drawerArrow: [
      "absolute",
      "-inset-s-1.5",
      "z-0",
      "size-3",
      "rotate-45",
      "bg-(--layout-drawer-bg)",
      "shadow-2",
    ],
    // The floating / docked card's list: 12dp from the card's top edge, as from its sides.
    // Under its fixed header (2026-11-25): no top inset (the 64dp header is the top inset, as a
    // pane's header is), and the scrollbar track starts AT the header's edge, as a pane's does
    // (`.scrollbar-pane:has(> .pane-header-bleed)` gives a pane the header's height; here the
    // header is outside the scroller, so the start margin is 0). The end keeps the 20dp margin
    // off the card's rounded corner.
    drawerCardBody: ["[--scrollbar-track-margin-start:0px]"],
    // The standard drawer has no header: 12dp from its top edge, as from its sides.
    drawerStandardBody: ["pt-(--layout-drawer-inset)"],
    // The drawer's HEADLINE (M3 navigation drawer anatomy "Headline", material-web v0_192
    // `headline-*` = title-small, `headline-color` = on-surface-variant, read 2026-11-24): a
    // section's name above its children in the compact modal drawer and the standard one
    // (e-store's `navDrawerSectionVariants.headline`). Not a link. The floating / docked card's
    // section name is its fixed header since 2026-11-25 (`drawerHeader`).
    // On the rows' label line: 12dp inset + 16dp row padding = M3's 28dp left padding.
    drawerSection: [
      "flex",
      "h-14",
      "items-center",
      "ps-(--layout-drawer-row-inset)",
      "text-title-small",
      "text-on-surface-variant",
    ],
    // M3 guidelines (navigation-drawer, read 2026-11-24): "Dividers can be used to separate
    // groups of destinations" (full width, `outline-variant`). Between a section and its
    // siblings and before every group but the first: spacing and dividers carry the grouping,
    // not indentation. 8dp above and below (e-store's `navDrawerSectionVariants.divider` `my-2`).
    drawerDivider: ["my-2"],
    // A group of rows inside a section (e-store's `DrawerButtonExpandable`,
    // `navigation/nav-drawer-button.tsx`): a disclosure button with the label and a chevron,
    // then its rows, opening and closing with e-store's grid-rows transition (0fr to 1fr, 200ms
    // standard easing = M3 short4; none with reduced motion).
    // Its OWN look since 2026-11-24 (owner: "there is no hierarchy on the typography"): a
    // section label, not a destination. Google Chat's measured section headers (12px / 500, a
    // disclosure arrow; e-store `findings-from-seanperez-ui-port.md` 173) = M3 `label-medium`,
    // in `on-surface-variant`, 40dp high (e-store's `sm` row density), on the rows' label line.
    // M3 has no collapsible section header; its nearest part (the drawer headline, title-small)
    // is the same 14/500 as a row (label-large), so it could not rank below the rows' type.
    drawerGroupButton: [
      "group/drawer-group",
      "flex",
      "h-10",
      "w-full",
      "cursor-pointer",
      "items-center",
      "gap-3",
      "rounded-full",
      "ps-(--layout-drawer-row-inset)",
      "pe-(--layout-drawer-row-inset)",
      "text-start",
      "text-label-medium",
      "text-on-surface-variant",
      "outline-none",
      "hover:bg-on-surface/8",
      "focus-visible:outline-2",
      "focus-visible:outline-secondary",
    ],
    drawerGroupLabel: ["min-w-0", "flex-1", "truncate"],
    // A group that does not collapse (`collapsible: false`): M3's drawer subhead, the group
    // button's row and type without its button (no state layer, no chevron); a trailing
    // `action` icon button keeps the row 40dp (`IconButton` small).
    drawerSubhead: [
      "flex",
      "h-10",
      "w-full",
      "items-center",
      "gap-3",
      "ps-(--layout-drawer-row-inset)",
      "pe-1",
      "text-label-medium",
      "text-on-surface-variant",
    ],
    drawerGroupChevron: [
      "inline-flex",
      "shrink-0",
      "transition-transform",
      "duration-short-4",
      "ease-standard",
      "group-aria-expanded/drawer-group:rotate-180",
      "motion-reduce:transition-none",
    ],
    drawerGroupContent: [
      "grid",
      "grid-rows-[0fr]",
      "transition-[grid-template-rows]",
      "duration-short-4",
      "ease-standard",
      "data-[open=true]:grid-rows-[1fr]",
      "motion-reduce:transition-none",
    ],
    // `overflow: clip`, not `hidden`: it clips the rows while the row track grows but is no
    // scroll container (MDN `overflow`), so nothing in it can scroll or show a bar (2026-11-24).
    drawerGroupInner: ["flex", "min-h-0", "flex-col", "overflow-clip"],
    // The drawer's fixed HEADER (2026-11-25, owner: "the drawer should have its header so
    // contacts stays static up there in all the drawers including the floating"): the section's
    // name as the M3 headline (title-small, on-surface-variant) on the rows' label line (28dp),
    // in a row as tall as a pane's header (`--layout-pane-header`, 64dp), so the drawer's header
    // and the primary pane's header share one row. It does not scroll; the list below it does.
    // e-store's `DrawerPanel` header (`pane-header-flex`, title-small, `shrink-0`) above its
    // scrolling `<nav>`; e-store's divider under it is left out (our pane header has none).
    drawerHeader: [
      "layout-drawer-header-rulers",
      // The create FAB at its own width in the leading area (M3 extended FABs are 56 tall).
      "*:data-qds-fab:col-[leading]",
      // Navigation's own FAB rests at level 0, as the rail's (`railFab`): the card is the
      // floating surface (level 2), its FAB does not float above it again.
      "**:data-qds-fab:shadow-none",
      "**:data-qds-fab:hover:shadow-1",
      "**:data-qds-fab:focus-visible:shadow-none",
      "**:data-qds-fab:active:shadow-none",
      "text-title-small",
      "text-on-surface-variant",
    ],
    drawerHeaderTitle: ["col-[title]", "min-w-0", "truncate"],
    // The modal navigation drawer (below 600px only): a `Modal` on the start edge. Its bar's
    // inset puts the close button exactly where the app bar's menu button that opened it is.
    drawerModal: [
      "[--modal-sheet-width:min(var(--layout-drawer-width),85vw)]",
      "[--modal-bar-inset:var(--layout-margin)]",
    ],
    // Under the modal's fixed header row (`Modal.CloseTitleAction`, 64dp): the scrollbar track
    // starts at that row's edge, as the card's and a pane's do (2026-11-25).
    drawerModalBody: ["[--scrollbar-track-margin-start:0px]"],
    // The compact drawer's footer (e-store's nav drawer row 3, centred, `px-3`), holding the
    // large light / dark switch with `themeToggle: "rail"`. At the drawer's END (`mt-auto`, the
    // free space above it) and as far from the bottom edge as the rail's footer is
    // (`--layout-margin`, the rail's `rail-margin` row), so it sits where the rail's switch does
    // (owner 2026-11-24).
    drawerFooter: [
      "mt-auto",
      "flex",
      "shrink-0",
      "items-center",
      "justify-center",
      "px-3",
      "pt-4",
      "pb-(--layout-margin)",
    ],
    // The scrolling part, docked and modal. e-store's drawer list is a `scrollbar-pane` with the
    // default track margins (20px at each end), so the bar never touches the header or the edge.
    // `scrollbar-gutter: stable` (NEW 2026-11-24, not in e-store): the bar's 8px are kept even
    // while the list fits, so a group opening or closing past the drawer's height does not make
    // every row jump 8px when the bar comes or goes (MDN `scrollbar-gutter`; no effect with
    // overlay scrollbars, which take no room).
    drawerBody: [
      "layout-drawer-rulers",
      "min-h-0",
      "overflow-y-auto",
      "overscroll-contain",
      "scrollbar-pane",
      "scrollbar-gutter-stable",
    ],
    drawerList: ["grid"],
    // M3 navigation drawer row: 56dp, full round, label-large; the current one is tinted.
    drawerRow: [
      "flex",
      "h-(--layout-drawer-row-height)",
      "items-center",
      "gap-3",
      "rounded-full",
      "ps-(--layout-drawer-row-inset)",
      "pe-(--layout-drawer-row-inset)",
      // A child row WITH an icon starts on its section's headline / group header line (M3:
      // section labels sit on the rows' line); its icon sets it apart. One with NO icon is
      // indented 12dp (e-store's expandable children, `nav-drawer-button.tsx`
      // `padding-inline-start: 0.75rem`), so it does not read as the headline above it. The
      // old 52dp indent lined up with a parent icon that is never drawn (2026-11-24).
      "data-nested:not-has-data-qds-icon:ps-7",
      "text-label-large",
      "text-on-surface-variant",
      "outline-none",
      "hover:bg-on-surface/8",
      "focus-visible:outline-2",
      "focus-visible:outline-secondary",
      "aria-[current=page]:bg-secondary-container",
      "aria-[current=page]:text-on-secondary-container",
      // material-web v0_192 `active-label-text-weight` = label-large-weight-prominent (bold).
      "aria-[current=page]:[font-weight:var(--text-label-large-prominent--font-weight)]",
    ],

    pane: [
      "scaffold-body",
      "layout-pane-rulers",
      "min-w-0",
      "overflow-y-auto",
      "bg-surface",
      "outline-none",
      // e-store's pane TV (`sm:rounded-xl`, compact `sm:rounded-lg`) as one variable:
      // `--layout-pane-radius` (`layout.css`), square below 600px.
      "rounded-(--layout-pane-radius)",
      // Square below 600px: nothing to clear there.
      "scrollbar-pane",
      "max-sm:[--scrollbar-track-margin:0px]",
      // Below 600px the supporting pane fills this cell while open (`supportingPane`). Invisible,
      // not `display: none`: the pane keeps its box, so its visible tasks still start (the map filling
      // Devices, 2026-12-11) and its scroll position is kept (m3-hierarchy H3).
      "support-sheet:in-data-[support=expanded]:invisible",
    ],
    // List-detail (NEW 2026-11-24): `Layout.ListDetail` is the container the two-pane switch
    // reads (43rem: the list's 360 + the 24 spacer + a 304 detail; the primary track at an 840px
    // window with nothing beside it measured 696px). Which pane shows in single-pane comes from
    // `data-view` (rule L19). The back arrow and the `<main>`'s surface: `layout.css`.
    // ONE element: the grid of the two panes (2026-11-29, owner: "flatten the nesting"; it was a
    // container div around a grid div). The size container it reads is the `<main>` around it
    // (`layout.css` "List-detail": an element cannot query its own size).
    listDetail: [
      "group/ld",
      "relative",
      "row-[title-start/body-end]",
      "grid",
      "min-h-0",
      "grid-cols-[minmax(0,1fr)]",
      "grid-rows-[minmax(0,1fr)]",
      "gap-x-(--layout-pane-spacer)",
      "@min-[43rem]/list-detail:grid-cols-[var(--layout-pane-fixed)_minmax(0,1fr)]",
    ],
    // The two panes: each a `surface` card with the pane radius (square below 600px), as the
    // scaffold's own panes; each scrolls itself on the pane rulers.
    listPane: [
      "layout-pane-rulers",
      "scrollbar-pane",
      "max-sm:[--scrollbar-track-margin:0px]",
      "min-h-0",
      "min-w-0",
      "overflow-y-auto",
      "bg-surface",
      "rounded-(--layout-pane-radius)",
      "@max-[43rem]/list-detail:group-data-[view=detail]/ld:hidden",
      "col-start-1",
      "row-start-1",
    ],
    detailPane: [
      "layout-pane-rulers",
      "scrollbar-pane",
      "max-sm:[--scrollbar-track-margin:0px]",
      "min-h-0",
      "min-w-0",
      "overflow-y-auto",
      "bg-surface",
      "rounded-(--layout-pane-radius)",
      "@max-[43rem]/list-detail:group-data-[view=list]/ld:hidden",
    ],
    paneHeader: ["pane-header-bleed", "bg-surface"],
    // The header row is a grid of three areas, the app bar's line names (`layout-appbar-rulers`):
    // leading (Back, an image, the collapsed create FAB) | title | trailing (the actions). It sits
    // on the pane's content column, so its ends are the pane's margins (owner 2026-12-13: "the
    // leading area is for the buttons, the middle one for the title; if there is no button you
    // put it on the title"; RULE 3 audit, all three agents). An empty leading area is 0 wide, so
    // the title starts on the margin line. Gaps are the items' own end / start margin, so a part
    // the page hides (Back in two-pane mode, a leading image by container query) leaves none.
    paneHeaderRow: [
      "grid",
      "grid-cols-[[leading-start]_auto_[leading-end_title-start]_minmax(0,1fr)_[title-end_trailing-start]_auto_[trailing-end]]",
      "min-w-0",
      "items-center",
      // A create FAB among the actions (the drawer's, collapsed) rests at level 0, as the rail's
      // and the drawer header's (`railFab`, `drawerHeader`): the pane header does not float.
      "**:data-qds-fab:shadow-none",
      "**:data-qds-fab:hover:shadow-1",
      "**:data-qds-fab:focus-visible:shadow-none",
      "**:data-qds-fab:active:shadow-none",
      // On paper the title stays, its controls (Back, actions) go (2026-11-25).
      "print:[&_:is(button,a)]:hidden",
    ],
    // The title truncates with an ellipsis but keeps a readable minimum (6rem, about seven
    // characters of title-large): actions that do not fit are the host's to move into an overflow
    // menu (M3 app bars), never the title's to absorb down to one letter (2026-11-25, owner).
    paneTitle: [
      "col-[title]",
      "min-w-24",
      "truncate",
      "text-title-large",
      "text-on-surface",
      // `Layout.PaneHeader hideTitle`: named for screen readers only.
      "data-hide-title:sr-only",
      "data-hide-title:min-w-0",
    ],
    // The leading area: Back, then `Layout.PaneHeader leading` (an avatar or image, M3 app bar
    // "image"; or the drawer's create FAB, collapsed). It starts on the margin line, as the list
    // rows' leading element and the drawer header's create (owner 2026-12-13: one lead line).
    paneLeading: ["col-[leading]", "flex", "items-center", "*:shrink-0", "*:me-2"],
    // The trailing area: the actions (the default slot) and the full-screen button.
    paneTrailing: ["col-[trailing]", "flex", "items-center", "*:shrink-0", "*:ms-2"],
    // Title over subtitle (M3 small app bar with subtitle: still 64dp).
    paneTitleBlock: [
      "col-[title]",
      "flex",
      "min-w-24",
      "flex-col",
      "data-hide-title:sr-only",
      "data-hide-title:min-w-0",
    ],
    paneTitleInBlock: ["truncate", "text-title-large", "text-on-surface"],
    // M3 app bar subtitle: label-medium (12/16, 500, 0.5 tracking), on-surface-variant.
    paneSubtitle: ["truncate", "text-label-medium", "text-on-surface-variant"],

    // The supporting pane is ONE `<aside>`: from 600px a pane in the support track, below 600px
    // the primary pane's cell while open (`display: none` while closed there).
    supportingPane: [
      "scaffold-support",
      "hidden",
      "flex-col",
      "min-w-0",
      "overflow-hidden",
      "text-on-surface",
      "outline-none",
      // From 600px: a pane in the support track. Slide, not reflow (`layout.css`, NEW
      // 2026-11-24): the `<aside>` only clips; its panel (below) is the 320dp surface, riding on
      // the track's moving START edge, so it slides in from behind the companion rail. It is
      // laid out at every state and HIDDEN while collapsed with `visibility`, delayed by the
      // track's 300ms: visibility interpolates as visible until the end (CSS Transitions), so
      // the pane stays on show while its track closes and turns hidden after, in every engine
      // (no `display` / `overlay` discrete transition, rule L26). Hidden, it is out of the
      // focus order and the accessibility tree.
      "relative",
      "support-pane:layout-slide",
      "support-pane:[--layout-slide-size:var(--layout-support-expanded)]",
      // `--field-bg` (the floated label's patch) follows the fill. The `.bg-surface*` rules in
      // `tokens/utilities.css` match the plain class only, not `md:` / `max-md:` variants.
      "support-pane:[--field-bg:var(--color-surface)]",
      "support-pane:flex",
      "support-pane:data-[expanded=false]:invisible",
      "support-pane:transition-[visibility]",
      "support-pane:duration-medium-2",
      "support-pane:motion-reduce:transition-none",
      // Below 600px it fills the primary pane's cell while open, and the primary pane comes
      // back when it closes. Same cell as `scaffold-body`.
      "support-sheet:data-[expanded=true]:flex",
      "support-sheet:col-[frame-start/frame-end]",
    ],
    // The part that scrolls: the pane's header and its body, on the pane ruler grid.
    // FROM E-STORE (`panel` + `content`, aligned 2026-12-08, owner): the panel is the ruler grid
    // and does NOT scroll: the header is its title row, `supportContent` its body row and the only
    // scroller, so the scrollbar starts under the header (no sticky header, no track margin).
    // The body row is the panel's height (e-store's `scroll="content"`, which its contacts uses).
    supportPanel: [
      "layout-pane-rulers",
      "min-h-0",
      "flex-1",
      "overflow-hidden",
      "[--layout-pane-rulers-body:minmax(0,1fr)]",
      "pb-0!",
      // From 600px the panel is the pane's surface, of its final width (see `supportingPane`).
      "support-pane:layout-slide-content",
      "rounded-(--layout-pane-radius)",
      "bg-surface",
    ],
    // The body row: inset to inset on the panel's columns (subgrid), each child on the content
    // column; the bottom inset inside the scroller, so the last row scrolls clear of the edge.
    supportContent: [
      // `!`: the ruler grid's `> :not(.pane-header-bleed)` rule (0,2,0) puts every other child on
      // the content column; the body row runs inset to inset, as the header does.
      "col-[inset-start/inset-end]!",
      "grid",
      // The ruler grid's own columns, inherited, not `subgrid`: WebKit drops a subgrid's tracks
      // once it scrolls (the panel's body ran flush to its edges whenever its content overflowed,
      // measured 2026-12-12 at 1280 x 746). It spans inset to inset, so the tracks are the same.
      "[grid-template-columns:inherit]",
      "content-start",
      "min-h-0",
      "min-w-0",
      "overflow-y-auto",
      "overscroll-contain",
      "scrollbar-pane",
      "pb-[max(var(--layout-margin),var(--layout-pane-safe-bottom,0px))]",
      "*:col-[pane-start/pane-end]",
      "*:min-w-0",
    ],
    // The pane header takes the panel's surface.
    // Below 600px, where the companion rail is hidden: the companions as a tab row at the top
    // of the sheet (e-store's `CompanionTabs`). Hidden from 600px, where the rail is shown.
    sheetTabs: [
      "flex",
      "shrink-0",
      "border-b",
      "border-outline-variant",
      "sm:hidden",
    ],
    // One tab: the rail's 48 x 32 pill over a label-medium label, in a 64px row.
    sheetTab: [
      "group/companion",
      "flex",
      "h-16",
      "min-w-0",
      "flex-1",
      "flex-col",
      "items-center",
      "justify-center",
      "gap-1",
      "text-on-surface-variant",
      "cursor-pointer",
      "outline-none",
    ],
    sheetTabLabel: [
      "max-w-full",
      "truncate",
      "text-label-medium",
      "group-aria-selected/companion:text-on-surface",
    ],

    companionRail: [
      "scaffold-trail",
      "hidden",
      "w-(--layout-trail-width)",
      "layout-trail-rulers",
      // From 600px always laid out (its toggle lives in it); hidden, the column is 0 wide and
      // only the toggle shows, as the peeking tab at the screen's edge.
      "sm:grid",
      "data-[shown=false]:w-0",
    ],
    // The companions: the rows between the inset and the toggle; they scroll when the window is
    // short (a phone on its side), as the rail's destinations do.
    companionList: [
      "row-[tabs]",
      "grid",
      "auto-rows-max",
      "justify-items-center",
      "content-start",
      "min-h-0",
      "overflow-y-auto",
      "overscroll-contain",
      "[scrollbar-width:none]",
      "in-data-[shown=false]:invisible",
    ],
    // The side panel's ONE toggle, fixed at the bottom end (e-store's, after Google Calendar).
    // Rail shown: a 40dp circle on the rail's column. Rail hidden: a 48 x 40 tab on the
    // viewport edge that peeks 24px and slides out on hover or focus.
    sideToggle: [
      "group/side",
      "print:hidden",
      // Fixed in both states (so it slides between them): over the companion rail's bottom row
      // (`layout-trail-rulers` row `toggle`, kept clear of the companions), on the rail's
      // bottom margin, as light / dark is in the main rail.
      "fixed",
      "inset-e-(--safe-inline-end)",
      "bottom-[var(--layout-rail-margin-bottom,max(var(--layout-margin),var(--safe-bottom)))]",
      "z-(--z-scaffold-side-toggle)",
      "h-10",
      "w-12",
      // 48 x 40 to the eye, 48 x 48 to the pointer (M3).
      "touch-target",
      "cursor-pointer",
      "outline-none",
      "transition-transform",
      "duration-300",
      "ease-standard",
      "motion-reduce:transition-none",
    ],
    // The rail's hide / show button, from 600px: hidden, the tab peeks 24px.
    sideToggleRail: [
      "hidden",
      "sm:block",
      // Peeks from the end edge: the slide is mirrored in right-to-left (L10).
      "not-aria-expanded:translate-x-6",
      "rtl:not-aria-expanded:-translate-x-6",
      "not-aria-expanded:hover:translate-x-0",
      "not-aria-expanded:focus-visible:translate-x-0",
    ],
    // The collapsed tab: the brightest surface, raised one step (elevation level 1).
    sideToggleShape: [
      "absolute",
      "inset-y-0",
      "inset-s-0",
      "w-10",
      "rounded-full",
      "transition-[width,border-radius,background-color,box-shadow]",
      "duration-300",
      "ease-standard",
      "motion-reduce:transition-none",
      "group-focus-visible/side:outline-2",
      "group-focus-visible/side:outline-secondary",
      "group-aria-expanded/side:group-hover/side:bg-on-surface/8",
      "group-not-aria-expanded/side:w-12",
      "group-not-aria-expanded/side:rounded-e-none",
      "group-not-aria-expanded/side:bg-surface-bright",
      "group-not-aria-expanded/side:shadow-1",
      "group-not-aria-expanded/side:group-hover/side:bg-surface-container-high",
      "group-not-aria-expanded/side:group-focus-visible/side:bg-surface-container-highest",
    ],
    sideToggleIcon: [
      "absolute",
      "inset-y-0",
      "inset-s-0",
      "flex",
      "w-10",
      "items-center",
      "justify-center",
      "text-on-surface-variant",
      "transition-transform",
      "duration-300",
      "ease-standard",
      "motion-reduce:transition-none",
      "group-not-aria-expanded/side:rotate-180",
      // Mirrored in right-to-left (L10, 2026-11-25): the rail sits on the left there, so the
      // chevron must point at the left edge while it shows (it pointed into the page).
      "rtl:-scale-x-100",
    ],
    // A 56 x 48 row holding a 48 x 32 pill. e-store's rows are 44 high; 48 meets M3's touch
    // target without rows overlapping.
    companionTab: [
      "group/companion",
      "grid",
      "h-12",
      "w-14",
      "place-items-center",
      "text-on-surface-variant",
      "cursor-pointer",
      "outline-none",
    ],
    companionPill: [
      "relative",
      "grid",
      "h-8",
      "w-12",
      "place-items-center",
      "rounded-full",
      "before:absolute",
      "before:inset-0",
      "before:rounded-[inherit]",
      "before:opacity-0",
      "before:content-['']",
      // M3 state layers (icon-button and navigation-rail specs): hover 8%, focus and press on
      // top of it. The layer's colour is the variant's (`emphasis` below).
      "group-hover/companion:before:opacity-hover",
      "group-focus-visible/companion:before:opacity-focus",
      "group-active/companion:before:opacity-pressed",
      "group-focus-visible/companion:outline-2",
      "group-focus-visible/companion:outline-secondary",
    ],
    // `LayoutCompanion.iconSelected`: both icons are rendered, CSS shows one, from the same
    // `aria-pressed` (rail) / `aria-selected` (compact sheet tabs) the pill's colours follow.
    // Hidden for the selected icon only when there is one after it (`not-only`).
    companionIconRest: [
      "group-aria-pressed/companion:not-only:hidden",
      "group-aria-selected/companion:not-only:hidden",
    ],
    companionIconSelected: [
      "hidden",
      "group-aria-pressed/companion:block",
      "group-aria-selected/companion:block",
    ],

    footer: [
      "scaffold-footer",
      "layout-footer-rulers",
      "text-center",
      "text-body-medium",
      // `on-surface-variant`: M3's low-emphasis TEXT role. `outline` is a border role and failed
      // Lighthouse color contrast here (3.84:1 against the 4.5:1 needed).
      "text-on-surface-variant",
    ],
  },
  variants: {
    /**
     * `LayoutCompanion.emphasis` (NEW 2026-11-24, not in e-store): the companion pill's colours.
     * Selected is the rail's `aria-pressed` and the compact sheet tab's `aria-selected`.
     * PROOFED 2026-11-24 in Chrome against m3.material.io:
     * - unset: navigation-rail/specs, active indicator `secondary-container`, icon
     *   `on-secondary-container`; inactive icon `on-surface-variant` (the button's colour).
     * - `primary`: at rest floating-action-button/specs' default colours (`primary-container` /
     *   `on-primary-container`, the rail's FAB); selected icon-buttons/specs' filled toggle,
     *   selected (`primary` / `on-primary`).
     * - `tonal`: at rest icon-buttons/specs' tonal default (`secondary-container` /
     *   `on-secondary-container`); selected the tonal toggle, selected (`secondary` /
     *   `on-secondary`).
     * The state layer is the content colour (`bg-current`), as M3's state layers are.
     */
    emphasis: {
      none: {
        companionPill: [
          "before:bg-on-surface",
          "group-aria-pressed/companion:bg-secondary-container",
          "group-aria-pressed/companion:text-on-secondary-container",
          // The same pill in the compact sheet's tabs.
          "group-aria-selected/companion:bg-secondary-container",
          "group-aria-selected/companion:text-on-secondary-container",
        ],
      },
      primary: {
        companionPill: [
          "before:bg-current",
          "bg-primary-container",
          "text-on-primary-container",
          "group-aria-pressed/companion:bg-primary",
          "group-aria-pressed/companion:text-on-primary",
          "group-aria-selected/companion:bg-primary",
          "group-aria-selected/companion:text-on-primary",
        ],
      },
      tonal: {
        companionPill: [
          "before:bg-current",
          "bg-secondary-container",
          "text-on-secondary-container",
          "group-aria-pressed/companion:bg-secondary",
          "group-aria-pressed/companion:text-on-secondary",
          "group-aria-selected/companion:bg-secondary",
          "group-aria-selected/companion:text-on-secondary",
        ],
      },
    },
  },
  defaultVariants: { emphasis: "none" },
});

/** Material 3 compact window size: no rails; the app bar's menu button and the modal drawer. */
const COMPACT_QUERY = "(width < 600px)";

/**
 * The compact modal drawer's destinations: `drawerItems`, or the rail's when there are none
 * (e-store's `navDrawerItems` fallback: below 600px the menu holds every destination).
 */
const compactList = (config: LayoutConfig): LayoutDrawerItem[] =>
  config.drawerItems?.length ? config.drawerItems : (config.railItems ?? []);

const hasChildren = (item: LayoutDrawerItem) => !!item.items?.length;

/** `href` is the page, or (not for "/") a page under it. */
const isWithin = (active: string, href: string) =>
  active === href || (href !== "/" && active.startsWith(href));

/**
 * The row is the page or holds it; a group (no `href` of its own), when any row inside it does.
 * Recursive since 2026-11-24 (groups inside a section, e-store's level-2 `items`).
 */
const holds = (item: LayoutDrawerItem, active: string): boolean =>
  (!!item.href && isWithin(active, item.href)) ||
  !!item.items?.some((child) => holds(child, active));

/** The destination is the page, or one of its children (at any depth) is. */
const sectionIsActive = (item: LayoutDrawerItem, active: string) =>
  item.href === active || !!item.items?.some((child) => holds(child, active));

/** Whether focus is inside the floating drawer (its card must not close under it). */
const focusInDrawer = (drawerId: string) =>
  !!document.getElementById(drawerId)?.contains(document.activeElement);

/* ------------------------------------------------------------------ */
/*  Root                                                               */
/* ------------------------------------------------------------------ */

export type LayoutRootProps = PropsOf<"div"> &
  LayoutConfig &
  ThemeProps & {
    /** The id of the primary pane. Defaults to "main-content". */
    mainId?: string;
    /** The id of the scaffold (the full-screen target). Defaults to "layout-scaffold". */
    scaffoldId?: string;
    /** The id of the floating / docked drawer. Defaults to "layout-drawer"; the modal one is `${drawerId}-modal`. */
    drawerId?: string;
    /** The id of the navigation rail. Defaults to "layout-rail". */
    railId?: string;
    /** The id of the supporting pane. Defaults to "layout-support". */
    supportId?: string;
    /** Whether the standard drawer is open in the nav track. Starts closed. e-store's name. */
    "bind:drawerOpen"?: Signal<boolean>;
    /** Whether the floating drawer is docked beside the rail. Starts floating. e-store's name. */
    "bind:drawerDocked"?: Signal<boolean>;
    /** Whether the supporting pane is shown. Starts closed. */
    "bind:supportExpanded"?: Signal<boolean>;
    /** Which companion (a `Layout.CompanionRail` app id) the supporting pane shows. */
    "bind:activeCompanion"?: Signal<string | null>;
    /** Whether the companion rail shows (its bottom button hides and shows it). Starts true. */
    "bind:trailShown"?: Signal<boolean>;
    /** The companion rail's id. */
    trailId?: string;
  };

/**
 * The scaffold grid, the skip link, and the layout and theme contexts for every part inside.
 * One `Layout.Root` per app. It owns all the layout state and takes the layout's content as
 * plain data props (`LayoutConfig`); the parts read both from context.
 */
const LayoutRoot = component$<LayoutRootProps>(
  ({
    mainId = "main-content",
    scaffoldId = "layout-scaffold",
    drawerId = "layout-drawer",
    railId = "layout-rail",
    supportId = "layout-support",
    "bind:drawerOpen": givenDrawerOpen,
    "bind:drawerDocked": givenDrawerDocked,
    "bind:supportExpanded": givenSupportExpanded,
    "bind:activeCompanion": givenActiveCompanion,
    "bind:trailShown": givenTrailShown,
    trailId = "layout-trail",
    // The layout's content, as data (`LayoutConfig`): parts read it from context.
    title,
    titleHref,
    activeHref,
    railItems,
    drawerTitle,
    drawerItems,
    companions,
    drawerType: givenDrawerType,
    drawer,
    themeToggle,
    layoutMode = "default",
    // The theme (`ThemeProps`): the root is also the theme provider.
    sourceColor,
    colorMode,
    "bind:color": givenColor,
    "bind:mode": givenMode,
    class: className,
    ...rest
  }) => {
    useThemeProvider({
      sourceColor,
      colorMode,
      "bind:color": givenColor,
      "bind:mode": givenMode,
    });
    const config = useComputed$<LayoutConfig>(() => ({
      title,
      titleHref,
      activeHref,
      railItems,
      drawerTitle,
      drawerItems,
      companions,
      drawerType: givenDrawerType,
      drawer,
      themeToggle,
      layoutMode,
    }));
    // Follows the `drawerType` prop (a CMS may change it); the rail's button may still switch
    // `modal` to `standard` until the prop changes (e-store's).
    const drawerType = useBoundSignal<LayoutDrawerType>(
      undefined,
      givenDrawerType ?? "modal",
      useComputed$(() => config.value.drawerType),
    );
    const drawerOpen = useBoundSignal(givenDrawerOpen, false);
    const drawerDocked = useBoundSignal(givenDrawerDocked, false);
    const hoveredRailHref = useBoundSignal<string | null>(undefined, null);
    const peek = useBoundSignal(undefined, { y: 0, start: 0 });
    const drawerModalOpen = useBoundSignal<boolean>(undefined, false);
    // No drawer items, no drawer (from 600px): the rail's menu button stays, disabled.
    const hasDrawer = useComputed$(() => !!config.value.drawerItems?.length);
    // The section the page is in: what the docked floating drawer shows.
    const activeSection = useComputed$(() =>
      (config.value.drawerItems ?? []).find(
        (item) =>
          hasChildren(item) &&
          sectionIsActive(item, config.value.activeHref ?? ""),
      ),
    );
    // The rail's menu button, per page (owner, 2026-11-24): floating, it docks the CURRENT
    // section, so it works only on a page inside one; elsewhere it stays, disabled, and hover
    // floats any section's card. NEW: e-store keeps it enabled on every page (its
    // `hasDrawerChildren` looks at all drawer items) and, docked outside a section, floats nothing.
    const menuEnabled = useComputed$(() =>
      drawerType.value === "floating" ? !!activeSection.value : hasDrawer.value,
    );
    // The dock CHOICE in force on this page: what `data-nav` shows, so CSS decides the track
    // (`layout.css` "Drawer auto-float") and the server-rendered page is right before any
    // JavaScript.
    const dockChoice = useComputed$(() =>
      !hasDrawer.value
        ? false
        : drawerType.value === "floating"
          ? drawerDocked.value && !!activeSection.value
          : drawerType.value === "standard" && drawerOpen.value,
    );
    // Drawer auto-float (NEW 2026-11-25, owner): whether a docked drawer leaves the panes their
    // minimum widths, as CSS decided it (`--layout-nav-fit` on the `[data-layout-nav-fit]` probe,
    // read by one ResizeObserver below). True until measured, as the server renders.
    const navRoom = useSignal(true);
    // The drawer is IN the nav track: the choice, when there is room. Every part keys off this
    // (the slide out, the floating card, hover); `drawerDocked` / `drawerOpen` keep the choice,
    // which comes back with the room.
    const docked = useComputed$(() => dockChoice.value && navRoom.value);
    // Short of room, whatever the choice: the rail's button then acts on the floating card
    // (floating) or the modal drawer (standard / modal) instead of the track.
    const navForced = useComputed$(() => hasDrawer.value && !navRoom.value);
    // iOS: keep a focused field above the on-screen keyboard (`utils/keyboard-reveal.ts`).
    useOnDocument(
      "focusin",
      $((event: Event) => revealFocusedField(event)),
    );
    // One observer on the probe, set up when the page starts (qwik-v2 skill: `qinit`, not
    // `useVisibleTask$`). It fires on observe, then only when the probe's width flips between 0
    // and the drawer's, so it does no work while the window is dragged inside one state.
    useOnDocument(
      "qinit",
      $(() => {
        const probe = document.querySelector<HTMLElement>(
          `[data-layout-nav-fit="${drawerId}"]`,
        );
        if (!probe || typeof ResizeObserver === "undefined") return;
        new ResizeObserver(() => {
          const room = probe.getBoundingClientRect().width > 0;
          if (navRoom.value !== room) navRoom.value = room;
        }).observe(probe);
      }),
    );
    const supportExpanded = useBoundSignal(givenSupportExpanded, false);
    // Below 600px an open supporting pane fills the primary pane's cell: start collapsed there,
    // so the page shows on load (a pane left expanded is server-rendered).
    useOnDocument(
      "qinit",
      $(() => {
        if (matchMedia(COMPACT_QUERY).matches) supportExpanded.value = false;
      }),
    );
    const activeCompanion = useBoundSignal<string | null>(
      givenActiveCompanion,
      null,
    );
    const trailShown = useBoundSignal(givenTrailShown, true);
    useContextProvider(layoutContextId, {
      trailId,
      trailShown,
      mainId,
      scaffoldId,
      drawerId,
      railId,
      supportId,
      config,
      drawerType,
      drawerOpen,
      drawerDocked,
      hoveredRailHref,
      peek,
      hasDrawer,
      activeSection,
      menuEnabled,
      docked,
      navForced,
      drawerModalOpen,
      supportExpanded,
      activeCompanion,
    });
    const styles = layoutVariants();

    // e-store's `Layout.Root` wraps its scaffold in `RippleProvider`: one set of document
    // listeners draws the ripple of every `data-ripple` host (List rows, Carousel items).
    return (
      <RippleProvider>
        <div
          {...rest}
          id={scaffoldId}
          class={[styles.root(), className]}
          data-nav={dockChoice.value ? "" : undefined}
          // Forced off the track for lack of room: what the drawer is instead (tests, styling).
          data-nav-effective={
            dockChoice.value && navForced.value
              ? drawerType.value === "floating"
                ? "floating"
                : "modal"
              : undefined
          }
          data-layout-mode={layoutMode}
          data-support={supportExpanded.value ? "expanded" : "collapsed"}
          data-trail={trailShown.value ? undefined : "hidden"}
          // The compact modal drawer left open while the window grows past 600px would keep the page
          // inert behind a rail that is now on show.
          window:onResize$={() => {
            // Not the modal a standard drawer opened for lack of room (auto-float, from 600px).
            if (
              drawerModalOpen.value &&
              !matchMedia(COMPACT_QUERY).matches &&
              !navForced.value
            ) {
              drawerModalOpen.value = false;
            }
          }}
        >
          <a href={`#${mainId}`} class={styles.skipLink()}>
            Skip to main content
          </a>
          <Slot />
          {/* Drawer auto-float: the probe that shows JavaScript what CSS decided. */}
          {hasDrawer.value && (
            <span
              aria-hidden="true"
              data-layout-nav-fit={drawerId}
              class="layout-nav-fit"
            />
          )}
          {/* The plain tooltip of every `data-tooltip` control (e.g. IconButton). */}
          <TooltipProvider />
        </div>
      </RippleProvider>
    );
  },
);

/* ------------------------------------------------------------------ */
/*  Menu button                                                        */
/* ------------------------------------------------------------------ */

export type LayoutMenuButtonProps = Omit<
  PropsOf<"button">,
  "children" | "onClick$"
> & {
  /** Its name while the drawer is closed. */
  label?: string;
  /** Its name while the drawer is open. */
  closeLabel?: string;
  /** The icon while the drawer is closed. */
  icon?: IconName;
  /** The icon while the drawer is open. */
  openIcon?: IconName;
};

/**
 * The compact menu button (e-store's app bar hamburger, `drawer="auto"`): opens and closes the
 * MODAL drawer, which lists every destination. `Layout.AppBar` shows it below 600px, where there
 * is no rail; the rail's own button is `Layout.Rail`'s.
 */
const LayoutMenuButton = component$<LayoutMenuButtonProps>(
  ({
    label = "Open menu",
    closeLabel = "Close menu",
    icon = "menu",
    openIcon = "menu_open",
    ...rest
  }) => {
    const layout = useContext(layoutContextId);
    const { drawerModalOpen } = layout;
    // Forced on with no modal drawer (`drawer="off"`, no destinations): nothing to point at.
    const controls = useComputed$(() => hasModalDrawer(layout.config.value));
    return (
      <IconButton
        {...rest}
        icon={drawerModalOpen.value ? openIcon : icon}
        label={drawerModalOpen.value ? closeLabel : label}
        aria-controls={controls.value ? `${layout.drawerId}-modal` : undefined}
        aria-expanded={controls.value ? drawerModalOpen.value : undefined}
        onClick$={() => {
          drawerModalOpen.value = !drawerModalOpen.value;
        }}
      />
    );
  },
);

/** e-store's `drawer="auto"`: a modal drawer (and its button) whenever there are destinations. */
const hasModalDrawer = (config: LayoutConfig) =>
  config.drawer !== "off" && compactList(config).length > 0;

/* ------------------------------------------------------------------ */
/*  App bar                                                            */
/* ------------------------------------------------------------------ */

export type LayoutAppBarProps = Omit<TopAppBarProps, "title"> & {
  /** The title. Defaults to `Layout.Root title`. */
  title?: string;
  /**
   * The menu button below 600px (it opens the modal drawer). Defaults to `Layout.Root drawer`:
   * shown whenever there are destinations (e-store's `drawer="auto"`).
   */
  menuButton?: boolean;
  /** The menu button's name. */
  menuLabel?: string;
  /** Below 600px, the side panel's opener (shown when there are companions): its icon. */
  sidePanelIcon?: IconName;
  /** Its name. */
  sidePanelLabel?: string;
};

/**
 * The top app bar in the scaffold: a `TopAppBar` above the panes, from the rail's end to the
 * far edge. Below 600px it holds the menu button and, with `Layout.Root themeToggle`, the theme
 * switch (the rail's controls, which is hidden there). The default slot takes trailing actions.
 */
const LayoutAppBar = component$<LayoutAppBarProps>(
  ({
    menuButton,
    menuLabel = "Open menu",
    sidePanelIcon = "right_panel_open",
    sidePanelLabel = "Show side panel",
    title,
    titleHref,
    class: className,
    ...rest
  }) => {
    const layout = useContext(layoutContextId);
    const styles = layoutVariants();
    return (
      <TopAppBar
        {...rest}
        title={title ?? layout.config.value.title ?? ""}
        titleHref={titleHref ?? layout.config.value.titleHref}
        class={[styles.appBar(), className]}
      >
        {(menuButton ?? hasModalDrawer(layout.config.value)) && (
          <LayoutMenuButton
            q:slot="leading"
            label={menuLabel}
            class={styles.appBarMenu()}
          />
        )}
        <Slot name="pane" q:slot="pane" />
        {layout.config.value.themeToggle === true && (
          <ThemeToggle size="sm" class={styles.appBarTheme()} />
        )}
        {/* Below 600px (no companion rail): the side panel's opener, a trailing app bar action
            (owner 2026-11-29: "move the side panel tab off the send buttons"; it was a tab
            peeking over the pane's bottom end). It opens the sheet on the open companion, or
            the first, as the companion rail does. M3 app bars: an avatar plus up to two icons
            on mobile (search, this). */}
        {(layout.config.value.companions?.length ?? 0) > 0 && (
          <IconButton
            class={styles.appBarSidePanel()}
            icon={sidePanelIcon}
            label={sidePanelLabel}
            aria-controls={layout.supportId}
            aria-expanded={layout.supportExpanded.value}
            onClick$={(_, element) => {
              const list = layout.config.value.companions ?? [];
              if (!list.some((c) => c.id === layout.activeCompanion.value)) {
                layout.activeCompanion.value = list[0].id;
              }
              showSupport(
                {
                  supportId: layout.supportId,
                  supportExpanded: layout.supportExpanded,
                },
                element,
              );
            }}
          />
        )}
        <Slot />
      </TopAppBar>
    );
  },
);

/* ------------------------------------------------------------------ */
/*  Navigation rail and its drawer                                     */
/* ------------------------------------------------------------------ */

export type LayoutRailProps = NavigationRailRootProps & {
  /** The menu button's name while the drawer is closed. e-store's text. */
  menuLabel?: string;
  /** Its name while the drawer is open. */
  closeMenuLabel?: string;
  /** Its name while the floating drawer floats (`drawerType="floating"`). e-store's text. */
  dockLabel?: string;
  /** Its name while the floating drawer is docked. */
  undockLabel?: string;
  /** Its icon while the drawer is closed / floating. */
  menuIcon?: IconName;
  /** Its icon while the drawer is open / docked. */
  menuOpenIcon?: IconName;
  /**
   * The app's key action: a FAB at the top of the rail, above the destinations (e-store's
   * `Layout.Rail fab`, `navigation/nav-rail.tsx` ~360-375). M3 navigation rail guidelines, read
   * 2026-11-24: "The menu icon and FAB should always be top-aligned"; a FAB nested in the rail
   * rests at elevation level 0. A standard (56dp) or small FAB fits the collapsed rail. Rendered
   * through `freshJsx` (e-store's Qwik rc workaround for JSX props). From 600px, as the rail.
   */
  fab?: JSXOutput;
};

/**
 * The navigation rail in the scaffold: a `NavigationRail` on the leading edge from 600px.
 * Destinations are `Layout.Root railItems`; the default slot takes more `Layout.RailItem`s.
 * Its menu button is e-store's (`nav-rail.tsx` `handleMenuTrigger$`): with `drawerType`
 * `floating` it docks and undocks the floating drawer, otherwise it opens and closes the standard
 * drawer in the nav track. With no `drawerItems` there is no drawer: the button stays, disabled;
 * floating, it is disabled too on a page outside every section (`menuEnabled`).
 * `Layout.Root themeToggle` puts the theme switch at its foot.
 */
const LayoutRail = component$<LayoutRailProps>(
  ({
    menuLabel = "Open menu",
    closeMenuLabel = "Close menu",
    dockLabel = "Dock drawer",
    undockLabel = "Undock drawer",
    menuIcon = "menu",
    menuOpenIcon = "menu_open",
    fab,
    class: className,
    onMouseLeave$,
    onFocusOut$,
    ...rest
  }) => {
    const layout = useContext(layoutContextId);
    const {
      drawerType,
      drawerOpen,
      drawerDocked,
      hoveredRailHref,
      peek,
      menuEnabled,
      docked,
      navForced,
      drawerModalOpen,
      activeSection,
    } = layout;
    const styles = layoutVariants();
    const floating = useComputed$(() => drawerType.value === "floating");
    // Drawer auto-float (NEW 2026-11-25, owner): short of room the button shows and toggles what
    // the drawer EFFECTIVELY is, never the dock choice (kept, it comes back with the room):
    // floating, the current section's card (as hover does); standard / modal, the modal drawer.
    const forcedFloat = useComputed$(() => navForced.value && floating.value);
    const forcedModal = useComputed$(
      () =>
        navForced.value &&
        !floating.value &&
        hasModalDrawer(layout.config.value),
    );
    // What the button shows as open: the docked floating drawer, or the open standard one.
    // e-store's: floating, the button shows the visitor's dock CHOICE (`drawerDocked`), which
    // persists across pages. On a page outside every section the docked track is just empty.
    // The button does nothing on this page (no drawer items, or floating outside every section):
    // never "open", whatever dock choice a page with a section left behind (2026-11-24).
    const menuOpen = useComputed$(() =>
      !menuEnabled.value
        ? false
        : forcedFloat.value
          ? !!activeSection.value &&
            hoveredRailHref.value === activeSection.value.href
          : forcedModal.value
            ? drawerModalOpen.value
            : floating.value
              ? drawerDocked.value
              : drawerType.value === "standard" && drawerOpen.value,
    );
    // Disabled: the plain menu name, not "Dock drawer" (a disabled button names nothing to dock).
    const menuName = useComputed$(() =>
      !menuEnabled.value
        ? menuLabel
        : forcedFloat.value || forcedModal.value
          ? menuOpen.value
            ? closeMenuLabel
            : menuLabel
          : floating.value
            ? menuOpen.value
              ? undockLabel
              : dockLabel
            : menuOpen.value
              ? closeMenuLabel
              : menuLabel,
    );
    // The drawer item a rail destination opens in the floating drawer, by `href`.
    // A destination with a sub-navigation (a drawer item of the same `href` with children) is
    // the page's SECTION when the page is one of its children: `"section"`, never a second
    // `aria-current="page"` beside the drawer's row.
    const currentOf = (href: string) => {
      const active = layout.config.value.activeHref ?? "";
      const section = (layout.config.value.drawerItems ?? []).find(
        (item) => item.href === href && hasChildren(item),
      );
      if (section) return sectionIsActive(section, active) ? "section" : false;
      return href === active;
    };

    // A destination hovered or focused: its children float in the drawer, the arrow at its pill
    // (e-store's `hoveredRailHref`; the arrow is measured here instead of e-store's per-density
    // item pitch).
    const peekAt$ = $((href: string, element: HTMLElement) => {
      // Docked IN THE NAV TRACK (the choice on a page inside a section): hover never floats a
      // card (e-store's, owner 2026-11-10). On a page outside every section the choice cannot
      // dock anything, so hover floats any section's card (owner 2026-11-24; e-store floats
      // nothing there while the choice is docked).
      if (docked.value) return;
      // Focus in the card: the pointer passing over the rail must not swap it from under focus.
      if (focusInDrawer(layout.drawerId)) return;
      hoveredRailHref.value = href;
      const pill = element.querySelector("[data-rail-pill]") ?? element;
      const box = pill.getBoundingClientRect();
      const rail = (element.closest("nav") ?? element).getBoundingClientRect();
      const rtl = getComputedStyle(element).direction === "rtl";
      peek.value = {
        y: box.top + box.height / 2,
        start: rtl ? window.innerWidth - rail.left : rail.right,
      };
    });

    return (
      <NavigationRail.Root
        {...rest}
        id={layout.railId}
        data-layout-rail=""
        class={[styles.rail(), className]}
        // e-store's: leaving the rail closes the floating drawer, unless the pointer went into it.
        // Ours: not while focus is in the card (closing it would drop focus to the page).
        onMouseLeave$={[
          $((event: MouseEvent) => {
            const to = event.relatedTarget as Element | null;
            if (to?.closest?.(`#${layout.drawerId}`)) return;
            if (focusInDrawer(layout.drawerId)) return;
            hoveredRailHref.value = null;
          }),
          onMouseLeave$,
        ]}
        // So does focus leaving both (ours: e-store clears it only on Escape).
        onFocusOut$={[
          $((event: FocusEvent) => {
            const to = event.relatedTarget as Element | null;
            if (to?.closest?.(`#${layout.drawerId}, #${layout.railId}`)) return;
            hoveredRailHref.value = null;
          }),
          onFocusOut$,
        ]}
      >
        <IconButton
          q:slot="header"
          icon={menuOpen.value ? menuOpenIcon : menuIcon}
          label={menuName.value}
          // Nothing to open or dock on this page (`menuEnabled`): the button stays (owner
          // 2026-11-23), native `disabled`, so Tab skips it and a click does nothing.
          disabled={!menuEnabled.value}
          aria-controls={
            menuEnabled.value
              ? forcedModal.value
                ? `${layout.drawerId}-modal`
                : layout.drawerId
              : undefined
          }
          aria-expanded={menuEnabled.value ? menuOpen.value : undefined}
          onClick$={async () => {
            if (!menuEnabled.value) return;
            // Short of room (auto-float): the card or the modal, the choice untouched.
            if (forcedFloat.value) {
              const href = activeSection.value?.href;
              if (!href || menuOpen.value) {
                hoveredRailHref.value = null;
                return;
              }
              const destination = document.querySelector<HTMLElement>(
                `#${layout.railId} a[href="${CSS.escape(href)}"]`,
              );
              if (destination) await peekAt$(href, destination);
              return;
            }
            if (forcedModal.value) {
              drawerModalOpen.value = !drawerModalOpen.value;
              return;
            }
            if (drawerType.value === "floating") {
              drawerDocked.value = !drawerDocked.value;
              hoveredRailHref.value = null;
            } else {
              // e-store's: the rail's button turns a modal drawer into the standard one.
              drawerType.value = "standard";
              drawerOpen.value = !drawerOpen.value;
            }
          }}
        />
        {fab && (
          <div data-layout-rail-fab="" class={styles.railFab()}>
            {freshJsx(fab)}
          </div>
        )}
        {layout.config.value.railItems?.map((item) => (
          <NavigationRail.Item
            key={item.href}
            href={item.href}
            icon={item.icon}
            label={item.label}
            prefetchBundles={item.prefetchBundles}
            current={currentOf(item.href)}
            onMouseEnter$={(_, element) => peekAt$(item.href, element)}
            onFocus$={(_, element) => {
              // Focus given back by the drawer's Escape: do not reopen it.
              if (element.hasAttribute("data-no-peek")) {
                element.removeAttribute("data-no-peek");
                return;
              }
              return peekAt$(item.href, element);
            }}
          />
        ))}
        <Slot />
        {layout.config.value.themeToggle && <ThemeToggle q:slot="footer" />}
      </NavigationRail.Root>
    );
  },
);

export type LayoutDrawerItemProps = PropsOf<"a"> & {
  /** Marks the row the visitor is on. */
  current?: boolean;
  /** When the row's `Link` prefetches the destination's bundles (the router's prop). */
  prefetchBundles?: PrefetchStrategy;
  /** A child row (a destination's sub-navigation): starts on its parent's label line. */
  nested?: boolean;
};

/** A row of the navigation drawer, for rows the host renders itself. */
const LayoutDrawerItemRow = component$<LayoutDrawerItemProps>(
  ({ current = false, nested = false, class: className, ...rest }) => {
    // The router's `Link` (e-store's `nav-drawer-link.tsx`): no full page load.
    return (
      <Link
        {...rest}
        aria-current={current ? "page" : undefined}
        data-nested={nested ? "" : undefined}
        class={[layoutVariants().drawerRow(), className]}
      >
        <Slot />
      </Link>
    );
  },
);

const drawerRel = (item: LayoutDrawerItem) =>
  item.external ? "external" : undefined;

/**
 * A group of drawer rows that opens and closes (e-store's `DrawerButtonExpandable`,
 * `navigation/nav-drawer-button.tsx`, ported 2026-11-24 for the Messages app's sections): a
 * `<button aria-expanded aria-controls>` row with the label and an `expand_more` chevron that
 * turns, then the rows, revealed by a grid-rows transition. Its own component so its open state
 * is a stable hook (e-store's reason). Differs from e-store: starts open when `item.open` (NEW;
 * e-store opens only a group holding the page, which we also do), and the closed rows are
 * `inert` (e-store leaves them in the Tab order while collapsed to 0px).
 */
const LayoutDrawerGroup = component$<{
  item: LayoutDrawerItem;
  nested: boolean;
  activeHref: string;
}>(({ item, nested, activeHref }) => {
  const styles = layoutVariants();
  const open = useSignal(!!item.open || holds(item, activeHref));
  // `useId`: the docked and the compact modal drawer both render the same groups.
  const uid = useId();
  const contentId = `${uid}-rows`;
  // A subhead (`collapsible: false`): a heading over rows that are always shown. `role="group"`
  // named by the heading, so a screen reader hears "Labels, group" on entering its rows.
  if (item.collapsible === false)
    return (
      <div
        data-layout-drawer-group=""
        data-subhead=""
        role="group"
        aria-labelledby={`${uid}-head`}
      >
        <div class={styles.drawerSubhead()}>
          <span id={`${uid}-head`} class={styles.drawerGroupLabel()}>
            {item.label}
          </span>
          {item.action && (
            <IconButton
              type="link"
              href={item.action.href}
              icon={item.action.icon}
              label={item.action.label}
            />
          )}
        </div>
        <div class={styles.drawerGroupInner()}>
          {(item.items ?? []).map((child) => (
            <LayoutDrawerItemRow
              key={`child:${child.href ?? child.label}`}
              href={child.href}
              rel={drawerRel(child)}
              prefetchBundles={child.prefetchBundles}
              nested
              current={!!child.href && child.href === activeHref}
            >
              {child.icon && <Icon name={child.icon} />}
              {child.label}
            </LayoutDrawerItemRow>
          ))}
        </div>
      </div>
    );
  return (
    <div data-layout-drawer-group="">
      <button
        type="button"
        aria-expanded={open.value}
        aria-controls={contentId}
        data-nested={nested ? "" : undefined}
        class={styles.drawerGroupButton()}
        onClick$={() => {
          open.value = !open.value;
        }}
      >
        <span class={styles.drawerGroupLabel()}>{item.label}</span>
        <span aria-hidden="true" class={styles.drawerGroupChevron()}>
          {/* e-store's `expandIcon` at `size="sm"` (20dp). */}
          <Icon name="expand_more" size="sm" />
        </span>
      </button>
      <div
        id={contentId}
        data-open={open.value ? "true" : "false"}
        class={styles.drawerGroupContent()}
        inert={!open.value}
      >
        <div class={styles.drawerGroupInner()}>
          {(item.items ?? []).map((child) => (
            <LayoutDrawerItemRow
              key={`child:${child.href ?? child.label}`}
              href={child.href}
              rel={drawerRel(child)}
              prefetchBundles={child.prefetchBundles}
              nested
              current={!!child.href && child.href === activeHref}
            >
              {/* A child's own icon is drawn (2026-11-24): with the header text-only, the
                  rows' icons are what sets them apart from it (M3 rows: optional icon). */}
              {child.icon && <Icon name={child.icon} />}
              {child.label}
            </LayoutDrawerItemRow>
          ))}
        </div>
      </div>
    </div>
  );
});

export type LayoutDrawerProps = Omit<PropsOf<"aside">, "popover"> & {
  /** The modal drawer's title and name. Defaults to `Layout.Root drawerTitle`, else "Menu". */
  header?: string;
  /** The modal drawer's close button name. */
  closeLabel?: string;
  /** The modal drawer's close icon: it sits where the menu button that opened it is. */
  closeIcon?: IconName;
  /** The standard drawer's name, and the floating one's when no section is on show. */
  panelLabel?: string;
  /**
   * A section's `create` action without an `href` was pressed: the section's `href`. NEW
   * 2026-12-01 (`LayoutDrawerItem.create`).
   */
  onCreate$?: QRL<(sectionHref: string) => void>;
};

/**
 * The navigation drawer, e-store's types (`Layout.Root drawerType`):
 *
 * - `standard` (or `modal` once the rail's menu button is used): from 600px, every drawer item
 *   in the nav track beside the rail, opened and closed by the rail's menu button.
 * - `floating`: from 600px, a card beside the rail with the children of the hovered or focused
 *   destination (a `popover="manual"` with a pointer arrow), or, docked by the rail's menu
 *   button, the current section's children in the nav track.
 * - Below 600px, always: the modal drawer opened by the app bar's menu button, with every
 *   destination (`drawerItems`, else `railItems`) and their children (e-store's `drawer="auto"`).
 *
 * With no `drawerItems` nothing is rendered from 600px.
 */
const LayoutDrawer = component$<LayoutDrawerProps>(
  ({
    header,
    closeLabel = "Close menu",
    closeIcon = "menu_open",
    panelLabel = "Navigation menu",
    onCreate$,
    class: className,
    onMouseLeave$,
    onFocusOut$,
    onClick$,
    "document:onKeyDown$": onDocumentKeyDown$,
    ...rest
  }) => {
    const layout = useContext(layoutContextId);
    const {
      drawerType,
      drawerModalOpen,
      hoveredRailHref,
      peek,
      hasDrawer,
      activeSection,
      docked,
      drawerId,
      railId,
    } = layout;
    const styles = layoutVariants();
    const panelRef = useSignal<HTMLElement>();
    const floating = useComputed$(() => drawerType.value === "floating");
    // Whether the drawer is laid out in the nav track: `docked`, but it stays true while the
    // track closes, so the drawer slides out behind the rail instead of vanishing first
    // (owner 2026-11-24; NEW, not in e-store, whose docked drawer also disappears at once). The
    // scaffold's track (`data-nav`) still follows `docked` at once. Its section is kept too, as
    // the page may have left the section that was docked.
    const inTrack = useSignal(false);
    const trackSection = useSignal<LayoutDrawerItem>();
    useTask$(({ track, cleanup }) => {
      const isDocked = track(() => docked.value);
      const section = track(() => activeSection.value);
      if (isDocked || isServer || !inTrack.value) {
        inTrack.value = isDocked;
        trackSection.value = isDocked ? section : undefined;
        return;
      }
      // Undocked: the exit. Not awaited (a task holds the render until it resolves).
      let current = true;
      cleanup(() => {
        current = false;
      });
      afterTrackTransition(document.getElementById(drawerId), () => {
        if (!current) return;
        inTrack.value = false;
        trackSection.value = undefined;
      });
    });
    // Floating and not docked: the hovered or focused destination's section, if it has children.
    const peekSection = useComputed$(() =>
      // Not while the section is docked in the nav track (nor while it slides out). Outside every
      // section the dock choice docks nothing, so the card floats on hover (owner 2026-11-24;
      // e-store floats nothing there while docked).
      !floating.value || docked.value || inTrack.value
        ? undefined
        : (layout.config.value.drawerItems ?? []).find(
            (item) => hasChildren(item) && item.href === hoveredRailHref.value,
          ),
    );
    // The last section the card floated, kept after it closes (2026-12-01, RULE 3 panel): the
    // card's rows stay MOUNTED while it is hidden. Unmounting them closed a card whose link was
    // just clicked before the router's `Link` had navigated: its click handler is queued (always
    // async), Qwik skips a handler whose element is no longer connected (`core.mjs`
    // `runEventHandlerQRL`), and `preventDefault` had already stopped the browser's own
    // navigation, so nothing happened. A hidden popover is `display: none`: nothing shows or
    // takes focus.
    const lastPeek = useSignal<LayoutDrawerItem>();
    useTask$(({ track }) => {
      const section = track(() => peekSection.value);
      if (section) lastPeek.value = section;
    });
    // What the floating card shows: the docked section, else the peeked one, else the last one.
    const shownSection = useComputed$(() =>
      inTrack.value
        ? trackSection.value
        : (peekSection.value ?? lastPeek.value),
    );
    const modalTitle = useComputed$(
      () => header ?? layout.config.value.drawerTitle ?? "Menu",
    );

    // The floating card is a `popover="manual"` in the top layer (e-store's), shown while a
    // destination with children is hovered or focused. A `useTask$`: its first run is on the
    // server, after that it runs only when the state changes, so no eager JavaScript.
    useTask$(({ track }) => {
      const open = !!track(() => peekSection.value);
      track(() => docked.value);
      if (isServer) return;
      const panel = panelRef.value;
      if (!panel) return;
      const showing = panel.matches(":popover-open");
      if (open && !showing) openPopover(panel);
      else if (!open && showing) panel.hidePopover();
    });

    // A row, or a group of rows when the item has its own `items` (e-store's level-2 children).
    // A divider before every group but the first (M3: dividers separate groups).
    const rows = (items: LayoutDrawerItem[], nested: boolean) =>
      items.flatMap((item, index) =>
        hasChildren(item) ? (
          [
            index > 0 && (
              <Separator
                key={`group-divider:${index}`}
                decorative
                class={styles.drawerDivider()}
              />
            ),
            <LayoutDrawerGroup
              // The index too: two groups may share a label.
              key={`group:${index}:${item.label}`}
              item={item}
              nested={nested}
              activeHref={layout.config.value.activeHref ?? ""}
            />,
          ]
        ) : (
          <LayoutDrawerItemRow
            key={`${nested ? "child:" : ""}${item.href ?? item.label}`}
            href={item.href}
            rel={drawerRel(item)}
            prefetchBundles={item.prefetchBundles}
            nested={nested}
            current={item.href === layout.config.value.activeHref}
          >
            {item.icon && <Icon name={item.icon} />}
            {item.label}
          </LayoutDrawerItemRow>
        ),
      );
    // Every destination; one with children is a section: its name as a headline (not a link to
    // the same page as its first child), then its children.
    // A section is set off from its neighbours by a divider on each side (M3 guidelines: a
    // divider, then the section label; e-store's `navDrawerSectionVariants`).
    const allRows = (items: LayoutDrawerItem[]) =>
      items.flatMap((item, index) =>
        hasChildren(item)
          ? [
              index > 0 && (
                <Separator
                  key={`section-divider:${index}`}
                  decorative
                  class={styles.drawerDivider()}
                />
              ),
              <div
                key={`section:${item.href ?? item.label}`}
                class={styles.drawerSection()}
              >
                {item.label}
              </div>,
              ...rows(item.items ?? [], true),
              index < items.length - 1 && (
                <Separator
                  key={`section-end:${index}`}
                  decorative
                  class={styles.drawerDivider()}
                />
              ),
            ]
          : rows([item], false),
      );

    return (
      <>
        {hasDrawer.value && floating.value && (
          <aside
            {...rest}
            ref={panelRef}
            id={drawerId}
            // Always a popover (docking changes only its classes), so the task above never waits
            // on the attribute.
            popover="manual"
            data-layout-drawer=""
            data-docked={inTrack.value ? "true" : "false"}
            // Sliding out of the track (`inTrack`): its rows are going, so out of reach.
            data-closing={inTrack.value && !docked.value ? "" : undefined}
            inert={inTrack.value && !docked.value}
            class={[styles.drawer(), className]}
            style={
              inTrack.value
                ? undefined
                : {
                    top: "var(--layout-app-bar-height)",
                    insetInlineStart: `${peek.value.start}px`,
                  }
            }
            // e-store's: leaving the card closes it (ours: not while focus is in it).
            onMouseLeave$={[
              $((event: MouseEvent, element: HTMLElement) => {
                if (docked.value) return;
                const to = event.relatedTarget as Element | null;
                if (to?.closest?.(`#${railId}`)) return;
                if (element.contains(document.activeElement)) return;
                hoveredRailHref.value = null;
              }),
              onMouseLeave$,
            ]}
            onFocusOut$={[
              $((event: FocusEvent) => {
                if (docked.value) return;
                const to = event.relatedTarget as Element | null;
                if (to?.closest?.(`#${drawerId}, #${railId}`)) return;
                hoveredRailHref.value = null;
              }),
              onFocusOut$,
            ]}
            // Following a link closes the floating card (as the modal drawer does).
            onClick$={[
              $((event: PointerEvent) => {
                if (docked.value) return;
                if ((event.target as Element).closest("a")) {
                  hoveredRailHref.value = null;
                }
              }),
              onClick$,
            ]}
            // e-store's: Escape closes the floating card from anywhere (it opens on hover or
            // focus, so focus is often outside it). Ours: focus inside it goes back to its
            // destination on the rail.
            document:onKeyDown$={[
              $((event: KeyboardEvent) => {
                if (event.key !== "Escape" || !peekSection.value) return;
                const href = hoveredRailHref.value;
                const inside = !!panelRef.value?.contains(
                  document.activeElement,
                );
                hoveredRailHref.value = null;
                const destination = href
                  ? document.querySelector<HTMLElement>(
                      `#${railId} a[href="${CSS.escape(href)}"]`,
                    )
                  : null;
                if (inside && destination) {
                  destination.setAttribute("data-no-peek", "");
                  destination.focus();
                }
              }),
              onDocumentKeyDown$,
            ]}
          >
            {!inTrack.value && peekSection.value && (
              <span
                aria-hidden="true"
                class={styles.drawerArrow()}
                style={{
                  top: `calc(${peek.value.y}px - var(--layout-app-bar-height) - 6px)`,
                }}
              />
            )}
            <div class={styles.drawerCard()}>
              {shownSection.value && (
                <>
                  {/* The card's 64dp header row, as tall as the panes' headers: the
                      section's create action (e-store Calendar's create button at the top of
                      its nav column, with no title row above it; owner 2026-12-11: "remove
                      the titles ... put the New * in a header"). A section without one keeps
                      its name there. Optional chains: Qwik keeps a child's props live, so they
                      re-run for the NEW section before a guard unmounts them (2026-12-02). */}
                  <div class={styles.drawerHeader()} data-qds-drawer-header="">
                    {shownSection.value.create?.href ? (
                      <FAB
                        type="link"
                        href={shownSection.value?.create?.href}
                        icon={shownSection.value?.create?.icon}
                        label={shownSection.value?.create?.label ?? ""}
                      />
                    ) : shownSection.value.create ? (
                      <FAB
                        icon={shownSection.value?.create?.icon}
                        label={shownSection.value?.create?.label ?? ""}
                        onClick$={() =>
                          onCreate$?.(shownSection.value?.href ?? "")
                        }
                      />
                    ) : (
                      <span class={styles.drawerHeaderTitle()}>
                        {shownSection.value?.label}
                      </span>
                    )}
                  </div>
                  <div
                    class={[styles.drawerBody(), styles.drawerCardBody()]}
                    data-roving="vertical"
                    onKeyDown$={[rovingKeys]}
                  >
                    <nav
                      class={styles.drawerList()}
                      aria-label={shownSection.value?.label}
                    >
                      {rows(shownSection.value?.items ?? [], false)}
                    </nav>
                  </div>
                </>
              )}
            </div>
          </aside>
        )}
        {/* Standard: every drawer item in the nav track (e-store's `drawerType="standard"`). */}
        {hasDrawer.value && !floating.value && (
          <aside
            {...rest}
            id={drawerId}
            data-layout-drawer=""
            data-docked={inTrack.value ? "true" : "false"}
            // Sliding out of the track (`inTrack`): its rows are going, so out of reach.
            data-closing={inTrack.value && !docked.value ? "" : undefined}
            inert={inTrack.value && !docked.value}
            class={[styles.drawer(), className]}
          >
            <div class={styles.drawerCard()}>
              <div
                class={[styles.drawerBody(), styles.drawerStandardBody()]}
                data-roving="vertical"
                onKeyDown$={[rovingKeys]}
              >
                <nav class={styles.drawerList()} aria-label={panelLabel}>
                  {allRows(layout.config.value.drawerItems ?? [])}
                </nav>
              </div>
            </div>
          </aside>
        )}
        {/* Modal, below 600px: e-store's `Modal position="left"`, every destination. */}
        {hasModalDrawer(layout.config.value) && (
          <Modal.Root bind:open={drawerModalOpen} position="left">
            <Modal.Content
              id={`${drawerId}-modal`}
              class={styles.drawerModal()}
            >
              <Modal.CloseTitleAction
                title={modalTitle.value}
                closeIcon={closeIcon}
                closeLabel={closeLabel}
                namesDialog
              />
              {/* The current section's create action, as at the top of the docked drawer and
                  the floating card: the app's ONE create button (owner 2026-12-12: never in a
                  pane). Following it closes the drawer. */}
              {activeSection.value?.create && (
                <div
                  class={styles.drawerHeader()}
                  data-qds-drawer-header=""
                  onClick$={() => (drawerModalOpen.value = false)}
                >
                  {activeSection.value?.create?.href ? (
                    <FAB
                      type="link"
                      href={activeSection.value?.create?.href}
                      icon={activeSection.value?.create?.icon}
                      label={activeSection.value?.create?.label ?? ""}
                    />
                  ) : (
                    <FAB
                      icon={activeSection.value?.create?.icon}
                      label={activeSection.value?.create?.label ?? ""}
                      onClick$={() =>
                        onCreate$?.(activeSection.value?.href ?? "")
                      }
                    />
                  )}
                </div>
              )}
              <div
                class={[styles.drawerBody(), styles.drawerModalBody()]}
                data-roving="vertical"
                onKeyDown$={[rovingKeys]}
                // Following a link closes the drawer.
                onClick$={(event) => {
                  if ((event.target as Element).closest("a")) {
                    drawerModalOpen.value = false;
                  }
                }}
              >
                {/* The dialog is already named by its title. */}
                <nav class={styles.drawerList()}>
                  {allRows(compactList(layout.config.value))}
                </nav>
              </div>
              {/* e-store's rule (owner 2026-11-24): light / dark in the rail, and in the drawer's
                  footer where there is no rail, in its large labelled form. */}
              {layout.config.value.themeToggle === "rail" && (
                <div
                  class={styles.drawerFooter()}
                  data-qds-nav-drawer-footer=""
                >
                  <ThemeToggle look="full" />
                </div>
              )}
            </Modal.Content>
          </Modal.Root>
        )}
      </>
    );
  },
);

/* ------------------------------------------------------------------ */
/*  Panes                                                              */
/* ------------------------------------------------------------------ */

export type LayoutPaneProps = Omit<PropsOf<"main">, "role"> & {
  /** Only "primary" exists: the page's `<main>`. One per page. */
  role?: "primary";
  /**
   * Full-bleed content, from e-store's `Layout.Pane bleed` (2026-11-19, ported 2026-11-23): the
   * content fills the whole pane box, for a map or a canvas that owns its own gestures. No
   * insets, no scroll: the pane clips (its rounding clips the content too) and stops scroll
   * chaining. A `Layout.PaneHeader` stacks above the content. Pass ONE root element. Sets
   * `data-qds-pane-bleed` (rules in `layout.css`).
   */
  bleed?: boolean;
};

/**
 * The primary pane: the page's `<main>` and the skip link's target. It scrolls; the scaffold
 * does not. Give it a `Layout.PaneHeader` and ONE other element (the body).
 */
const LayoutPane = component$<LayoutPaneProps>(
  ({ role = "primary", bleed = false, class: className, ...rest }) => {
    const layout = useContext(layoutContextId);
    const styles = layoutVariants();
    return (
      <main
        {...rest}
        id={layout.mainId}
        data-pane={role}
        data-qds-pane-bleed={bleed ? "" : undefined}
        tabIndex={-1}
        class={[styles.pane(), className]}
      >
        <Slot />
      </main>
    );
  },
);

export type LayoutPaneHeaderProps = PropsOf<"header"> & {
  /** The screen's title. */
  title: string;
  /** 1 when the pane title is the page's main heading; 2 (default) under an app bar title. */
  headingLevel?: 1 | 2;
  /**
   * The heading's `id`, for a region named by the title (`aria-labelledby`). Not `id`: that is
   * the `<header>`'s, which also holds the actions, so a name taken from it read "Contacts (1)
   * Full screen". NEW 2026-11-24, not in e-store.
   */
  titleId?: string;
  /**
   * A full-screen toggle for the primary pane, after the slot's actions. Shown only where the
   * browser can put an element in full screen. NEW 2026-11-24, not in e-store (whose layout has
   * no pane full screen; the button is its). Since 2026-12-01 the target is the SCAFFOLD, with the
   * app bar, rail and drawer hidden (`layout.css` "Full screen"), so the supporting pane and the
   * companion rail stay usable (owner: "don't we need the side pane to be available in
   * fullscreen"); until then it was `<main>` alone and a companion could not open.
   */
  fullscreen?: boolean;
  /** That button's name. */
  fullscreenLabel?: string;
  /**
   * Where the back arrow goes (a detail page's list); no arrow without it. e-store's
   * `PaneHeader backHref` / `backLabel` / `backIcon` (ported 2026-11-24): an `IconButton` link
   * before the title, flipped in RTL, marked `data-pane-header-back`. Inside `Layout.ListDetail`
   * it shows in single-pane only (M3 list-detail: "Back button: Appears in detail view only for
   * single-pane layouts"), by CSS (`layout.css`).
   */
  backHref?: string;
  /** The back arrow's accessible name (e-store's default). */
  backLabel?: string;
  /** The back arrow's icon. */
  backIcon?: IconName;
  /**
   * Keep the title for screen readers but do not draw it: the page shows the name in its body, as
   * Google Contacts' person page (back arrow, then only the actions). The row keeps its layout.
   * NEW 2026-11-24 (owner: match Google Contacts).
   */
  hideTitle?: boolean;
  /**
   * A line under the title (M3 app bar SUBTITLE: label-medium, on-surface-variant; the small app
   * bar keeps its 64dp height). Read with `hideTitle` too (sr-only). NEW 2026-11-25, not in
   * e-store; PROOFED m3.material.io/components/app-bars/specs (read in Chrome 2026-11-25: anatomy
   * "Subtitle", token `md.comp.app-bar.small.subtitle.font` 12/16 weight 500, color roles).
   */
  subtitle?: string;
  /**
   * Content between Back and the title: an avatar or a logo (M3 app bar: "An image or logo" may
   * be added). JSX, decorative or labelled by the caller. NEW 2026-11-25, not in e-store.
   */
  leading?: JSXOutput;
};

/** A pane's own header: its title, then its actions (the default slot). Sticks while the pane scrolls. */
const LayoutPaneHeader = component$<LayoutPaneHeaderProps>(
  ({
    title,
    headingLevel = 2,
    titleId,
    fullscreen = false,
    fullscreenLabel = "Full screen",
    backHref,
    backLabel = "Back",
    backIcon = "arrow_back",
    hideTitle = false,
    subtitle,
    leading,
    class: className,
    ...rest
  }) => {
    const layout = useContext(layoutContextId);
    const styles = layoutVariants();
    const Heading = headingLevel === 1 ? "h1" : "h2";
    return (
      <header {...rest} class={[styles.paneHeader(), className]}>
        <div class={styles.paneHeaderRow()}>
          {(backHref || leading) && (
            <div data-pane-header-leading="" class={styles.paneLeading()}>
              {backHref && (
                <IconButton
                  type="link"
                  href={backHref}
                  icon={backIcon}
                  label={backLabel}
                  flipIconInRtl
                  data-pane-header-back=""
                />
              )}
              {leading && freshJsx(leading)}
            </div>
          )}
          {subtitle ? (
            <div
              class={styles.paneTitleBlock()}
              data-hide-title={hideTitle ? "" : undefined}
            >
              <Heading id={titleId} class={styles.paneTitleInBlock()}>
                {title}
              </Heading>
              <p class={styles.paneSubtitle()}>{subtitle}</p>
            </div>
          ) : (
            <Heading
              id={titleId}
              class={styles.paneTitle()}
              data-hide-title={hideTitle ? "" : undefined}
            >
              {title}
            </Heading>
          )}
          <div class={styles.paneTrailing()}>
            <Slot />
            {fullscreen && (
              <FullscreenButton
                targetId={layout.scaffoldId}
                label={fullscreenLabel}
              />
            )}
          </div>
        </div>
      </header>
    );
  },
);

/* ------------------------------------------------------------------ */
/*  List-detail (two panes inside the primary track)                   */
/* ------------------------------------------------------------------ */

export type LayoutListDetailProps = PropsOf<"div"> & {
  /**
   * Which pane shows while there is room for one only: `list` or `detail`. Give it from the URL
   * (rule L19: never from the window width in render). Default `list`.
   */
  view?: "list" | "detail";
  /**
   * `two` (default): M3's two panes from a 43rem container width. `one` (NEW 2026-11-25, owner:
   * "our contacts still looks different then the official one we have an extra pane"): ONE pane at
   * every width, as Google Contacts (measured 2026-11-25: the list is its own page; opening a
   * person replaces it, with a back arrow). `view` picks the pane, the back arrow always shows.
   */
  panes?: "one" | "two";
};

/**
 * M3's LIST-DETAIL canonical layout as TWO PANES in the primary track (NEW 2026-11-24).
 * m3.material.io/foundations/layout/canonical-layouts/list-detail (read 2026-11-24): "A
 * list-detail layout uses two panes"; one pane on compact, two from expanded; the back button in
 * single-pane only; selection in two-pane only. /breakpoints/expanded: the fixed pane is 360dp,
 * "The spacer between panes is 24dp".
 *
 * Sources: e-store's pane roles (`Layout.Pane role="secondary"` = its fixed `layout-pane-fixed`
 * pane beside the flexible primary one, `packages/ui/PLAN.md` "List-detail — use Layout.Panes +
 * role=secondary", its gallery's `gap-(--layout-pane-spacer) md:grid-cols-[360px_1fr]` demo).
 * e-store's own apps instead split ONE pane with a border (`chat-workspace.tsx`), which is not
 * M3's two panes; ours was a copy of that until 2026-11-24 (owner: "i dont think your using the
 * correct css etc and panes"). The structure here is NEW; second agent reviewed.
 *
 * Put it as the ONE root of `Layout.Pane role="primary" bleed`: the `<main>` then paints no
 * surface (`layout.css`), and the two parts below are the panes. Two panes from a 43rem CONTAINER
 * width (the primary track, not the window: the drawer and the supporting pane take room from
 * it); one below, chosen by `view`. Below 600px the panes are square and edge to edge (the pane
 * radius is 0 there).
 */
const LayoutListDetail = component$<LayoutListDetailProps>(
  ({ view = "list", panes = "two", class: className, ...rest }) => {
    const styles = layoutVariants();
    return (
      <div
        {...rest}
        data-qds-list-detail=""
        data-view={view}
        data-panes={panes}
        class={[styles.listDetail(), className]}
      >
        <Slot />
      </div>
    );
  },
);

export type LayoutListPaneProps = PropsOf<"section">;

/**
 * The list pane: the fixed 360dp pane (e-store's `secondary` sizing). A `<section>`: name it
 * (`aria-labelledby` its `Layout.PaneHeader titleId`). Give it a `Layout.PaneHeader` and ONE body
 * element; it scrolls itself on the pane rulers, like `Layout.Pane`.
 */
const LayoutListPane = component$<LayoutListPaneProps>(
  ({ class: className, ...rest }) => {
    const styles = layoutVariants();
    return (
      <section
        {...rest}
        data-qds-list-pane=""
        class={[styles.listPane(), className]}
      >
        <Slot />
      </section>
    );
  },
);

export type LayoutDetailPaneProps = PropsOf<"div"> & {
  /**
   * The content fills the pane and scrolls itself (a conversation with its composer pinned at the
   * bottom): no rulers, no scroll here. Default: the pane scrolls, on the pane rulers, and takes a
   * `Layout.PaneHeader` and ONE body element (as `Layout.Pane`).
   */
  bleed?: boolean;
};

/** The detail pane: the flexible pane beside the list (e-store's `primary` sizing). */
const LayoutDetailPane = component$<LayoutDetailPaneProps>(
  ({ bleed = false, class: className, ...rest }) => {
    const styles = layoutVariants();
    return (
      <div
        {...rest}
        data-qds-detail-pane=""
        data-qds-pane-bleed={bleed ? "" : undefined}
        class={[styles.detailPane(), className]}
      >
        <Slot />
      </div>
    );
  },
);

export type LayoutSupportingPaneProps = Omit<
  PropsOf<"aside">,
  "popover" | "onToggle$"
> & {
  /** The pane's title and name. Defaults to the open companion's label. */
  header?: string;
  /** The close button's name. */
  closeLabel?: string;
  /** The close button's icon. */
  closeIcon?: IconName;
  /**
   * The name of the companion tab row at the top of the compact sheet (below 600px, with two
   * or more companions). e-store's `companionTabsLabel`.
   */
  companionTabsLabel?: string;
};

/** Focuses the pane's first control once it is shown (it renders on the next frames). From
 * 600px a collapsed pane is laid out and only `visibility: hidden`, so laid out is not shown. */
function focusWhenShown(pane: HTMLElement, frames = 20) {
  if (
    pane.getClientRects().length > 0 &&
    getComputedStyle(pane).visibility !== "hidden"
  ) {
    (firstSheetControl(pane) ?? pane).focus();
  } else if (frames > 0) {
    requestAnimationFrame(() => focusWhenShown(pane, frames - 1));
  }
}

/**
 * Calls `done` once the scaffold's track transition (`grid-template-columns`, 300ms, `layout.css`)
 * started by the change just made has ended (NEW 2026-11-24, not in e-store): what a region that
 * closes by its track waits for before it hides its content, so the content slides out with the
 * track instead of vanishing first. Two frames first: a `useTask$` runs before Qwik patches the
 * DOM, so the transition does not exist yet. `getAnimations()` brings the style up to date; with
 * reduced motion (no transition) or a cancelled one it settles at once, and a timeout ends the
 * wait if a transition never finishes (as `closeAnimated`).
 */
const afterTrackTransition = (from: Element | null, done: () => void) => {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const scaffold = from?.closest(".layout-scaffold");
      const running = (scaffold?.getAnimations() ?? []).filter(
        (animation) =>
          animation instanceof CSSTransition &&
          animation.transitionProperty === "grid-template-columns" &&
          animation.playState === "running",
      );
      if (running.length === 0) {
        done();
        return;
      }
      void Promise.race([
        Promise.all(
          running.map((animation) => animation.finished.catch(() => {})),
        ),
        new Promise((resolve) => setTimeout(resolve, 450)),
      ]).then(done);
    }),
  );
};

/**
 * The control that opened each sheet. Recorded by the click handlers (their element), not read
 * from `document.activeElement`: Safari does not focus a clicked button, so that was `<body>`.
 */
const sheetOpeners = new WeakMap<HTMLElement, HTMLElement>();

/** Notes which control is opening the supporting pane's sheet, for focus to return to it. */
function rememberSheetOpener(supportId: string, opener: HTMLElement) {
  const sheet = document.getElementById(supportId);
  if (sheet && !sheet.contains(opener)) sheetOpeners.set(sheet, opener);
}

/**
 * Where focus goes when the sheet opens: a control the open panel marks `data-autofocus` (a form
 * opens on its first field; NEW 2026-11-24, owner), else the first control on show: the selected
 * tab, else the close button. `data-autofocus`, not `autofocus`: the native attribute would also
 * take focus on page load wherever the pane is server-rendered beside the page (HTML autofocus).
 */
const firstSheetControl = (sheet: HTMLElement) => {
  const shown = (element: HTMLElement) => element.getClientRects().length > 0;
  const marked = Array.from(
    sheet.querySelectorAll<HTMLElement>("[data-autofocus]:not(:disabled)"),
  ).find(shown);
  return (
    marked ??
    Array.from(
      sheet.querySelectorAll<HTMLElement>(
        '[role="tab"][tabindex="0"], button, a[href], input, select, textarea',
      ),
    ).find(shown)
  );
};

/**
 * Opens the supporting pane on a companion and moves focus into it (its `data-autofocus` control,
 * else its first one: memory "focus first field on open"); the opener is noted so focus goes back
 * to it on close.
 */
function showSupport(
  layout: { supportId: string; supportExpanded: Signal<boolean> },
  opener: HTMLElement,
) {
  rememberSheetOpener(layout.supportId, opener);
  const wasOpen = layout.supportExpanded.value;
  layout.supportExpanded.value = true;
  const pane = document.getElementById(layout.supportId);
  if (!pane) return;
  // Already open on another companion: it is shown at once, so wait two frames for the new
  // companion's content to render, or focus lands in the old one (RULE 3 panel, 2026-12-13).
  if (wasOpen) {
    requestAnimationFrame(() => requestAnimationFrame(() => focusWhenShown(pane)));
  } else {
    focusWhenShown(pane);
  }
}

/**
 * Opens the supporting pane on companion `id`, from a page's own control (a list row, a card),
 * the way the companion rail's buttons do: focus moves into the pane, and back to `opener` when
 * it closes. Setting `activeCompanion` / `supportExpanded` by hand does neither. Call it from an event
 * handler (browser only); read `layout` with `useContext(layoutContextId)`. NEW 2026-11-24, not
 * in e-store (its companion panels open only from its companion rail).
 */
export function openCompanion(
  layout: Pick<
    LayoutContextValue,
    "supportId" | "supportExpanded" | "activeCompanion"
  >,
  id: string,
  opener?: HTMLElement | null,
) {
  layout.activeCompanion.value = id;
  const pane = {
    supportId: layout.supportId,
    supportExpanded: layout.supportExpanded,
  };
  if (opener) showSupport(pane, opener);
  else layout.supportExpanded.value = true;
}

/**
 * The supporting pane: the second pane, opened and closed from `Layout.CompanionRail` (or a
 * `Layout.SupportToggle`). From 600px always beside the primary pane at its own width; below
 * 600px it fills the primary pane's cell while open (2026-12-12, owner, Google Calendar's way).
 * Below 600px, where the companion rail is hidden, `Layout.AppBar` holds its opener (2026-11-29),
 * and with two or more companions the pane starts with a tab row, one tab per companion.
 * Give it ONE element as its body.
 */
const LayoutSupportingPane = component$<LayoutSupportingPaneProps>(
  ({
    header,
    closeLabel = "Close side panel",
    closeIcon = "close",
    companionTabsLabel = "Companion apps",
    class: className,
    ...rest
  }) => {
    const layout = useContext(layoutContextId);
    const { supportExpanded, activeCompanion } = layout;
    const styles = layoutVariants();
    const paneRef = useSignal<HTMLElement>();
    const loc = useLocation();
    // The companion (and so the page's panel content) is cleared only once the track has closed,
    // so the content slides out with it (2026-11-24). Focus that was in the pane goes back to
    // the control that opened it (the close button it was on is gone). Every close takes this
    // path: Close, a navigation below 600px, a window crossing below 600px.
    const close$ = $(() => {
      const pane = paneRef.value;
      const opener = pane ? sheetOpeners.get(pane) : undefined;
      const hadFocus = !!pane?.contains(document.activeElement);
      supportExpanded.value = false;
      if (hadFocus && opener?.isConnected) opener.focus();
      afterTrackTransition(pane ?? null, () => {
        if (!supportExpanded.value) activeCompanion.value = null;
      });
    });
    // Below 600px an open pane fills the page's cell, so the page is hidden behind it: a
    // navigation there (a drawer row, Create contact's dialog) closes it, or the new page would
    // be invisible (RULE 3 pre-push panel, 2026-12-13).
    useTask$(async ({ track }) => {
      track(() => loc.url.pathname);
      if (isServer) return;
      if (supportExpanded.value && matchMedia(COMPACT_QUERY).matches) await close$();
    });
    // Whether the tab row is on show (open below 600px): only then is the panel a `tabpanel`
    // (ARIA, not visible layout, so a client value is fine here: rule L19).
    const tabsShown = useSignal(false);
    const companions = useComputed$(() => layout.config.value.companions ?? []);
    // The open companion, when it is one of the list.
    const activeApp = useComputed$(() =>
      companions.value.find(
        (companion) => companion.id === activeCompanion.value,
      ),
    );
    const heading = useComputed$(
      () => header ?? activeApp.value?.label ?? "Side panel",
    );
    const panelId = `${layout.supportId}-panel`;
    const titleId = `${layout.supportId}-title`;
    const tabId = (id: string) => `${layout.supportId}-tab-${id}`;

    useTask$(({ track }) => {
      const expanded = track(() => supportExpanded.value);
      if (isServer) return;
      tabsShown.value = expanded && matchMedia(COMPACT_QUERY).matches;
    });

    return (
      <>
        <aside
          {...rest}
          ref={paneRef}
          id={layout.supportId}
          tabIndex={-1}
          aria-labelledby={titleId}
          data-expanded={supportExpanded.value ? "true" : "false"}
          class={[styles.supportingPane(), className]}
          window:onResize$={() => {
            const compact = matchMedia(COMPACT_QUERY).matches;
            // Crossing below 600px with the pane open beside the page (a phone rotated to
            // portrait): close it, so the page shows (the popover sheet did, before 2026-12-12).
            if (supportExpanded.value && compact && !tabsShown.value) {
              close$();
              return;
            }
            tabsShown.value = supportExpanded.value && compact;
          }}
        >
          {/* Below 600px, two or more companions: WAI-ARIA tabs, manual activation (arrows move
              focus, Enter / Space choose), one tab stop. Choosing a tab keeps the sheet open. */}
          {companions.value.length > 1 && (
            <div
              role="tablist"
              aria-label={companionTabsLabel}
              data-layout-companion-tabs=""
              class={styles.sheetTabs()}
              // As `Tabs`: Left / Right, stopping at the ends.
              data-roving="horizontal"
              data-roving-loop="false"
              onKeyDown$={[rovingKeys]}
            >
              {companions.value.map((app, index) => {
                const selected = activeApp.value?.id === app.id;
                return (
                  <button
                    key={app.id}
                    id={tabId(app.id)}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={panelId}
                    tabIndex={
                      selected || (index === 0 && !activeApp.value) ? 0 : -1
                    }
                    class={styles.sheetTab()}
                    onClick$={() => (activeCompanion.value = app.id)}
                  >
                    <span
                      class={styles.companionPill({ emphasis: app.emphasis })}
                    >
                      <Icon
                        name={app.icon}
                        class={styles.companionIconRest()}
                      />
                      {app.iconSelected && (
                        <Icon
                          name={app.iconSelected}
                          class={styles.companionIconSelected()}
                        />
                      )}
                    </span>
                    <span class={styles.sheetTabLabel()}>{app.label}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div
            id={panelId}
            role={
              tabsShown.value && companions.value.length > 1 && activeApp.value
                ? "tabpanel"
                : undefined
            }
            aria-labelledby={
              tabsShown.value && companions.value.length > 1 && activeApp.value
                ? tabId(activeApp.value.id)
                : undefined
            }
            class={styles.supportPanel()}
          >
            <header class={styles.paneHeader()}>
              <div class={styles.paneHeaderRow()}>
                <h2 id={titleId} class={styles.paneTitle()}>
                  {heading.value}
                </h2>
                {/* The open companion's own actions (a "more" menu), before Close. FROM E-STORE
                    (`Layout.SupportingPane` `header-actions` slot, 2026-11-25): projected
                    children, never a JSX prop. */}
                <div class={styles.paneTrailing()}>
                  <Slot name="header-actions" />
                  <IconButton
                    icon={closeIcon}
                    label={closeLabel}
                    onClick$={close$}
                  />
                </div>
              </div>
            </header>
            <div class={styles.supportContent()} data-qds-support-content="">
              <Slot />
            </div>
          </div>
        </aside>
        {/* Below 600px the opener is `Layout.AppBar`'s side-panel action (2026-11-29): the
            tab that peeked here covered the pane's bottom end (the composer's Send). */}
      </>
    );
  },
);

/* ------------------------------------------------------------------ */
/*  Companion rail                                                     */
/* ------------------------------------------------------------------ */

export type LayoutCompanionRailProps = Omit<PropsOf<"nav">, "children"> & {
  /** One button per companion. Defaults to `Layout.Root companions`. */
  apps?: LayoutCompanion[];
  /** Show the bottom button that hides and shows this rail. Defaults to true. */
  hideButton?: boolean;
  /** That button's name while the rail shows. */
  hideLabel?: string;
  /** That button's name while the rail is hidden. */
  showLabel?: string;
  /**
   * That button's icon (rule U4), drawn as is while the rail shows and turned 180 degrees while
   * it is hidden. e-store's `ShowSidePanelButton` `icon` (default `chevron_right`).
   */
  hideIcon?: IconName;
};

/**
 * The trailing rail, from 600px: one button per companion. A button opens the supporting pane
 * on its companion; the open companion's button closes the pane.
 */
const LayoutCompanionRail = component$<LayoutCompanionRailProps>(
  ({
    apps,
    hideButton = true,
    hideLabel = "Hide side panel",
    showLabel = "Show side panel",
    hideIcon = "chevron_right",
    "aria-label": ariaLabel = "Side panel",
    class: className,
    ...rest
  }) => {
    const layout = useContext(layoutContextId);
    const { supportExpanded, activeCompanion, trailShown } = layout;
    const styles = layoutVariants();
    return (
      <>
        <nav
          {...rest}
          id={layout.trailId}
          aria-label={ariaLabel}
          data-layout-trail=""
          data-shown={trailShown.value ? "true" : "false"}
          class={[styles.companionRail(), className]}
          data-roving=""
          onKeyDown$={[rovingKeys]}
        >
          <div class={styles.companionList()}>
            {(apps ?? layout.config.value.companions ?? []).map((app) => (
              <button
                key={app.id}
                type="button"
                aria-label={app.label}
                data-tooltip=""
                aria-controls={layout.supportId}
                aria-pressed={
                  supportExpanded.value && activeCompanion.value === app.id
                }
                class={styles.companionTab()}
                onClick$={(_, element) => {
                  const pane = { supportId: layout.supportId, supportExpanded };
                  const isOpen =
                    supportExpanded.value && activeCompanion.value === app.id;
                  activeCompanion.value = isOpen ? null : app.id;
                  if (isOpen) supportExpanded.value = false;
                  else showSupport(pane, element);
                }}
              >
                <span class={styles.companionPill({ emphasis: app.emphasis })}>
                  <Icon name={app.icon} class={styles.companionIconRest()} />
                  {app.iconSelected && (
                    <Icon
                      name={app.iconSelected}
                      class={styles.companionIconSelected()}
                    />
                  )}
                </span>
              </button>
            ))}
          </div>
          {hideButton && (
            <button
              type="button"
              aria-label={trailShown.value ? hideLabel : showLabel}
              data-tooltip=""
              aria-expanded={trailShown.value}
              aria-controls={layout.trailId}
              class={[styles.sideToggle(), styles.sideToggleRail()]}
              onClick$={() => {
                // Hiding the rail also closes the pane it controls.
                if (trailShown.value) {
                  activeCompanion.value = null;
                  supportExpanded.value = false;
                }
                trailShown.value = !trailShown.value;
              }}
            >
              <span class={styles.sideToggleShape()} />
              <span class={styles.sideToggleIcon()}>
                <Icon name={hideIcon} size="sm" />
              </span>
            </button>
          )}
        </nav>
      </>
    );
  },
);

export type LayoutSupportToggleProps = Omit<
  PropsOf<"button">,
  "children" | "onClick$"
> & {
  icon: IconName;
  /** Its name for screen readers and its hover title. */
  label: string;
  /** The companion to open. Without it the pane keeps the one it had. */
  app?: string;
  /** Called after the pane opened or closed. */
  onToggle$?: QRL<(expanded: boolean) => void>;
};

/**
 * An icon button that opens and closes the supporting pane from anywhere (the app bar, on a
 * phone, where the companion rail is not shown).
 */
const LayoutSupportToggle = component$<LayoutSupportToggleProps>(
  ({ icon, label, app, onToggle$, ...rest }) => {
    const layout = useContext(layoutContextId);
    const { supportExpanded, activeCompanion } = layout;
    return (
      <IconButton
        {...rest}
        icon={icon}
        label={label}
        aria-controls={layout.supportId}
        aria-expanded={supportExpanded.value}
        onClick$={(_, element) => {
          const pane = { supportId: layout.supportId, supportExpanded };
          const expanded = !supportExpanded.value;
          if (expanded && app) activeCompanion.value = app;
          if (expanded) showSupport(pane, element as HTMLElement);
          else supportExpanded.value = false;
          return onToggle$?.(expanded);
        }}
      />
    );
  },
);

/* ------------------------------------------------------------------ */
/*  Footer                                                             */
/* ------------------------------------------------------------------ */

export type LayoutFooterProps = PropsOf<"footer">;

/** Small print. One line fits inside the bottom margin; more makes the row grow. */
const LayoutFooter = component$<LayoutFooterProps>(
  ({ class: className, ...rest }) => {
    const styles = layoutVariants();
    return (
      <footer
        {...rest}
        data-layout-footer=""
        class={[styles.footer(), className]}
      >
        <Slot />
      </footer>
    );
  },
);

export const Layout = {
  Root: LayoutRoot,
  AppBar: LayoutAppBar,
  MenuButton: LayoutMenuButton,
  Rail: LayoutRail,
  RailItem: NavigationRail.Item,
  Drawer: LayoutDrawer,
  DrawerItem: LayoutDrawerItemRow,
  Pane: LayoutPane,
  PaneHeader: LayoutPaneHeader,
  ListDetail: LayoutListDetail,
  ListPane: LayoutListPane,
  DetailPane: LayoutDetailPane,
  SupportingPane: LayoutSupportingPane,
  CompanionRail: LayoutCompanionRail,
  SupportToggle: LayoutSupportToggle,
  Footer: LayoutFooter,
};
