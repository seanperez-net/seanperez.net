# Layout

The Material 3 scaffold as compound components on one grid. One `Layout.Root` per app.
https://m3.material.io/foundations/layout/scaffold/overview

## The regions: two rails, two panes

Every part is a direct child of the scaffold grid and sits on its own named track:

```
Rail | Drawer | Pane (primary) | SupportingPane | CompanionRail
```

| Part                    | Element    | What it is                                                                                 |
| ----------------------- | ---------- | ------------------------------------------------------------------------------------------ |
| `Layout.Rail`           | `<nav>`    | The navigation rail, leading edge, full height. Its menu button controls the Drawer        |
| `Layout.Drawer`         | `<aside>`  | The rail's drawer (e-store's types: standard, floating, modal). None without `drawerItems` |
| `Layout.Pane`           | `<main>`   | The primary (main) pane: the page                                                          |
| `Layout.SupportingPane` | `<aside>`  | The second pane, beside the primary one                                                    |
| `Layout.CompanionRail`  | `<nav>`    | The trailing rail. Its buttons control the SupportingPane                                  |
| `Layout.AppBar`         | `<header>` | The top app bar, above the panes, from the rail's end to the far edge                      |
| `Layout.Footer`         | `<footer>` | Small print, in the bottom margin                                                          |

The rails are not inside the asides: each rail is a `<nav>` and the region it controls is the
`<aside>` next to it. Every part is optional except `Root` and `Pane`; a track with nothing in it
is 0px wide (a page with only an app bar, a pane and a footer just has margins).

## By window size

| Width      | Rail   | Drawer                                               | Supporting pane                                   | Companion rail |
| ---------- | ------ | ---------------------------------------------------- | ------------------------------------------------- | -------------- |
| under 600  | hidden | modal sheet (app bar button), every destination      | fills the pane's cell (app bar opener, tabs)      | hidden         |
| 600 and up | shown  | per `drawerType` (below); none without `drawerItems` | beside the primary pane at 320dp (2026-12-12)    | shown          |

## The drawer and the rail's menu button (2026-11-23, ported from e-store)

From e-store's `nav-rail.tsx` (`handleMenuTrigger$`), `nav-root.tsx` (`drawer` mode, drawer items)
and `layout.tsx` (`LayoutDrawer`, `LayoutDrawerFloating`). Owner's rules (2026-11-23): no rail
expansion; no drawer when there are no drawer items; the rail's menu button always stays.

- No `drawerItems`: nothing is rendered from 600px, and the rail's menu button stays on show but
  is a native `disabled` button (Tab skips it, a click does nothing, no `aria-expanded`). e-store
  instead resolves its `auto` trigger to "expand the rail"; the owner rejected that here.
- `drawerType="standard"`: the rail's button opens and closes the drawer in the scaffold's nav
  track (from 600px), listing every drawer item and their children.
- `drawerType="modal"` (default, e-store's): the same, because e-store's rail button turns a
  modal drawer into the standard one (`drawerType.value = 'standard'`).
- `drawerType="floating"` (e-store's Component Gallery): a card beside the rail with the children
  of the rail destination whose `href` matches a drawer item with `items`, shown while that
  destination is hovered or focused, with e-store's chat-bubble pointer arrow at it. A
  `popover="manual"` in the top layer, opened from a `useTask$` (no eager JavaScript). It closes
  when the pointer leaves rail and card, when focus leaves both (ours; e-store only on Escape), and
  on Escape from anywhere (focus inside goes back to the destination). Tab reaches it after the
  rail's last control (it follows the rail in the page). The rail's button ("Dock drawer" /
  "Undock drawer") docks it: the current section's card then sits in the nav track.
- Below 600px, always: the app bar's menu button (e-store's `drawer="auto"`, `Layout.Root drawer`)
  opens the modal drawer (`<dialog>`, `Modal position="left"`) with `drawerItems`, or the rail
  items when there are none (e-store's `navDrawerItems` fallback), children as indented rows.
  Leaving 600px upwards closes it.
- Floating: a card on e-store's `--layout-drawer-bg` (`surface-container-low`), with the panes'
  corners (`--layout-pane-radius`, below) and `shadow-2` (e-store: an ad-hoc shadow), plus the
  pointer arrow. The color is e-store's choice, not an M3 role for a floating card.
- Docked (and the standard drawer): NO surface, corners or shadow. The drawer sits transparent on
  the scaffold's `surface-container`, like the rail, with a 4px end margin (`me-1`), and the
  primary pane starts at the track's end (no margin track). Sources, which agree: e-store
  `packages/ui/src/components/layout/layout.tsx` ~1874-1882 (docked: `relative me-1 min-h-0
min-w-0 overflow-hidden`; its comment: a tinted docked slab was rejected by the owner,
  2026-11-11) and the reference app on the recovered drive
  (`/Volumes/OS/Users/seanp/Desktop/work/vendure/packages/ui/src/components/layout/layout.tsx`
  1024-1036, the same classes). 2026-11-23: an earlier "colored when docked" note here was a
  misread instruction and is withdrawn.
- M3 for reference, read 2026-11-23 at https://m3.material.io/components/navigation-drawer/specs
  (token table): modal container `surface-container-low`, elevation 1dp; standard container
  `surface`, elevation 0dp; container shape 16dp on the trailing corners, 0 elsewhere; width
  360dp. The drawer is "no longer recommended" in M3 Expressive. The floating card is not an M3
  component; the owner chose e-store's look over M3 here.

- Current item (2026-11-23, owner: "two things selected"): ONE `aria-current="page"`, on the
  drawer row of the page. A rail destination whose drawer item holds the page among its children
  is drawn as current (pill and bold label, `data-current`) but announced `aria-current="true"`
  (WAI-ARIA: the current item in a set), `NavigationRail.Item current="section"`. e-store marks
  that parent `aria-current="page"` too (its `isActive`); we do not. The floating / docked card
  shows the section's name as its FIXED header (see "The drawer's header" below; hidden from AT,
  its `<nav>` is named by the section). In the compact modal a section's name is a title-small headline
  row (e-store's `navDrawerSectionVariants.headline`), not a link, then its children.
- Reviewer fixes (2026-11-23): the card never closes under focus (rail mouse-leave and hovering
  another destination wait while focus is in it); the `<aside>` keeps `popover="manual"` docked
  too (classes undo the popover box), so the show / hide task never waits on the attribute;
  `onMouseLeave$`, `onFocusOut$`, `onClick$`, `document:onKeyDown$` given to `Layout.Rail` /
  `Layout.Drawer` run beside ours (arrays) instead of being replaced; `drawerType` follows its
  prop; following a link in the floating card closes it, and its rows stay MOUNTED after it closes
  (2026-12-01: unmounting them on that click detached the link before the router's queued `Link`
  handler ran, which Qwik then skips, so the link did nothing in Chrome; e2e
  `m3-headers-drawer.spec.ts` "floating drawer card", project `chromium`); no `aria-label` on the `<aside>`s (their
  `<nav>` is the named landmark); the app bar menu button sets `aria-controls` only when a modal
  drawer exists. Left as is: keyboard reach of the floating card is DOM order (after the rail's
  footer); the disabled rail button shows no tooltip (native `disabled` gets no pointer events). Opening the compact sheet focuses a control the open panel marks `data-autofocus` (a form's first field), else the selected tab, else the close button (2026-11-24, NEW). The icon-only companion rail buttons, its hide / show tab and the compact sheet opener use the M3 plain tooltip (`data-tooltip`, the `TooltipProvider` in Root), not a native `title` (2026-11-24); the compact sheet's tabs show their labels, so they have none.

- Docked is the visitor's CHOICE (e-store `layout.tsx` 1740-1795, `isDrawerDocked`, fixed
  2026-11-23 after the owner saw a rail click turn the docked drawer back into the floating one).
  Only the rail's menu button writes it; a rail click or a page change never does. Docked on a
  page outside every section, the nav track is 0px (no `data-nav`), nothing floats on hover, and
  the button still reads "Undock drawer"; back in a section the card is docked again. The 600px
  breakpoint changes the drawer's form (the modal below it), and from 600px a lack of room can
  take it off the track (see "Drawer auto-float" below). Not persisted across reloads
  (`bind:drawerDocked` starts `false`), as e-store's.

- Groups inside a section (2026-11-24, ported from e-store's `DrawerButtonExpandable`,
  `navigation/nav-drawer-button.tsx`, for the Messages app's Google Chat sections): a child item
  with its own `items` is a GROUP, a row-sized `<button aria-expanded aria-controls>` with the
  label and an `expand_more` chevron that turns, then its rows, opening and closing with e-store's
  grid-rows transition (0fr to 1fr, 200ms standard easing, none under reduced motion). Rendered
  wherever a section's children are: the floating / docked card, the standard drawer and the
  compact modal. A group needs no `href` (`LayoutDrawerItem.href` is optional since then, as
  e-store's `NavItem.href?`). Current marking is recursive (`holds`): a page inside a group makes
  its section active (rail `current="section"`, the docked card). Differs from e-store: NEW
  `open` (start open; e-store opens only a group holding the page, which we also do); the closed
  rows are `inert` (e-store's stay in the Tab order at 0px); ids from `useId` (the docked and the
  modal drawer render the same groups); in the compact modal the group is inline, where e-store's
  modal drawer opens a level-1 item's children as a sub-pane with a back button (not ported). Not
  ported: e-store's per-row `badge` (unread counts would need the app's read state above
  `Layout.Root`).
- Type hierarchy (2026-11-24, owner: "there is no hierarchy on the typography"). Sources:
  m3.material.io/components/navigation-drawer/specs and /guidelines (read in Chrome 2026-11-24:
  rows 56dp, 28dp start padding, 12dp indicator inset; "Section label (optional)", "Dividers can
  be used to separate groups of destinations"); material-web v0_192 `_md-comp-navigation-drawer.scss`
  (headline = title-small on-surface-variant; label = label-large on-surface-variant; ACTIVE label
  weight = `label-large-weight-prominent`); Google Chat measured 2026-11-24 (e-store
  `.claude/reference/findings-from-seanperez-ui-port.md` 173: section headers 12px / 500 with a
  disclosure arrow, rows 28px). Title-small and label-large are both 14 / 20 / 500, so type size
  alone cannot rank a header above a row. What the drawer does:

  | Part                                                                                    | Role                                                             | Colour                                            | Height                             | Start                                                                           | Source                                                                                       |
  | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
  | Headline (section name; the floating / docked card's FIXED header, 64 since 2026-11-25) | `title-small`                                                    | `on-surface-variant`                              | 56 inline, 64 as the card's header | 28dp (label line)                                                               | M3 headline; e-store `navDrawerSectionVariants.headline`, `DrawerPanel` header (PORTED)      |
  | Group header (collapsible)                                                              | `label-medium` (12 / 16 / 500)                                   | `on-surface-variant`                              | 40                                 | 28dp                                                                            | Google Chat's 12px / 500; e-store `sm` density 40 (NEW for us: M3 has no collapsible header) |
  | Row                                                                                     | `label-large`                                                    | `on-surface-variant`                              | 56 (`--layout-drawer-row-height`)  | 28dp with its icon; 40dp without one in a section (e-store's 12px child indent) | M3 / material-web                                                                            |
  | Current row                                                                             | `label-large` bold (`--text-label-large-prominent--font-weight`) | `on-secondary-container` on `secondary-container` | 56                                 | as a row                                                                        | material-web `active-*`                                                                      |
  | Divider                                                                                 | `Separator` (`outline-variant`), 8dp above and below             |                                                   |                                    | full row width                                                                  | M3 guidelines; e-store `my-2`                                                                |

  Dividers: before a section and after it when more items follow (compact modal, standard
  drawer), and before every group but the first. A child row draws its own `icon` (since
  2026-11-24; Messages gives Shortcuts their icons and conversations `person` / `groups` /
  `smart_toy`). The old `data-nested:ps-13` (52dp, lined up with a parent icon that is never
  drawn) is gone. Row height stays M3's 56; Google Chat's 28 / e-store's 48 is an OWNER DECISION
  (a density option would be a `LayoutConfig` field). Checked in Chrome 2026-11-24 (apps/web
  1568px docked, 700 docked, 390 modal, light and dark; ui playground 390 modal).

- With no drawer items the rail's menu button is never shown open and is named `menuLabel`
  ("Open menu"), whatever dock choice a route with a drawer left behind (2026-11-24, second
  agent's finding: a site whose `drawerType` is `floating` read "Undock drawer" on a disabled
  button).
- ~~Drawer items PER ROUTE~~ (2026-11-24, withdrawn the same day): the site gave `drawerItems`
  only on `/messages/` routes, so hovering Messages floated nothing from Home, Contacts or Maps
  (owner: "it also stops the hover from working").
- The menu button follows the CURRENT page; hover follows the HOVERED destination (2026-11-24,
  owner: "only when your on a route or rail item that has a drawer items does the hamburger
  colapse become active and the hover / drawer works"). Give `drawerItems` the SAME full list on
  every route (e-store's model, rule L24); the Layout decides the rest:
  - `menuEnabled` (Root, context): floating, `!!activeSection` (the page is inside a destination
    with children); standard / modal, `hasDrawer` (that drawer lists everything on every page).
    Disabled, the button is the plain `menuLabel`, never shown open, native `disabled`.
  - `docked` (unchanged): `drawerDocked && activeSection`. The dock CHOICE (`drawerDocked`)
    persists across pages but docks only inside a section.
  - Hover / focus (`peekAt$`, `peekSection`) is blocked only while a section is actually DOCKED
    (`docked`), not by the choice. So on a page outside every section any destination with
    children floats its card, whatever the choice; inside a section with it docked, nothing floats
    (e-store's: hover never swaps the docked panel).
  - Differs from e-store (NEW, owner's request): e-store's button is enabled on every page
    (`nav-rail.tsx` 188-191 `hasDrawerChildren` looks at ALL drawer items) and reads Dock /
    Undock there; and with the choice docked on a page outside every section, e-store floats
    nothing on hover (`layout.tsx` 1697-1700 returns while `isDrawerDocked`). Ours: disabled
    there, and hover floats.
  - A click on a row in the floating card from another page navigates; on arrival the section
    docks if the choice is docked (the card hides and the same `<aside>` takes the nav track).
    Focus then falls to the body (the popover hid under it); not handled.
  - App side: `apps/web/src/routes/layout.tsx` `DRAWER_GROUPS` (rail `href` -> groups); /admin
    passes none. Checked in Chrome 2026-11-24 (site at 1000 / 700 / 390 in iframes, light and
    dark; playground Overview disabled, categories enabled).

## Supporting pane: beside the primary pane from 600px (2026-12-12, owner)

Owner 2026-12-12, after Google Calendar's side panel was measured in Chrome at 765px wide (Tasks /
Contacts open): "everything maintains its size just the companion pane goes over the main pane".
Calendar keeps its side panel at its own 320px beside the main pane, and the main pane takes
what is left (its week grid keeps its column width and scrolls sideways inside it).

- From 600px the supporting pane always has its track: `--layout-support-expanded` (320dp) plus
  the 24dp spacer, beside the primary pane. The primary pane takes what is left (212px at 700,
  277px at 765, 356px at 844 with the companion rail shown). CSS only.
- Below 600px it has no track: while open it fills the primary pane's cell (`support-sheet:`) and
  the primary pane is `invisible` under it (not `display: none`: its visible tasks still start
  and its scroll position is kept, m3-hierarchy H3). A pane left expanded is collapsed at `qinit`
  on a phone, so the page shows on load.
- `support-sheet:` / `support-pane:` (`global.css`, e-store's names) are now plain `< 600px` /
  `>= 600px` media variants.
- Opening (companion rail, app bar opener, `Layout.SupportToggle`, `openCompanion`) moves focus to
  the pane's `data-autofocus` control, else its first control; Close gives it back to the opener.
- REMOVED 2026-12-11 / 12: the 840px line, the squeeze into a sheet (e-store's
  `supportPaneSqueezed`, ported 2026-11-29: `--layout-support-squeeze`, the
  `[data-layout-support-fit]` probe, `data-support-sheet`, the `supportSheet` / `supportSheetOpen`
  context signals), the `popover="manual"` modal side sheet (scrim, `inert`, Escape / scrim
  dismiss, exit motion) and the 2026-12-11 "take the primary pane's place" mode between 600 and
  840px. Differs from e-store, which still squeezes into a sheet.
- Measured in WebKit 2026-12-12: 390 (pane fills the screen, focus Name, Close returns to "Show
  side panel"), 700 x 800, 765 x 746 `/maps/`, 874 x 294 `/maps/`, 1280 x 800 (pane 320 beside
  main, focus Name, Close returns to the rail button, no page overflow).

## Safe areas (NEW 2026-11-29, not in e-store)

Owner 2026-11-29: "some os or browsers like iOS have safe areas ... if there is margin on left or
right in landscape it can probably be deleted since the safe area is there".

- **Opt in:** every app's viewport meta has `viewport-fit=cover` (QWIK-DEFAULTS.md 2026-11-29).
  Without it iOS Safari letterboxes the page inside the safe area in landscape, filling the side
  bars with the body's background, and our margin stacks inside that. With it the page reaches
  the screen edges and `env(safe-area-inset-*)` is non-zero (WebKit, "Designing Websites for
  iPhone X", read 2026-11-29).
- **Variables** (`global.css`, on `:root`): `--safe-top` / `--safe-bottom` / `--safe-left` /
  `--safe-right`, plus `--safe-inline-start` / `--safe-inline-end` (swapped under `[dir=rtl]`).
  Use these, never `env()` directly: one place to read, and tests can set them.
- **Scaffold:** `padding` = the four insets, so the app bar, rail and companion rail sit inside
  them. Each EDGE margin track is `--layout-edge-start` / `-end` / `-bottom` =
  `max(0px, --layout-margin - inset)`, so an edge is `max(margin, inset)`, never margin + inset
  (WebKit: `padding-left: max(12px, env(safe-area-inset-left))`; "Safe area insets are not a
  replacement for margins"). Inner insets (pane rulers, app bar rulers) keep `--layout-margin`.
- **Bottom, below 600px** (fixed 2026-11-29, owner: "why is the margin bottom fucked up"): the
  first version padded the SCAFFOLD's bottom too, which showed a scaffold-coloured band under the
  pane. Now the pane runs to the edge and the OUTER pane at the bottom pads its content:
  `--layout-pane-safe-bottom` (set on `scaffold-body` below 600px) makes the pane rulers' bottom
  inset `max(margin, inset)`, and a bleed pane's `inset`; a pane nested in a padded pane does not
  add it again. WebKit: backgrounds to the edge, content inside the safe area.
- **Fixed parts that follow the insets:** the rail's bottom row (`--layout-edge-bottom`), the
  floating drawer's height, the side-panel toggle (8dp above `max(margin, inset)`), the squeeze's
  end margin (`--layout-edge-end`), a `:fullscreen` pane, the skip link, `@seanperez/chat`
  `MessagesWindow`, the site's floating form check and the map's pseudo full screen.
- **Review panel 2026-11-29** (opus, sonnet, fable; RULE 3): all three agreed the approach. OPEN:
  inside the Modal sheets the content's own `px-6` adds to the inset (59 + 24 in landscape), not
  `max()` (opus); the standalone PWA has no `apple-mobile-web-app-status-bar-style`, so its top
  inset is untested (all three); `[dir="rtl"]` does not catch `dir="auto"` (fable, opus).
- **Top layer** (outside the scaffold): `Modal` full-screen (and compact) dialogs pad all four
  sides; the start / end side sheets pad their edge, top and bottom; the bottom sheet pads its
  bottom; the supporting pane's modal sheet pads its end edge, top and bottom and GROWS by the end
  inset so its content keeps 400dp; the snackbar sits 16dp above the home indicator and at
  `max(16dp, inset)` from the sides; the side-panel toggle sits inside the end inset and above
  the home indicator. `Sheet`'s body already had `pb-[env(safe-area-inset-bottom)]`.
- **Measured** (2026-11-29): Chrome at 390 / 844 with no insets, every track unchanged. With the
  variables set to iPhone landscape values (59px on the notch side, 21px bottom): scaffold
  padding 59 / 21, rail beside the notch, the bottom row 3px (24 - 21), the supporting sheet 459px
  wide with 59px end padding. iOS simulator (iPhone 18 Pro) portrait: app bar under the status
  bar, composer above Safari's toolbar. Landscape on the simulator: NOT checked (simctl cannot
  rotate; DeviceHub needs a person). Android Chrome: not checked.

## Drawer subheads (NEW 2026-11-29, not in e-store)

A drawer GROUP (a child with its own `items`) is e-store's accordion by default. `collapsible: false`
draws M3's drawer subhead instead ("Navigation drawers can include headers, subheads, and
dividers", m3 navigation-drawer guidelines, read 2026-11-29): the label over rows that are
always shown, no button, no chevron, `role="group"` named by the label. `action: { href, label,
icon }` adds one trailing icon-button link (Google Contacts' "+" beside Labels). Owner 2026-11-29:
"why are there dropdowns". Contacts' "Fix & manage" and "Labels" use it; "Create label" is the
"+". Known gaps (review panel 2026-11-29): the action link takes no current-page mark on its own
route; the subhead ignores `nested` (its inset is fixed). Tested in `apps/web/e2e/m3-headers-drawer.spec.ts`.

## Drawer auto-float (NEW 2026-11-25, not in e-store)

Owner, 2026-11-25: "the drawer can change to floating and forced back into docked if necessary to
keep the two panes open if the min width of each pane isnt met". Approved design and research:
`packages/ui/.claude/notes/drawer-auto-float-2026-11-25.md` (option C, second agent agreed).
M3's "levitate" (m3.material.io/foundations/layout/scaffold/panes, read 2026-11-25: "A co-planar
pane can float when switching breakpoint or orientation").

- The dock CHOICE (`drawerDocked`; `drawerOpen` for standard) is kept and still drives `data-nav`.
  CSS decides the track (`layout.css` "Drawer auto-float"): the drawer's width, or 0px when
  docking it would leave a pair of panes under its minimum while floating it would not:
  - a two-pane `ListDetail` needs `--layout-list-detail-min` (43rem, paired by a spec with the
    container query literal);
  - the primary pane beside an expanded supporting pane (from 600px) needs `--layout-body-min`
    (360px, e-store's token).
    When even the floating drawer cannot keep a pair, the drawer stays docked (owner). Server-rendered
    pages are right at every width before JavaScript.
- `Layout.Root` renders an `aria-hidden` probe (`[data-layout-nav-fit]`) whose width is the same
  decision, and ONE ResizeObserver on it (set up at `qinit`) writes `navRoom`. Context:
  `docked` = choice AND room (the slide out, the floating card and hover follow it), `navForced`
  = no room. The scaffold shows `data-nav-effective="floating"` (or `"modal"`) while forced.
- The rail's menu button shows the EFFECTIVE state while forced (owner): floating, it opens and
  closes the current section's card ("Open menu" / "Close menu", `aria-expanded` = the card);
  standard / modal, it opens the modal drawer (`aria-controls` = `${drawerId}-modal`), which a
  resize past 600px then leaves open. The choice is untouched and comes back with the room.
- Motion (measured in Chrome 2026-11-25): dragging the window across the line starts NO track
  transition (the track's computed value keeps its `%`), so the drawer goes at once and returns
  at once; a pane opening or closing changes it, so the 300ms slide runs with the `inTrack`
  exit. Before JavaScript, or while the track closes, the clipped rows leave the Tab order: the
  docked `<aside>` is a size container (`layout-nav`) and its card is `visibility: hidden` under
  1px. Reduced motion: the scaffold's guard, unchanged (L23).
- Not ported: e-store's supporting-pane squeeze into a sheet (`supportPaneSqueezed`), planned
  (`.claude/PLAN.md`). Specs: `layout.spec.tsx`, `apps/web/e2e/drawer-auto-float.spec.ts`.

## The drawer's header (2026-11-25, from e-store's `DrawerPanel`)

Owner, 2026-11-25: "the drawer should have its header so contacts stays static up there in all
the drawers including the floating there should be a pane header or drawer header make sure they
are similar and match the spec ... just needs to be added with the correct margin for the
scrollbars". Until then the section's name was the first row of the scrolling list.

- Floating and docked card: the section's name in a header row OUTSIDE the scroller
  (`drawerHeader`, `data-qds-drawer-header`), then the scrolling list. e-store's `DrawerPanel`
  (`layout.tsx` 1552-1592): a `pane-header-flex` header with the label in title-small
  on-surface-variant, then the scrolling `<nav class="scrollbar-pane flex-1 overflow-y-auto">`.
  Differs: no `Separator` under it (our pane header has none, and the two are to match); the
  header is on `layout-drawer-header-rulers` (title on the rows' 28dp label line, M3 drawer).
- Matches the pane header: the same height (`--layout-pane-header`, 64dp) and the same top, so
  the drawer's title and the primary pane's title share one centre line (measured in Chrome
  2026-11-25 at 1697px on /contacts/: both headers 64-128px, both titles centred at 96px). The
  TYPE differs on purpose: the drawer's headline is M3's title-small (navigation drawer specs,
  material-web `headline-*`), the pane's title is title-large (M3 pane header). Owner may want one
  role for both: ask.
- Scrollbar: the list's track starts AT the header's edge (`--scrollbar-track-margin-start: 0`)
  and keeps 20dp at the end (the card's rounded corner), as a pane's track starts below its
  sticky header (`.scrollbar-pane:has(> .pane-header-bleed)`). No top inset: the 64dp header is
  the inset (the old 12dp `pt` is gone). The compact modal's list does the same under its own
  fixed bar (`Modal.CloseTitleAction`, 64dp, "Menu" + the close button), which it already had.
- Not changed: the compact modal and the standard drawer list EVERY destination, so their
  section names stay inline headlines between dividers (they scroll); only the modal's bar is
  fixed. Sticky section headlines there are an owner question (PLAN.md).
- Checked in Chrome 2026-11-25: docked Contacts (1697px) scrolled 40px, the header stayed, rows
  clipped at its edge, thumb starting at it; floating Contacts card hovered from Home; docked
  Messages in a 1000px iframe; compact modal in a 390px iframe (bar 0-64, list from 64, track
  margin 0). Light theme not checked (no colour changed).

## Drawer auto-float: one pane, and below 840px (2026-12-01)

Owner: "as the screen size gets smaller it should switch automatically to the floating mode".
Two additions to "Drawer auto-float" (`layout.css`): a third pair, the body ALONE, must keep
`--layout-body-min` (360px) beside the docked drawer; and from 600px to 839px the drawer always
floats (`--layout-nav-fit: 0px`), the same line where the supporting pane becomes a sheet (L5,
HOUSE). The dock choice is kept and returns from 840px. Measured (WebKit): a 620px window gave the
pane 476px (was ~220), a 756px landscape phone 612px (was 372). The list pane's FAB keeps 16px
above the 40px phone tap floor at every width (`--safe-tap-bottom` less `--layout-edge-bottom`):
56px from the screen's edge in portrait and landscape.
While the FAB shows, the list pane pads its end by the FAB's height plus its margins, so the last
row scrolls out from under it (a landscape phone's FAB covered the last contact's More button).

## The drawer's create action (2026-12-01, NEW, not in e-store)

The site no longer puts a FAB on the rail (owner, after a RULE 3 panel): a FAB on only some
destinations moved every rail destination by about 80px between apps, and a landscape phone's
rail has no room for one. A top-level `LayoutDrawerItem` takes `create: { label, icon, href? }`:
an extended `FAB` under the section's title in the floating / docked card, outside the scroller
(Google's web apps put "Compose" / "Create contact" / "New chat" at the top of their sidebar).
With `href` it is a link; without, it calls `Layout.Drawer onCreate$(sectionHref)`. The list
pane's FAB (`Layout.ListDetail fab`) now sits in the list pane's own lower end corner and shows
below 600px and, from 600px, whenever the drawer is NOT docked (`layout.css` "Pane FAB": closed,
floating, or forced to float, `data-nav-effective`). Never both on screen. `Layout.Rail fab`
still exists in the library; the site does not use it.

### Removed: the collapsed nav strip (2026-12-13 to 12-14)

e-store Mail's nav strip was built here on 2026-12-13 and removed on 2026-12-14 (owner: "remove
the strip"); it came from one review agent's proposal, not the owner. Undocked, the create action
is back in the list pane header.

### A click always docks (2026-12-14)

Owner: "the drawer has to open and it smooshes the main pane thats fine if thats what the user
wants they can close the sub pane". Short of room (auto-float), the rail's menu button still
DOCKS the drawer: `navOverride` in `Layout.Root`, `data-nav="open"` gives the full track
(`layout.css`). Auto-float decides only what the page does by itself. The override ends when the
visitor closes the drawer.

No room for the drawer AND an open supporting pane at their widths (the click finds the drawer
auto-floated: at 600-840px rail, drawer, gap, side pane and companion rail alone need 728px; at
~1000px on Messages the two panes add theirs): the click closes the side pane first (owner's
choice, 2026-12-14; it applies wherever they do not fit, not only below 840px). The override then
lasts across resizes and navigation until the visitor closes the drawer or opens the side pane
("click wins"). While it can only dock, the button is named "Open menu", also while the hover card
shows. Opening the side pane again ends the override (a `useTask$` on `supportExpanded`), so
auto-float decides again and floats the drawer.

## The app bar's end on the page's grid (2026-12-14)

Owner: "why the buttons are not in their grid in the header". With a companion rail, the app
bar's trailing track IS the rail's column (`--layout-trail-width`, the account button centred) and
the track before it is the pane margin (`--layout-margin`), so the search (`pane` area) ends on
the last pane's margin line, where that pane header's buttons end. The last pane always ends at the
rail, so nothing moves when the side panel opens or closes. Below 600px (no rail) unchanged: the
account button ends on the 16px margin. Test: `apps/web/e2e/panes-min-width.spec.ts` "app bar".
The end column is the rail's 56px: room for ONE 40dp button (the account menu); a second end action
needs its own track. OPEN (owner, 2026-12-15): with the companion rail HIDDEN its column is gone and
the pane runs to the scaffold margin, so the search (still at the rail line) ends 32px before the
pane header's buttons.

## Panes keep a minimum width, then scroll (2026-12-14, HOUSE)

Owner: "the pane is supposed to have a min width and it can shrink until then"; "the whole pane
not just the footer"; "the scrollbars also"; "you're missing the gap"; "rounded on both sides".
From 600px `scaffold-body` sets the pane rulers' content column to `minmax(--layout-body-min minus
the two margins, 1fr)` and `overflow-x: auto`: a narrower track scrolls the WHOLE primary pane
sideways (one scrollbar along its bottom edge), while the pane itself stays in its track with its
corners and the gap to the supporting pane. A bleed pane (the map) stays fluid; a bleed pane holding
a list-detail scrolls like any pane. e-store's body column has a minimum but nothing scrolls past
it. Rejected the same day: running the pane on UNDER the supporting pane (lost the gap and the
rounded end corners).

## The rail's FAB (2026-11-24, ported from e-store)

`Layout.Rail fab` (JSX): e-store's `Layout.Rail fab` / `NavRail fab` (`layout.tsx` ~1030-1075,
`navigation/nav-rail.tsx` ~360-375; used by e-store `apps/master` for "New project"). A box above
the destinations (`py-3`, centred in the icon column, `data-layout-rail-fab`), the JSX rendered
through `freshJsx` as e-store does (the Qwik rc JSX-prop bug, `utils/jsx-prop.ts`). M3, read
2026-11-24 at m3.material.io/components/navigation-rail/guidelines: "The menu icon and FAB should
always be top-aligned"; a FAB nested in the rail rests at elevation level 0 (the box sets the FAB's
shadow to none, level 1 on hover: ours). FAB guidelines (same date): lower end corner in compact
and medium windows, the rail in expanded ones. The rail is hidden below 600px, so the page puts its
own FAB in its pane there (the site: `components/app-action.tsx`). Not ported: e-store's extended
FAB in the expanded rail (no expanded rail here).

Not ported from e-store: the expanded rail (`railMenuTrigger="expand"`), density, icons-only
rail, the drawer resize sash, `panelContent`, sub-pane navigation inside the modal drawer, the
fade transition of the floating card.

Panes are square and edge to edge under 600px, and have 28px corners and 24px margins from 600px.
The scaffold is the height of the window and does not scroll; each pane scrolls inside itself.

## Layout mode and the pane radius (2026-11-23, ported from e-store as is)

Owner: "the drawer should match ... the same as the panes ... if its compact its tighter".

- `--layout-pane-radius` (`tokens/layout/layout.css`), from e-store
  `packages/ui/src/tokens/layout/layout.css` lines 1181-1199: `0px` below 600px, `--radius-xl`
  (28px) from 600px, `--radius-lg` (16px) in `[data-layout-mode="compact"]`. The primary pane,
  the supporting pane (from 600px), the floating drawer card and
  `Card rounded="pane"` all read it, so their corners always match. e-store's `data-pref-rounded`
  user preferences are not ported.
- `Layout.Root layoutMode="default" | "compact"` (e-store's prop, `data-layout-mode` on the
  scaffold). Compact, from e-store lines 460-467: `--layout-margin` is the compact 16px at every
  width, `--layout-pane-spacer: 16px`, `--scrollbar-track-margin: 8px`. Not ported: its
  `--layout-scaffold-bottom` override (e-store's `@theme` froze that row at 24px; ours reads
  `var(--layout-margin)` on the scaffold, so it follows) and its `--layout-item-*` density tokens
  and Item density switch (our Item does not read them).
- Measured in Chrome 2026-11-23 (playground, 1681px window, the `layoutMode` knob in the Theme
  companion): default: panes and the card 28px; compact: panes, the supporting pane and the
  card 16px, pane spacer 16px (the docked drawer to pane gap is 0 since the change below); below 600px
  (412px iframe): `--layout-pane-radius` 0px in both modes, pane square and full width.

## API

| Part                    | Props                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Layout.Root`           | `LayoutConfig` (below), `bind:drawerOpen?`, `bind:drawerDocked?` (both start `false`), `bind:supportExpanded?`, `bind:activeCompanion?`, `bind:trailShown?`, ids (`mainId`, `drawerId`, `railId`, `supportId`, `trailId`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `Layout.AppBar`         | `title`, `menuButton?` (default: `Layout.Root drawer`), `menuLabel?`; actions in the slot                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `Layout.Rail`           | `menuLabel?`, `closeMenuLabel?`, `dockLabel?`, `undockLabel?`, `menuIcon?`, `menuOpenIcon?`, `fab?` (JSX), `aria-label?`; slot: more `Layout.RailItem`s                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `Layout.RailItem`       | `icon`, `label`, `current?`, plus `<a>` props (`href`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `Layout.Drawer`         | `header?` (modal title), `closeLabel?`, `closeIcon?`, `panelLabel?`; rows from `drawerItems` (no slot)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `Layout.Pane`           | `role="primary"`, `bleed?` (full-bleed content such as a map: no insets, no scroll; e-store's, ported 2026-11-23); slot: a `Layout.PaneHeader` and ONE body element                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `Layout.PaneHeader`     | `title`, `headingLevel?` (2), `titleId?` (the heading's `id`, for `aria-labelledby` on the region it titles; `id` is the `<header>`'s, which holds the actions too, NEW 2026-11-24), `fullscreen?` / `fullscreenLabel?` (a `FullscreenButton` on the pane's `<main>` after the actions, NEW 2026-11-24, see below), `backHref?` / `backLabel?` ("Back") / `backIcon?` ("arrow_back"): a link `IconButton` before the title, marked `data-pane-header-back` (FROM E-STORE `pane-header.tsx`, 2026-11-24); `hideTitle?` (false): the heading stays for screen readers only and a spacer keeps the actions at the end, as Google Contacts' person page (NEW 2026-11-24, owner); `subtitle?` (a line under the title, M3 app bar subtitle: label-medium, on-surface-variant, the bar stays 64dp) and `leading?` (JSX between Back and the title: an avatar or logo), both NEW 2026-11-25, see "Pane header: subtitle, leading, title width"; actions in the slot |
| `Layout.SupportingPane` | `header`, `closeLabel?`, `closeIcon?`; slot: ONE body element; named slot `header-actions` (FROM E-STORE, 2026-11-25): the open companion's actions in the title row, before Close (the site's Contact me "More" menu)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `Layout.CompanionRail`  | `apps?: { id, label, icon, emphasis? }[]` (default `Layout.Root companions`; `emphasis`: see "An emphasized companion"), `hideButton?` (true), `hideLabel?`, `showLabel?`, `hideIcon?` (`chevron_right`, turned 180deg while hidden; U4, 2026-11-25), `aria-label?`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `Layout.SupportToggle`  | `icon`, `label`, `app?`, `onToggle$?`: opens the supporting pane from anywhere                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `Layout.DrawerItem`     | `current?`, `nested?`, plus `<a>` props: a drawer row (router `Link`) for rows a host renders itself                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `Layout.MenuButton`     | `label?`, `closeLabel?`, `icon?`, `openIcon?`: opens the modal drawer (the app bar's, below 600px)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `Layout.Footer`         | slot. Optional: the site does not render it (owner 2026-11-24: an app layout has no site footer in M3); without it the bottom row is only the margin                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## List-detail: `Layout.ListDetail` (NEW 2026-11-24, not in e-store as a part)

M3's list-detail canonical layout as TWO PANES
(m3.material.io/foundations/layout/canonical-layouts/list-detail and /breakpoints/expanded, read
2026-11-24: "A list-detail layout uses two panes", a 360dp fixed pane, "The spacer between panes
is 24dp"; one pane on compact, the back button only in single-pane detail view, a selection state
only in two-pane, a placeholder in the detail pane until something is chosen).

```tsx
<Layout.Pane role="primary" bleed aria-label="Contacts">
  <Layout.ListDetail view={id ? "detail" : "list"} fab={<AppFab />}>
    <Layout.ListPane aria-labelledby="t">
      <Layout.PaneHeader title="Contacts (2)" titleId="t" />
      <div>{/* ONE body: a List.Root rovingFocus, or an EmptyState */}</div>
    </Layout.ListPane>
    <Layout.DetailPane bleed?>
      <Layout.PaneHeader title="Name" backHref="/contacts/" />  {/* + ONE body */}
    </Layout.DetailPane>
  </Layout.ListDetail>
</Layout.Pane>
```

- The part is the bleed primary pane's one root; the primary pane turns transparent
  (`[data-pane="primary"]:has(> [data-qds-list-detail])`, `layout.css`), so the two panes are two
  `surface` cards with `--layout-pane-radius` on the scaffold, `--layout-pane-spacer` between.
- ONE element (flattened 2026-11-29, owner: "flatten the nesting"): `Layout.ListDetail` IS the
  grid of the two panes; until then it was a size-container `<div>` around a grid `<div>`, because
  an element cannot query its own size. The container is now the `<main>` itself
  (`container: list-detail / inline-size` on `[data-pane="primary"]:has(> [data-qds-list-detail])`,
  `layout.css`), so a pane header sits pane > grid > main > scaffold. Checked in Chrome at 1280 /
  700 / 390 (two panes, one pane + back, list + FAB) and on Contacts' `panes="one"`. (It was
  briefly reverted while a WebKit e2e reload hang was blamed on it; the RULE 3 panel found the
  hang was the spec reloading mid-load, fixed in `site-updates.spec.ts`.)
- Two panes from a 43rem CONTAINER width (`@container/list-detail`), list fixed at
  `--layout-pane-fixed` (360px, e-store's token name). Below it, `view` (from the URL, rule L19)
  picks the one pane shown. The container is the primary pane, so a docked drawer and an open
  supporting pane push two-pane mode to a wider window (Contacts with both open: about 1430px).
- `[data-pane-header-back]` (the PaneHeader back link, or any element carrying the attribute)
  is hidden in two-pane mode by the container query.
- `fab`: the compact FAB, at the list pane's lower end corner, below 600px and in list view only
  (from 600px it is the rail's).
- Each pane is a `layout-pane-rulers` scroller (`scrollbar-pane`); `DetailPane bleed` for a
  detail that scrolls itself (a chat transcript with a pinned composer).
- `panes="one"` (NEW 2026-11-25, owner: Contacts had "an extra pane" next to Google's): ONE pane
  at every width, the one `view` names, the back arrow always shown (`layout.css`). Google Contacts
  measured 2026-11-25: the list is its own page, a person replaces it with a back arrow. Contacts
  uses it; Messages keeps the default `two`.
- Playground: `/list-detail/`. Used by Contacts and Messages in `apps/web`.
- e-store's apps (chat, contacts) split ONE pane with a border; its gallery shows two surfaces
  with `gap-(--layout-pane-spacer)`. We took the two surfaces (M3's text). NOT PROOFED by the owner.

An app's drawer sections (Contacts' Frequent, Trash, labels) are plain `LayoutDrawerItem` data in
the app's `DRAWER_GROUPS` entry (`apps/web/src/routes/layout.tsx`); each is a route. A dialog
reached from the drawer is a route too (rows are links): `/contacts/import/`.

## Pane full screen (NEW 2026-11-24, not in e-store)

**Since 2026-12-01 the target is the SCAFFOLD** (`Layout.Root scaffoldId`, default
`layout-scaffold`), not `<main>`: owner, "don't we need the side pane to be available in
fullscreen". In full screen the app bar, rail and drawer are hidden and take no track (`layout.css`
"Full screen"); the panes, the supporting pane and the companion rail stay, so a companion opens in
place (Messages' Details no longer leaves full screen first). With the drawer docked, the list
pane's FAB takes over the create action. Checked in Chromium; WebKit headless has no element full
screen, so the e2e test skips there.

`Layout.PaneHeader fullscreen` ends the header with a `FullscreenButton` (e-store's, cut to any
element; `fullscreen-button.md`) whose target is the primary pane's `<main>`. Opt-in per page: the
site uses it on Contacts. e-store's layout has no pane maximise or full screen (checked
2026-11-24), so this is new; the button is e-store's.

- The pane in full screen: the UA box (fixed, inset 0, 100%), `bg-surface`, square corners
  (`[&:fullscreen]:rounded-none` in `pane`).
- No button where the browser cannot (iPhone, a refusing iframe). No button on the supporting
  pane: a second agent advised against a desktop-only one (2026-11-24). Panes without a header (Home,
  Maps) have none; the map has MapLibre's own control instead (one button per action).
- Overlays: see `fullscreen-button.md`.

## Opening a companion from the page: `openCompanion` (NEW 2026-11-24, not in e-store)

`openCompanion(layout, id, opener?)`, exported beside `layoutContextId`: from a page's own
control (a list row), open the supporting pane on companion `id` the way the companion rail's
buttons do. It moves focus into the pane and notes `opener` for focus to return to when the
pane closes (setting the signals by hand does neither). Browser only, in an event handler: `const layout = useContext(layoutContextId)`, then
`openCompanion(layout, "contact", element)`. Used by `/contacts/` on the site.

## State and context

`Layout.Root` owns all layout state and is the only provider of `layoutContextId`
(ids, `config`, `drawerType`, `drawerOpen`, `drawerDocked`, `hoveredRailHref`, `peek`, `hasDrawer`,
`activeSection`, `docked`, `drawerModalOpen`, `supportExpanded`, `trailShown`, `activeCompanion`).
State goes up: keep a signal in the app when the app needs it, bind it into the root, and every
part reads and writes it through context. No part keeps its own copy.

The root turns the state into data attributes on the scaffold (`data-nav`, `data-support`), and
CSS turns those into track sizes, so the server-rendered page is laid out before JavaScript runs.

A supporting pane that starts expanded covers a phone screen as a sheet: leave `supportExpanded`
false at the start unless the app only runs on wide windows.

## ARIA and keys

Landmarks: `<nav>` (both rails, named), `<header>`, `<main>`, `<aside>` (drawer and supporting
pane, named by their `header`), `<footer>`. A skip link to the primary pane is the first focusable
element. The menu buttons carry `aria-controls` and `aria-expanded` (the rail's: the drawer;
the app bar's: the modal drawer, `${drawerId}-modal`; none while disabled); the companion buttons carry
`aria-controls` and `aria-pressed`. Escape closes a modal sheet, and so does a click on its scrim.
The navigation drawer's modal sheet is a `<dialog>`; the supporting pane's is a `popover="manual"`
made modal by setting `inert` on the scaffold's other regions while it is open (see "Compact
screens" below). Both move focus in and give it back to the control that opened them.

## Styles

Grid placement and the inner grids are CSS utilities in `tokens/layout/layout.css`
(`layout-scaffold`, `scaffold-rail`, `scaffold-nav`, `scaffold-appbar`, `scaffold-body`,
`scaffold-support`, `scaffold-trail`, `scaffold-footer`, `layout-appbar-rulers`,
`layout-pane-rulers`, `pane-header-bleed`, `layout-rail-rulers`); sizes are tokens in
`tokens/layout/layout-tokens.css`. `layoutVariants` (tv) applies them and adds surface, shape and
type.

## Usage

Pages use props only: no `q:slot`, no classes on the parts.

```tsx
const supportExpanded = useSignal(false);
const activeCompanion = useSignal<string | null>(null);

<Layout.Root
  title="My app"
  activeHref={location.url.pathname}
  railItems={[{ href: "/", icon: "widgets", label: "Components" }]}
  // A section with children: the floating card on hover / focus of "Components".
  drawerItems={[
    { href: "/", label: "Components", icon: "widgets", items: pages },
  ]}
  drawerType="floating"
  themeToggle
  companions={[{ id: "about", label: "About", icon: "info" }]}
  bind:supportExpanded={supportExpanded}
  bind:activeCompanion={activeCompanion}
>
  <Layout.Rail />
  <Layout.Drawer />
  <Layout.AppBar />
  <Layout.Pane role="primary">
    <Layout.PaneHeader title="Page" />
    <div>...</div>
  </Layout.Pane>
  <Layout.SupportingPane header="About">
    <div>...</div>
  </Layout.SupportingPane>
  <Layout.CompanionRail />
  <Layout.Footer>...</Layout.Footer>
</Layout.Root>;
```

## Built from other components

`Layout.AppBar` is a `TopAppBar` and `Layout.Rail` is a `NavigationRail` (see their own docs):
the layout parts add only the scaffold placement and the menu button. `Layout.RailItem` is
`NavigationRail.Item`.

## Data props and context (for a CMS)

`Layout.Root` takes the scaffold's content as plain serialisable data (`LayoutConfig`) and puts
it in the layout context as `config`; every part reads it there. A part's own prop wins.

| `Layout.Root` prop | Type                        | Read by                                                                                                                                                                                                   |
| ------------------ | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`            | `string`                    | `Layout.AppBar`                                                                                                                                                                                           |
| `titleHref`        | `string`                    | `Layout.AppBar`                                                                                                                                                                                           |
| `activeHref`       | `string`                    | `Layout.Rail`, `Layout.Drawer` (the current item)                                                                                                                                                         |
| `railItems`        | `LayoutRailItem[]`          | `Layout.Rail` (each item's optional `prefetchBundles`, NEW 2026-11-24, goes to its `Link` and to the compact drawer's row for it)                                                                         |
| `drawerTitle`      | `string`                    | `Layout.Drawer` (the modal drawer's title)                                                                                                                                                                |
| `drawerItems`      | `LayoutDrawerItem[]`        | `Layout.Drawer`, `Layout.Rail` (none: no drawer)                                                                                                                                                          |
| `drawerType`       | `modal\|standard\|floating` | `Layout.Drawer`, `Layout.Rail` (e-store's)                                                                                                                                                                |
| `drawer`           | `auto\|off`                 | `Layout.AppBar`, `Layout.Drawer` (compact modal)                                                                                                                                                          |
| `themeToggle`      | `boolean \| "rail"`         | `Layout.Rail` footer, `Layout.AppBar` below 600px; `"rail"`: the rail footer, and below 600px the compact drawer's footer (`ThemeToggle look="full"`), never the app bar (e-store's L7, owner 2026-11-24) |
| `layoutMode`       | `default\|compact`          | the scaffold (`data-layout-mode`: margins, spacer, corners)                                                                                                                                               |
| `companions`       | `LayoutCompanion[]`         | `Layout.CompanionRail`, `Layout.SupportingPane`                                                                                                                                                           |
| `sourceColor`      | `string` (hex)              | the theme (see `theme-changer.md`)                                                                                                                                                                        |
| `colorMode`        | `light\|dark\|auto`         | the theme                                                                                                                                                                                                 |

State props: `bind:drawerOpen`, `bind:drawerDocked`, `bind:supportExpanded`, `bind:activeCompanion`,
`bind:trailShown`, `bind:color`, `bind:mode`.

## Motion: slide, not reflow (2026-11-24, NEW, not in e-store)

Owner, 2026-11-24: scrollbars appeared and vanished while the drawer, panes and groups animated,
and the drawer's text re-wrapped as it grew; "it looks nicer also if the text looks like its
sliding out of the drawer not apearing in the drawer as it grows".

M3 (read in Chrome 2026-11-24): transition patterns, "Beyond screen bounds" (navigation drawer,
sheets): components "slide on and off screen without changing shape"; "Coplanar sheets shrink the
available area for content" (so the primary pane reflowing as its track narrows is expected);
"A nav drawer enters from the left helping users understand where it's located when it's off
screen". Navigation drawer guidelines: "Don't wrap label text", and "When a navigation drawer
animates on screen, it uses an enter and exit transition pattern". Durations and easing are
unchanged: the scaffold's tracks 300ms (`medium-2`) Standard, groups 200ms (`short-4`) Standard.

e-store (read 2026-11-24): its docked drawer animates its own `width` (300ms) with
`overflow-hidden`; its panels are `absolute inset-0`, so they reflow too; no `scrollbar-gutter`,
no fixed-width content, and its docked drawer also disappears at once on close. Nothing to port.

How (`layout.css` "Slide, not reflow"):

- `layout-slide` on the region in the track (the docked / standard drawer, the supporting pane
  from 600px): `overflow: clip`. It clips like `hidden` but is not a scroll container (MDN
  `overflow`; Chrome 90, Firefox 81, Safari 16), so no scrollbar and nothing a focused row can
  scroll sideways.
- `layout-slide-content` on its one content box (the drawer card, the supporting pane's panel):
  `inline-size` = `min-` = `max-inline-size` = `--layout-slide-size`, the region's final width
  (drawer: `--layout-drawer-panel-width` less the 4px `me-1`; pane: `--layout-support-expanded`).
  The scroller inside never narrows: no horizontal bar, no reflow.
- It rides on the moving edge: the drawer's card on the track's END (`justify-end`), so it slides
  out from behind the rail; the supporting pane's panel on its START, so it slides in from beside
  the companion rail. Logical alignment, so right-to-left mirrors (checked in Chrome).
- From 600px the panel, not the `<aside>`, is the pane's `surface` with the pane radius, so the
  rounded surface slides in whole.
- Exits keep the content while the track closes:
  - Drawer: `LayoutDrawer`'s `inTrack` stays true (with the docked section in `trackSection`)
    until the scaffold's `grid-template-columns` transition ends (`afterTrackTransition`:
    `getAnimations()` after two frames, a 450ms timeout, at once when nothing runs, e.g. reduced
    motion). The scaffold's `data-nav` follows `docked` at once. Meanwhile the `<aside>` is
    `data-closing` and `inert`. Re-docking mid-exit cancels it (task `cleanup`). Leaving the
    docked section by a link plays the same exit with that section's rows.
  - Supporting pane from 600px: always laid out (`md:flex`), hidden while collapsed with
    `visibility`, transitioned over the track's 300ms. Visibility interpolates as visible until
    the end (CSS Transitions), in every engine, so no `display` / `overlay` discrete transition
    (rule L26; Firefox cannot transition `display`, MDN BCD). Hidden, it leaves the focus order
    and the accessibility tree.
  - `close$` clears `activeCompanion` (which the app's slot content follows) only after the exit:
    after the track transition (below 600px there is none, so at once).
- Groups: the row wrapper is `overflow: clip` (no scroll container), and the drawer's scroll body
  (`drawerBody`, also the floating card and the compact modal) has `scrollbar-gutter: stable`
  (Tailwind `scrollbar-gutter-stable`; MDN: Chrome 94, Firefox 97, Safari 18.2; no effect with
  overlay scrollbars), so a group opening past the drawer's height no longer makes every row jump
  8px when the bar comes. Cost: with a classic bar the rows' end inset is 20px, not 12px, even
  while the list fits (owner to decide, see PLAN.md).
- Reduced motion: no transition anywhere (the scaffold's guard, `md:motion-reduce:` and
  `max-md:motion-reduce:` variants, the latter added because Tailwind sorts a breakpoint variant
  after `motion-reduce:`, so the compact sheet still slid).

Measured in Chrome (rAF samples, 1000px window, before -> after): docking the Messages drawer, a
horizontal bar on the drawer's list for 5 frames and a row 161 -> 204px wide -> no bar, the row
204px every frame and moving 42 -> 100px from behind the rail; undocking, gone in one frame ->
slides out over 300ms; opening the supporting pane, a horizontal bar for 4 frames and its content
33 -> 264px wide -> no bar, content and title constant (320 / 224px); collapsing a group, the bar
toggling mid-animation and rows 212 <-> 204px -> rows 204px throughout. Modal drawer and sheet
(390px): already slid at a fixed width; the drawer's bar now there from the first frame.
NOT PROOFED: Safari / iOS and Firefox (the owner's devices), reduced motion run live (rule order
read from the stylesheet).

## Surfaces and elevation

| Region                                | Color role                                                                 | Elevation      |
| ------------------------------------- | -------------------------------------------------------------------------- | -------------- |
| Scaffold, app bar, navigation rail    | `surface-container`                                                        | 0              |
| Panes (primary, supporting)           | `surface`                                                                  | 0              |
| Drawer card, floating (from 600px)    | `--layout-drawer-bg` (`surface-container-low`), the pane radius, e-store's | 2 (`shadow-2`) |
| Drawer, docked / standard             | none: transparent on the scaffold (e-store, reference app)                 | 0              |
| Drawer, modal (below 600px)           | `surface-container-low` (`Modal`)                                          | 1 (`shadow-1`) |
| Supporting pane as a modal side sheet | `surface-container-low`                                                    | 1 (`shadow-1`) |
| Companion rail                        | transparent                                                                | 0              |
| Companion rail as the bottom bar (below 600px) | `surface-container` | 0 |
| Menus (the account menu)              | `surface-container`                                                        | 2 (`shadow-2`) |

Levels are Material 3's: modal navigation drawer and modal side sheet level 1, menu level 2.

`--field-bg` (the patch an outlined field's floated label paints over its outline) follows each
fill: the `bg-surface*` utilities in `tokens/utilities.css` set it, and a part whose fill comes
from a responsive variant sets it beside the fill (the supporting pane: `md:[--field-bg:...]`
with `md:bg-surface`, `max-md:` on the sheet and its header). Rule: any container with its own
fill sets `--field-bg` to that fill (see `text-field.md`).

## Insets are grid tracks

No layout part has a side padding or a margin. Every inset and gap is a TRACK of a ruler grid in
`tokens/layout/layout.css`, sized by a token in `layout-tokens.css`:

| Grid                          | Tracks                                                                     |
| ----------------------------- | -------------------------------------------------------------------------- |
| `layout-appbar-rulers`        | inset, leading, 12, title, 20, pane, 8, trailing, inset (`appbar-*` place) |
| `layout-pane-rulers`          | inset, content, inset (e-store's three tracks)                             |
| `layout-drawer-header-rulers` | margin, leading, title, trailing, margin                                   |
| `layout-drawer-rulers`        | 12, rows, 12                                                               |
| `layout-footer-rulers`        | margin, content, margin                                                    |
| `layout-trail-rulers`         | an 8px top row, then one row per button                                    |

Headers (2026-12-13, owner: "the leading area grid is for the buttons the middle one is for the
title ... the margin is worked out by the main grid"; RULE 3 audit). The pane header's row, the
supporting pane's header and the drawer header are three areas with the app bar's names,
`[leading-start] auto [leading-end title-start] minmax(0,1fr) [title-end trailing-start] auto
[trailing-end]`, on the pane's content column: Back, a leading image or the collapsed create FAB
in leading, the title in title, the actions in trailing. An empty leading area is 0 wide, so the
title starts on the margin line. ONE lead line (owner): the pane margin. The title, Back, both
create buttons and the list rows' leading element start on it; a pane-level list reaches the
pane's edges by subgrid (wrappers take the pane's columns, `layout.css`) and its rows pad by
`--layout-item-ps` / `--layout-item-pe` (e-store's names) = the pane's insets. No overhang
(owner, as e-store): a button's BOX sits on the margin line at both ends. What is left as
padding is INSIDE a control (a drawer row's 16px, the skip link's pill), which is the control's
own shape, not layout. The app bar's controls never move: its end inset does not change when
the drawer, the supporting pane or the companion rail opens or closes.

## An emphasized companion: `LayoutCompanion.emphasis` (NEW 2026-11-24, not in e-store)

Owner, 2026-11-24: the site's "Contact me" must stand out from the other companions. One
companion can carry `emphasis: "primary" | "tonal"`; unset keeps the rail's own colours. It is
data on the companion (serialisable, a CMS can store it), drawn by the `emphasis` variant of the
`companionPill` slot, in the rail AND in the compact sheet's tab row (the pane header shows only
the title, the compact opener only its own `showIcon`, so neither needs it).

| `emphasis` | Resting pill / icon                              | Selected (`aria-pressed` / `aria-selected`)      |
| ---------- | ------------------------------------------------ | ------------------------------------------------ |
| unset      | none / `on-surface-variant`                      | `secondary-container` / `on-secondary-container` |
| `primary`  | `primary-container` / `on-primary-container`     | `primary` / `on-primary`                         |
| `tonal`    | `secondary-container` / `on-secondary-container` | `secondary` / `on-secondary`                     |

PROOFED 2026-11-24, read in Chrome: m3.material.io/components/navigation-rail/specs (active
indicator `secondary-container`, icon `on-secondary-container`, inactive `on-surface-variant`);
/components/floating-action-button/specs (default FAB colours `primary-container` /
`on-primary-container`: the rail's FAB, so `primary` at rest reads as the rail's one emphasized
action); /components/icon-buttons/specs (filled toggle selected `primary` / `on-primary`; tonal
default `secondary-container` / `on-secondary-container`, tonal toggle selected `secondary` /
`on-secondary`; state layers hover 8%, focus 10%, pressed 10%). The state layer of an
emphasized pill is its content colour (`before:bg-current`). All pills now also show focus and
pressed layers (`opacity-focus`, `opacity-pressed`); the 2px `secondary` focus outline stays.

`tonal` at rest is the same colour as an unset companion's SELECTED pill: prefer `primary`.
Measured in Chrome 2026-11-24 (`primary`, default source colour): icon on pill, light 13.28:1
resting / 6.42:1 selected, dark 7.22:1 / 7.7:1 (M3 asks 3:1). The resting pill against the
rail's `surface-container` is only 1.11:1 in light (1.76:1 dark): the icon carries the contrast,
the pill is a tint. Name and tooltip are the companion's `label`, unchanged.

## Hide / show side panel

`Layout.CompanionRail` renders ONE fixed button at the bottom end (`hideButton`, `hideLabel`,
`showLabel`, `hideIcon`): a 40dp circle while the rail shows; with the rail hidden, a tab on the viewport
edge that peeks 24px and slides out on hover or focus. Hiding the rail closes the supporting pane.
Its centre is on the rail's light / dark switch's line (2026-11-29, owner: "the light dark switch
in the rail should match the toggle on the sub rail"): 4dp above the bottom edge
`max(margin, inset)` (switch 48dp, tab 40dp). Measured in Chrome at 700 x 600 and 844 x 390: both
centres equal. With the rail hidden the 24px peek sits in the 24px end margin.

## Phones: the companion rail as a bottom bar (2026-12-13)

Owner 2026-12-11: "the companionrail should just change its css to become a bottom rail", and an
open companion is "full screen modal no rounded edges", animated from where the rail is. NEW, not
in e-store (its phone companion bar is a separate NavigationBar, installed app only). RULE 3 panel
2026-12-11 (opus, sonnet, fable): keep the restyle; 56dp pill, a label, no shortening.

- Below 600px the SAME `Layout.CompanionRail` `<nav>` sits in the scaffold's bottom row, edge to
  edge (`scaffold-trail`: `bottom-start / bottom-end`, `1 / -1`; the row is `auto` when a trail
  exists, as the footer's). `layout-trail-rulers` turns into two rows: `tabs` 4rem (M3 navigation
  bar height) and `margin` = `--safe-tap-bottom` (the home indicator / the browser's tap zone).
  Fill `surface-container` (rule S2). Items: a label-medium label (`aria-hidden`, the button is
  named by `aria-label`) under a 56 x 32 pill, 64dp tall, centred, never shortened.
- The primary pane ends on the bar: below 600px it keeps no bottom inset of its own there.
- An open companion: the supporting pane spans `bar-start / body-end` (over the app bar, down to
  the bar), square, `surface`, and slides UP from behind the bar (`translate`, then a delayed
  `visibility`, rule L26; `afterTrackTransition` waits for it before clearing the companion).
  Escape closes it (not when a menu or dialog inside it takes the key). A navigation or a window
  crossing below 600px closes it (`close$`); focus returns to the bar's button.
- Removed with it: the app bar's "Show side panel" opener (`sidePanelIcon` / `sidePanelLabel`),
  the sheet's tab row (`companionTabsLabel`, `role="tablist"` / `tabpanel`), and Messages'
  phone-only Contact me / details buttons in its header (the bar has them).
- The hide toggle (2026-12-14): shown, a 40dp circle in the bar's end cell (chevron down); hidden,
  the SAME peeking tab as from 600px (48 x 40, 24px showing, slides out on hover / focus), at the
  same height. At every width the toggle is centred in a 64dp row standing on `--safe-tap-bottom`
  (owner: "as far down as possible like the mobile one in all layouts"), and light / dark (rail
  footer, phone drawer footer) stands 8px over that floor (`--layout-rail-margin-bottom`), so both
  centre on one line (owner: "move the switch down to the same line"). Bar size checked against
  m3.material.io/components/navigation-bar/specs (read 2026-12-14): the Expressive flexible bar is
  64dp (6 + 32dp indicator 56 wide + 4 + 16dp label + 6), the 80dp baseline bar "not recommended";
  ours measures the same.

HISTORY (2026-11-23 to 2026-12-13): below 600px the rail was hidden; the opener was first a
peeking tab, then (2026-11-29) the app bar's "Show side panel" action, and with two or more
companions the open pane began with a WAI-ARIA tab row. Until 2026-12-11 the pane was a
`popover` modal side sheet below 840px (its proof and the L22 "complementary vs dialog" item are
moot). Until 2026-12-13 it filled the primary pane's cell below 600px.

## Each app's side panel: the supporting pane follows the route (2026-11-24)

Owner (2026-11-24): the rail holds the site's apps and each app brings its own side panel. No
library change: the app's ONE `Layout.Root` (rule L2) passes `companions` for the current route
and renders the pane's content by `activeCompanion` (`apps/web/src/routes/layout.tsx`).

- Mechanism, from e-store's UI gallery (`packages/ui/src/routes/layout.tsx`: one `Layout.Root`,
  the supporting pane's content chosen from `useLocation().url.pathname`, its `/bleed/` demo).
  e-store's backend instead gives every app its own `Layout.Root`
  (`apps/backend/src/routes/apps/(apps)/<app>/layout.tsx`); not taken (contradicts L2, and the
  rail would remount on every app switch). A route rendering its own `Layout.SupportingPane`
  was also rejected (review agent): the sheet's `inert` on the other regions would outlive an
  `<aside>` unmounted while open, and `supportId` would remount per navigation.
- Client navigation with the pane open switches it to the new route's panel (a `useTask$` on
  the route's panel id); a closed pane stays closed. A panel outside the route's list (the
  account menu's "Theme colors..." on `/maps/`) can still be opened: pass `header` yourself,
  since the pane's default title is the open companion's label FROM THE LIST.
- PROOFED 2026-11-24, read in Chrome: m3.material.io/foundations/layout/canonical-layouts/supporting-pane
  ("Use the supporting pane layout when the secondary content is only meaningful in relation to
  the primary content"; beside the focus pane from Expanded, fixed 360dp; below it in compact /
  medium, where "a bottom sheet can be useful"); m3.material.io/components/side-sheets/guidelines
  (standard side sheets hold "a list of actions that affect the screen's primary content, such as
  filters"; modal side sheets "preferred in compact breakpoints"). The Map panel (map style) fits
  both. Home has NO panel (2026-11-24): its Theme panel moved to the account menu's theme dropdown
  (`AccountMenu themeColors`; owner: "if its in the menu it should be a menu not go into the
  pane"), and site-wide theme controls are not "about" Home's content anyway. A route with no
  panel passes `companions={[]}`, renders no `Layout.CompanionRail`, and an open pane closes on
  the way there (the pane stays mounted, so its sheet takes `inert` off on close).
  m3.material.io/foundations/layout/canonical-layouts/list-detail read the same day: not
  applicable (no parent-child content).
- Contact (owner, 2026-11-24): its OWN companion on every route, after the route's own panels
  ("you can add more rail items to change the sub pane"), so the companion rail now shows on
  every route. When a route change drops the open companion (the Map panels leaving /maps/), the
  pane switches to the new route's first one; Contact stays open across routes. The pane has no
  `header`: it titles itself with the open companion's label.
- NOT PROOFED: M3 puts the compact / medium supporting pane BELOW the focus pane; ours sits
  beside it from 600px and fills its cell below (owner 2026-12-12, "Supporting pane: beside the
  primary pane from 600px").

### Overlay app bar: NOT ported (2026-11-24)

e-store's `Layout.AppBar look="overlay"` (its `layout.css` "Overlay app bar", used by
`packages/maps`) was studied for `/maps/` and left out: its selectors assume a wrapper around
the bar (ours is the grid item itself), its bar carries a floating search pill with its own
surface (ours is a bare title and an avatar, unreadable over tiles without one), the map's
top-end controls would sit under the avatar, and no M3 page describes a transparent top app bar
(floating over content is M3's search bar). Revisit if Maps gets a search pill.

## Pane header: subtitle, leading, title width (NEW 2026-11-25, not in e-store)

Owner's decision 2026-11-25: the M3 app bar's subtitle and an avatar on `Layout.PaneHeader`, so
Messages' conversation header (Back, avatar, name, "Space · 3 members", actions) is the library's
header and not hand-built (rule H5 in `.claude/rules/m3-hierarchy.md`).

```tsx
<Layout.PaneHeader
  title="Site updates"
  titleId="t"
  subtitle="Space · 3 members"
  leading={<ChatAvatar person={p} />}
  backHref="/messages/"
>
  <IconButton icon="info" label="Conversation details" />
</Layout.PaneHeader>
```

- Order: Back, `leading`, then the title block (title over subtitle), then the slot's actions,
  then `fullscreen`.
- PROOFED 2026-11-25, m3.material.io/components/app-bars/specs read in Chrome: anatomy lists
  container, leading button, trailing elements, headline, SUBTITLE; "App bars can be customized to
  include: An image or logo, A subtitle, A filled icon button"; token set "App bar - Size - Small":
  container 64dp, `md.comp.app-bar.small.title.font` 22/28 weight 400 (title-large),
  `md.comp.app-bar.small.subtitle.font` 12/16 weight 500 tracking 0.5 (label-medium); colour roles
  headline on-surface, subtitle on-surface-variant; "Small with subtitle" keeps the small bar.
  `leading` as an AVATAR after Back is Google Chat's (HOUSE); M3 names an image or logo.
- Title width: the title (`paneTitle`, and the title block) truncates with an ellipsis and keeps a
  minimum of 6rem (`min-w-24`, about seven title-large characters). Before 2026-11-25 it was
  `min-w-0` and collapsed to one letter at about 1000px with the drawer docked and the side panel
  open (the pane was 272px). Actions that do not fit are the HOST's to move into an overflow
  menu (M3 app bars: trailing actions that do not fit go into an overflow menu); the library does
  not hide them. Messages does it by the pane's container width (`messages-thread.tsx`).
- `hideTitle` with `subtitle`: both are screen-reader only.

### Review panel fixes (2026-11-29, opus / sonnet / fable, blind)

- Full screen pads by every inset in an UNLAYERED rule (`.layout-pane-rulers.scaffold-body:fullscreen`):
  the layered one lost to the bleed pane's `padding: 0` (opus, fable; read from the compiled CSS).
- Maps: the map runs under the home indicator (its bleed pane drops the bottom inset); the bottom
  controls add `--layout-pane-safe-bottom` instead. Pseudo full screen is `inset: 0` (the safe-area
  inset let the page show through the notch band, fable) with the controls at max(margin, insets).
- The supporting sheet: max(margin, inset) at the end and the bottom, not margin + inset (fable).
- Snackbar `position="start"` from 600px: `max(24px, inset-start)` (fable).
- OPEN: focus return when the sheet opened below 600px closes at 600-839px (the opener is then
  hidden); the app bar action beside the Messages header's own Contact me / Details (owner).

### The browser's own bottom bar (2026-11-29)

`--safe-tap-bottom` (`global.css`): the lowest a TAPPABLE control's bottom edge may sit. The home
indicator, and in a phone's browser tab (`(pointer: coarse) and (display-mode: browser)`) at least
40px, so a control 16px above it is at 56px: Safari takes taps near the bottom edge to show its
toolbar (Apple: "expected behavior", WebKit bug 194235) and nothing in CSS reports that bar. Panes
at the bottom edge pad by it (`--layout-pane-safe-bottom`), as do the supporting sheet and the
snackbar. Text may sit lower (Maps' credits); buttons may not. Research, the three agents' findings
and the proof: workspace `.claude/notes/browser-bottom-bar-2026-11-29.md`.

HISTORY (2026-11-29 to 2026-12-13): pages that opened the side panel themselves marked those
controls `data-layout-opens-support` so the app bar's opener hid. Both the app bar opener and the
attribute are gone since the phone bottom bar (2026-12-13): the bar is the one opener.

### Pane header on scroll (2026-11-29)

**Superseded 2026-12-08 (owner: align to e-store):** the header never changes on scroll, as
e-store's (`pane-header.tsx` `bg-surface`, no scroll animation): no colour change, no shadow. The
colour change and the band behind the scrollbar below are removed. HISTORY:

M3 app bar tokens (material-web v0_192 `top-app-bar-small`): `container-color` `surface`,
`on-scroll-container-color` `surface-container`. The pane header follows them by CSS alone (a
scroll-driven animation over the pane's first 4px, `pane-header-bleed`). Checked in Chrome on
`/contacts/sean-perez/`: rest rgb(17,19,24) = surface, scrolled rgb(29,32,36) = the app bar's
surface-container, back to surface at the top.

2026-12-01 (owner: "its not the full width"): the header ends at the pane's scrollbar, so the pane
paints the same colour as a header-tall band behind it (`--pane-header-band`, a registered
`<color>` animated on the pane's own `scroll(self)` timeline; a scroll container's background
stays put). e-store's pane header does not change colour at all (`pane-header.tsx`: flat
`bg-surface`); ours follows M3's `on-scroll-container-color`.

Also 2026-12-01: `--layout-pane-rulers-body` is registered `inherits: false`. A list-detail's bleed
`<main>` sets it to `minmax(0, 1fr)` and its panes inherited it, so a tall detail overflowed its
body row and lost the bottom inset.
