# TopAppBar

Material 3 small top app bar: leading | title | trailing.
https://m3.material.io/components/top-app-bar/specs

In an app, use it through `Layout.AppBar`, which places it in the scaffold and adds the menu
button.

## Grid

The rule is `.claude/rules/ui-m3-layout.md` section 0 (workspace root); `layout.md` shows it.

- The bar is a 3-column grid: leading `auto` | title `minmax(0,1fr)` | trailing
  `auto`. 64px high. An empty leading area is 0 wide.
- The middle column holds the title and, when given, `pane` (a search bar) in the rest of it.
- The bar has NO padding. Its side margins are its parent's tracks: `layout-appbar-rulers`
  (margin | bar | margin, `--layout-margin`: 16px, 24px from 600px), set by `Layout.AppBar`.
- Title: `text-title-large`, one line with an ellipsis, at least 6rem.
- Trailing: 40dp buttons 48dp apart.

## API

Every part is a prop (owner 2026-12-15; e-store's `Navigation.AppBar` props). No slots.

| Prop           | Type                | Default  | What                                              |
| -------------- | ------------------- | -------- | ------------------------------------------------- |
| `title`        | `string`            | required | The app's title                                   |
| `titleHref`    | `string`            |          | Makes the title a link (`/`)                      |
| `headingLevel` | `1 \| 2`            | `1`      | `h1` or `h2`                                      |
| `leading`      | JSX                 |          | The leading area: the menu button, a back arrow   |
| `pane`         | JSX                 |          | In the middle, after the title: a search bar      |
| `actions`      | `AppBarAction[]`    |          | Trailing buttons and menus, as data, first        |
| `trailing`     | JSX                 |          | The trailing area after the actions: account menu |
| ...rest        | `PropsOf<"header">` |          |                                                   |

`AppBarAction` is one of: an icon button (`icon`), a menu (`items`: rows of `id`, `label`, `href?`,
`onClick$?`, `haspopup?`; icon `more_vert` unless given) or a text button (`look: "text" | "filled"`;
`form` submits that form). All: `id`, `label`, `icon?`, `href?` + `target?`, `onClick$?`, `disabled?`,
`haspopup?`, `hiddenBelow?`; a toggle: `selected?`, `iconSelected?`, `labelSelected?`. `Layout.PaneHeader` takes the same data and the same spacing (`--layout-header-gap`).

## ARIA

A `<header>` with the title as a heading (a link inside it with `titleHref`). Its buttons name
themselves.

## Styles

`topAppBarVariants` (tv) slots: `root`, `leading`, `title`, `titleLink`, `middle`, `pane`, `trailing`.

## Usage

```tsx
<TopAppBar
  title="My app"
  titleHref="/"
  leading={<IconButton icon="menu" label="Menu" />}
  pane={
    <Search.Root layout="docked">
      <Search.Bar size="compact" />
      <Search.View>...</Search.View>
    </Search.Root>
  }
  actions={[{ id: "help", icon: "help", label: "Help", href: "/help/" }]}
  trailing={<AccountMenu user={user} />}
/>
```
