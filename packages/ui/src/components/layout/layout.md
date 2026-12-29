# Layout

The Material 3 scaffold as compound components. One `Layout.Root` per app.
https://m3.material.io/foundations/layout/scaffold/overview

Rewritten 2026-12-15 (owner: "you have completely overcomplicated a simple grid system"). The
grid comes first; each feature's behaviour is short and comes after. The dated proofs,
measurements and owner quotes this file used to carry are kept verbatim in the workspace note
`.claude/notes/layout-md-history-2026-12-15.md`.

## The layout grid (read this first)

One rule, one place: workspace `.claude/rules/ui-m3-layout.md` section 0. Do not restate it here.

All of it is in `tokens/layout/layout.css`; sizes are tokens in `tokens/layout/layout-tokens.css`.

## The parts

| Part                    | Element     | What it is                                                          |
| ----------------------- | ----------- | ------------------------------------------------------------------- |
| `Layout.Root`           | `<div>`     | The scaffold grid. Owns all layout state                            |
| `Layout.AppBar`         | `<header>`  | The top app bar: a `TopAppBar` placed in the scaffold               |
| `Layout.Rail`           | `<nav>`     | The navigation rail (a `NavigationRail`). Its menu button controls the drawer |
| `Layout.Drawer`         | `<aside>`   | The rail's drawer. None without `drawerItems`                       |
| `Layout.Pane`           | `<main>`    | The primary pane: the page                                          |
| `Layout.PaneHeader`     | `<header>`  | A pane's header                                                     |
| `Layout.PaneContent`    | `<div>`     | A pane's one body                                                   |
| `Layout.ListDetail`     | `<div>`     | Two panes inside the primary pane's track                           |
| `Layout.ListPane` / `Layout.DetailPane` | `<section>` | Those two panes                                     |
| `Layout.SupportingPane` | `<aside>`   | The second pane, beside the primary one                             |
| `Layout.CompanionRail`  | `<nav>`     | The trailing rail. Its buttons control the supporting pane          |
| `Layout.SupportToggle`  | `<button>`  | Opens the supporting pane from anywhere                             |
| `Layout.MenuButton`, `Layout.DrawerItem`, `Layout.RailItem` | | Small parts; see "API" |

Every part is optional except `Root` and `Pane`.

## Usage

```tsx
<Layout.Root
  title="My app"
  activeHref={location.url.pathname}
  railItems={[{ href: "/", icon: "widgets", label: "Components" }]}
  drawerItems={[{ href: "/", label: "Components", icon: "widgets", items: pages }]}
  drawerType="floating"
  themeToggle
  companions={[{ id: "about", label: "About", icon: "info" }]}
  bind:supportExpanded={supportExpanded}
  bind:activeCompanion={activeCompanion}
>
  <Layout.Rail />
  <Layout.Drawer />
  <Layout.AppBar
    actions={[{ id: "help", icon: "help", label: "Help", href: "/help/" }]}
    trailing={<AccountMenu user={user} />}
  />
  <Layout.Pane role="primary">
    <Layout.PaneHeader
      title="Page"
      subtitle="Three items"
      backHref="/"
      actions={[{ id: "add", icon: "add", label: "Add", href: "/new/" }]}
    />
    <Layout.PaneContent gap="md">...</Layout.PaneContent>
  </Layout.Pane>
  <Layout.SupportingPane>...</Layout.SupportingPane>
  <Layout.CompanionRail />
</Layout.Root>
```

List-detail:

```tsx
<Layout.Pane role="primary" bleed aria-label="Contacts">
  <Layout.ListDetail view={id ? "detail" : "list"}>
    <Layout.ListPane aria-labelledby="t">
      <Layout.PaneHeader title="Contacts" titleId="t" />
      <List.Root rovingFocus>...</List.Root>
    </Layout.ListPane>
    <Layout.DetailPane>
      <Layout.PaneHeader title="Name" backHref="/contacts/" />
      <Layout.PaneContent>...</Layout.PaneContent>
    </Layout.DetailPane>
  </Layout.ListDetail>
</Layout.Pane>
```

## API

Headers take their parts as PROPS (owner 2026-12-15; e-store's `Navigation.AppBar` props
`leading` / `pane` / `trailing` and `AppBarAction` data). Each item is a direct child of its area.

| Part                    | Props |
| ----------------------- | ----- |
| `Layout.Root`           | `LayoutConfig` (below); `bind:drawerOpen`, `bind:drawerDocked`, `bind:supportExpanded`, `bind:activeCompanion`, `bind:trailShown`, `bind:searchOpen`, `bind:color`, `bind:mode`; ids (`mainId`, `drawerId`, `railId`, `supportId`, `trailId`, `scaffoldId`) |
| `Layout.AppBar`         | `title?` (default: Root's), `titleHref?`, `leading?` (JSX), `pane?` (JSX: a search bar, in the middle), `actions?` (`AppBarAction[]`), `trailing?` (JSX: the account menu), `menuButton?`, `menuLabel?` |
| `Layout.PaneHeader`     | `title`, `subtitle?`, `backHref?` / `backLabel?` / `backIcon?`, `create?` (`{label, icon, href?, onClick$?}`), `leading?` (JSX: another button), `avatar?` (JSX, beside the title), `actions?` (`AppBarAction[]`), `trailing?` (JSX: menus, toggles), `headingLevel?` (2), `titleId?`, `hideTitle?`, `fullscreen?` / `fullscreenLabel?` |
| `Layout.PaneContent`    | `gap?` (`none` `sm` `md` `lg`; default `md`), `width?` (`full`, `text` = a readable line length), `align?` (`stretch`, `start`, `center`), `fill?` (in a `bleed` pane: as tall as the pane, the first child scrolls) |
| `Layout.Pane`           | `role="primary"`, `bleed?` (the content fills the pane: a map, a list-detail) |
| `Layout.ListDetail`     | `view?` (`list` / `detail`, from the URL), `panes?` (`two` default, `one`) |
| `Layout.DetailPane`     | `bleed?` (a detail that scrolls itself: a transcript with a pinned composer) |
| `Layout.SupportingPane` | `header?` (default: the open companion's label), `closeLabel?`, `closeIcon?`; named slot `header-actions` (the open companion's actions, before Close) |
| `Layout.Rail`           | `menuLabel?`, `closeMenuLabel?`, `dockLabel?`, `undockLabel?`, `menuIcon?`, `menuOpenIcon?`, `fab?` (JSX), `aria-label?`; slot: more `Layout.RailItem`s |
| `Layout.Drawer`         | `header?` (the modal drawer's title), `closeLabel?`, `closeIcon?`, `panelLabel?`, `onCreate$?`; rows from `drawerItems` (no slot) |
| `Layout.CompanionRail`  | `apps?` (default: Root's `companions`), `hideButton?`, `hideLabel?`, `showLabel?`, `hideIcon?`, `aria-label?` |
| `Layout.SupportToggle`  | `icon`, `label`, `app?`, `onToggle$?` |
| `Layout.DrawerItem`     | `current?`, `nested?`, `prefetchBundles?`, plus `<a>` props |
| `Layout.MenuButton`     | `label?`, `closeLabel?`, `icon?`, `openIcon?`: opens the modal drawer (below 600px) |

`AppBarAction` (`top-app-bar.tsx`): `id`, `label`, `icon`, `href?`, `onClick$?`, `disabled?`,
`haspopup?` (`dialog` / `menu`), `selected?` (a toggle), `hiddenBelow?` (`sm` / `md` / `lg` /
`two-pane`). Not ported from e-store: an action's `items` menu, the
overflow into "More", `labelFrom`.

Order in a header. Leading, ONE button: Back, else `create`, else `leading`. App bar leading: `leading`, else the menu
button (below 600px); search mode adds no back arrow: the app's search action becomes "Close
search" (an X) in its own place (owner 2026-12-23; e-store leads with a back arrow). Trailing: `actions`, then
`trailing`, then (pane header) the full-screen button.

The title truncates and keeps a 6rem minimum. Actions that do not fit are the host's to move into
a menu (M3 app bars). A header is 64dp high (`--layout-pane-header`) and does not change on scroll.

### `LayoutConfig`: the scaffold's content as data

`Layout.Root` takes it as props and hands it to the parts through context (`config`). A part's
own prop wins.

| Prop          | Type                        | Read by |
| ------------- | --------------------------- | ------- |
| `title`, `titleHref` | `string`             | `Layout.AppBar` |
| `activeHref`  | `string`                    | `Layout.Rail`, `Layout.Drawer` (the current item) |
| `railItems`   | `LayoutRailItem[]`          | `Layout.Rail` |
| `drawerItems` | `LayoutDrawerItem[]`        | `Layout.Drawer`, `Layout.Rail` (none: no drawer) |
| `drawerTitle` | `string`                    | the modal drawer's title |
| `drawerType`  | `modal\|standard\|floating` | `Layout.Drawer`, `Layout.Rail` |
| `drawer`      | `auto\|off`                 | `Layout.AppBar`, `Layout.Drawer` (compact modal) |
| `themeToggle` | `boolean \| "rail"`         | `"rail"`: the rail footer, and below 600px the compact drawer's footer; never the app bar (rule L7) |
| `layoutMode`  | `default\|compact`          | the scaffold (`data-layout-mode`: 16px margins and spacer, 16px corners). The visitor's own choice is `applyLayoutMode(mode)`: `data-layout-mode` on `<html>`, saved, put back before first paint by `ThemeModeScript`; it wins over this prop |
| `companions`  | `LayoutCompanion[]`         | `Layout.CompanionRail`, `Layout.SupportingPane` |
| `sourceColor`, `colorMode` | | the theme (`theme-changer.md`) |

## State

`Layout.Root` owns all layout state and is the only provider of `layoutContextId`. Keep a signal
in the app when the app needs it and bind it into the root; no part keeps its own copy. The root
turns state into data attributes on the scaffold (`data-nav`, `data-support`, `data-trail`) and
CSS turns those into track sizes, so the server-rendered page is laid out before JavaScript runs.
Never decide visible layout from a window width in render (rule L19).

## By window size

| Width      | Rail   | Drawer                                   | Supporting pane                          | Companion rail |
| ---------- | ------ | ---------------------------------------- | ---------------------------------------- | -------------- |
| under 600  | hidden | modal `<dialog>` from the app bar's menu button | bottom sheet above the bottom bar | the bottom bar |
| 600 to 839 | shown  | per `drawerType`; none without `drawerItems`    | beside the primary pane, 320dp    | trailing rail  |
| 840 and up | shown  | per `drawerType`; none without `drawerItems`    | beside the primary pane, 320dp    | trailing rail  |

Panes are square and edge to edge under 600px. From 600px they have 24px margins and the pane
radius (`--layout-pane-radius`: 28px, 16px in compact mode), shared by the panes, the floating
drawer card and `Card rounded="pane"`.

## Behaviour, per feature

Short on purpose. The reasons, proofs and measurements are in the history note.

### Drawer and the rail's menu button

- No `drawerItems`: no drawer; the rail's menu button stays, natively `disabled` (owner). No rail
  expansion.
- `drawerType="floating"`: a card beside the rail showing the children of the hovered or focused
  rail destination (`popover="manual"`). The rail's button docks it into the scaffold's nav
  track. `standard` / `modal`: the button opens the drawer in the nav track, listing everything.
- Below 600px: the app bar's menu button opens the modal drawer (`Modal position="left"`).
- Give `drawerItems` the same full list on every route (rule L24). The menu button is enabled
  only on a page inside a section with children; hover floats any section's card unless a section
  is docked.
- Docked is the visitor's choice (`bind:drawerDocked`); only the rail's button writes it.
- ONE `aria-current="page"`, on the drawer row of the page. The rail destination holding it is
  `aria-current="true"`.
- A child item with its own `items` is a group: an `aria-expanded` row that opens its rows.
  `collapsible: false` makes it an M3 subhead (label over always-shown rows); `action` adds one
  trailing icon link.
- The card's header is fixed above its scrolling list: the section's name, or the section's
  create button (`LayoutDrawerItem.create`, an extended FAB; `Layout.Drawer onCreate$`). While the
  drawer is not docked the create action shows collapsed in the list pane's header instead.
- Surfaces: the floating card is `surface-container-low` with the pane radius and `shadow-2`; the
  docked and standard drawer paint no surface (owner 2026-11-23).
- Type: headline title-small, group header label-medium, rows label-large, current row bold.

### Drawer auto-float (not in e-store; owner 2026-11-25, 2026-12-01, 2026-12-14)

- A docked drawer gives up its track when it would leave the panes under their minimum
  (`--layout-body-min` 360px; `--layout-list-detail-min` for two panes) and takes it back when
  the room returns. From 600 to 839px it always floats. The choice is kept. Decided in CSS; a
  probe (`[data-layout-nav-fit]`) and one ResizeObserver tell `Layout.Root`.
- A click on the rail's menu button always docks (`navOverride`, `data-nav="open"`). If the
  drawer and an open supporting pane do not both fit, the click closes the supporting pane first.

### Panes

- A pane keeps a minimum content width (`--layout-body-min` less its margins); a narrower track
  scrolls the WHOLE primary pane sideways. A `bleed` pane (a map) stays fluid (owner 2026-12-14).
- `bleed`: no margins, no scroll; the content fills the pane.
- Lists in a pane run from pane edge to pane edge and their rows pad by the pane's margins
  (`--layout-item-ps` / `--layout-item-pe`), so row content starts on the header's lead line.
- Full screen (`Layout.PaneHeader fullscreen`): the scaffold goes full screen; the app bar, rail
  and drawer hide, the panes and the companion rail stay.
- Print: the scaffold is a plain block, the chrome is left out, colours print as ink on paper.

### List-detail

- `Layout.ListDetail` is the one root of a `bleed` primary pane. It draws no box
  (`display: contents`, owner 2026-12-29: "why is there an invisible box around anything"): the
  `<main>` is the grid of the two `surface` panes, list | spacer | detail, and they are its own
  children. The `<main>` turns transparent and never scrolls; each pane scrolls itself. The
  columns never add up to more than the `<main>` (the spacer is a track, not a gap).
- Two panes from a 43rem container width (the container is the `<main>`); the list is
  `--layout-pane-fixed` (360px). Below that, `view` picks the one pane shown.
- The back arrow (`backHref`) shows in single-pane only. `panes="one"`: one pane at every width,
  back always shown (Contacts).

### Supporting pane and companion rail

- From 600px the supporting pane has its own track (320dp plus the 24dp spacer), beside the
  primary pane at every width; it never floats (owner 2026-12-29: "why is the side panel floating
  at all it should never except maybe in the bottom drawer"; it floated from 600 to 839px
  2026-12-27 to 12-29). An open pane stays open on load and across resizes from 600px. Where the
  page has less than `--layout-body-min` beside it, it is narrower than that (owner decision
  OPEN 2026-12-29: the side panel over the page's end instead).
- Its panel does not scroll: header row, then the content, which is the only scroller.
- Below 600px the companion rail is a bottom bar (the same `<nav>`, by CSS), its items sharing
  its width equally (at least the 56dp pill each; the toggle's cell 48dp), on the home
  indicator's inset only (owner 2026-12-27). An open companion is a bottom sheet above it
  (owner 2026-12-23), opening full height (owner 2026-12-29), half by its handle. Escape closes it.
- Opening moves focus to the pane's `data-autofocus` control, else its first control; Close
  gives focus back to the opener. `openCompanion(layout, id, opener?)` does the same from a page.
- One `Layout.Root` passes `companions` for the current route and renders the pane's content by
  `activeCompanion`. A route with no panel passes `companions={[]}`.
- `LayoutCompanion.emphasis` (`primary` / `tonal`) makes one companion stand out.
- The hide / show toggle is one fixed button at the bottom end; hidden, it peeks 24px from the
  edge. It and the rail's light / dark switch centre on one line.

### Motion

- The Create button (owner 2026-12-23; NEW, not in e-store; audit `.claude/notes/ui-motion-layout-audit-2026-12-23.md`):
  ONE button to the eye, in CSS only. Docked: its width, gap and position are functions of the
  drawer's width (`100cqi` of `layout-nav`), so it moves on the track's own transition (M3's
  default spatial spring, 500ms) and folds into the pane header's 56dp button at the margin.
  Floating card: `--layout-drawer-fade` (animated on the card; enter fast spatial spring, exit
  default effects spring) fades the card's surface, shadow, arrow and rows; the button folds
  with it into the header's button when the card is the page's own section and the pointer has
  not moved to another rail destination (`data-create-here`), otherwise it fades with the card.
  Reduced motion: no animation.
- The compact modal drawer (below 600px) has two levels again (e-store's modal drawer, M3 two-pane
  pattern; built 2026-12-11, stashed with that day's patches, ported again 2026-12-23 at the
  owner's word): the main pane lists the destinations, a section with children as a row with a
  forward arrow; each section's children are their own pane with a "Main menu" back row
  (`forwardIcon`, `backIcon`, `backText`, `backLabel`). It opens on the page's section; focus moves
  to the new pane's first row; panes fade on short-4, none with reduced motion.
- Below 600px the supporting pane is M3's standard bottom sheet (owner 2026-12-23): at the bottom
  of the page's row above the bottom bar, half the row (each opening) or all of it, `Sheet`'s drag
  handle (tap / Enter cycles, arrows step, drag with fling snap; `sheet-drag.ts`, shared with
  `Sheet`), surface-container-low, 28dp top corners, level 1. The page stays visible and usable
  above it. Until the page resumes, a server-rendered open pane hides the page under it (as
  before), so the page's visible tasks wait (the WebKit freeze, `layout.css`).
- The supporting pane opens by itself only from 840px (M3 expanded): a server-rendered open pane
  is treated as collapsed below 840px until the page resumes (`data-resumed`), then collapsed;
  from 600px it opens when asked.

- A region that opens by a scaffold track (docked drawer, supporting pane from 600px) slides: it
  clips (`overflow: clip`) and keeps its content at its final width
  (`layout-slide-content`). No reflow, no scrollbar mid-animation (rule L27).
- Exits keep the content until the track has closed (`afterTrackTransition`).
- Tracks 300ms standard; groups 200ms. None under reduced motion (rule L23).

### Safe areas and short windows

- Use `--safe-top` / `-bottom` / `-inline-start` / `-inline-end` (`global.css`), never `env()`.
- An edge is `max(margin, inset)`, never margin + inset: the scaffold pads by the insets and its
  edge tracks are what the margin adds beyond them.
- Below 600px, and in a short window (from 600px wide, under 480px tall), the panes meet the
  bottom edge and pad their own content (`--layout-pane-safe-bottom`).
- `--safe-tap-bottom`: the lowest a tappable control may sit in a phone's browser tab.

## Surfaces and elevation

| Region                             | Color role                                          | Elevation |
| ---------------------------------- | --------------------------------------------------- | --------- |
| Scaffold, app bar, navigation rail | `surface-container`                                 | 0         |
| Panes (primary, list, detail, supporting) and their headers | `surface`                  | 0         |
| Drawer card, floating              | `surface-container-low`, the pane radius            | 2         |
| Drawer, docked / standard          | none: transparent on the scaffold                   | 0         |
| Drawer, modal (below 600px)        | `surface-container-low` (`Modal`)                   | 1         |
| Companion rail                     | transparent; `surface-container` as the bottom bar  | 0         |
| Menus                              | `surface-container`                                 | 2         |

Any container with its own fill sets `--field-bg` to that fill (`text-field.md`).

## ARIA and keys

Landmarks: `<nav>` (both rails, named), `<header>`, `<main>`, `<aside>` (drawer, supporting
pane), `<footer>`. A skip link to the primary pane is the first focusable element. The menu
buttons carry `aria-controls` and `aria-expanded` (none while disabled); the companion buttons
`aria-controls` and `aria-pressed`. The modal drawer is a native `<dialog>`. Name a list or
detail `<section>` with `aria-labelledby` and the header's `titleId`.

## Where it differs from e-store

The full list is the workspace's `.claude/notes/ui-differences-from-e-store.md`. For the grid:

- Headers: ours is one 3-column header grid for the app bar, pane, supporting pane and
  drawer card, with no padding; height `--layout-pane-header`, button spacing
  `--layout-header-gap`. e-store's app bar is four columns in wrapper divs, its `PaneHeader` is
  a subgrid with a flex row and slots, its drawer header is `pane-header-flex` with padding.
- `Layout.PaneContent`, `Layout.ListDetail`, drawer auto-float, the phone bottom bar, the
  supporting pane beside the page from 600px, slide motion, safe areas, pane full screen and the
  pane's minimum width with sideways scroll are ours.
- Not ported: resize handles, the bottom bar and status bar, the panel, the expanded rail,
  density, the overlay app bar, the supporting-pane squeeze into a sheet.
