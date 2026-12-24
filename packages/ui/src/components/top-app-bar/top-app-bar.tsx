import { component$ } from "@qwik.dev/core";
import type { JSXOutput, PropsOf, QRL } from "@qwik.dev/core";
import { tv } from "tailwind-variants/lite";
import type { IconName } from "../icon";
import { Button } from "../button";
import { Icon } from "../icon";
import { IconButton } from "../icon-button";
import { Menu } from "../menu";
import { freshJsx } from "../../utils/jsx-prop";

/**
 * Material Design 3 small top app bar, and the three areas EVERY header has
 * (a pane's header, `Layout.PaneHeader`, has the same three and this `title`).
 * Specs: https://m3.material.io/components/top-app-bar/specs
 *
 * leading (the button) | title (the middle) | trailing (the menus): a grid of 3 columns, 64dp high.
 * `Layout.AppBar` places the bar in the scaffold.
 */
export const topAppBarVariants = tv({
  slots: {
    root: [
      "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center",
      "h-(--layout-pane-header)",
      "bg-surface-container", "text-on-surface"],
    // `after`: the same gap before the title. No button, no space.
    leading: [
      "flex items-center gap-(--layout-header-gap)",
      "not-empty:after:content-['']",
    ],
    // Keeps a readable 6rem: actions that do not fit go into the host's overflow menu (M3).
    title: ["min-w-24", "truncate", "text-title-large"],
    // 40dp buttons 48dp apart, so their 48dp touch targets meet without overlapping (M3).
    trailing: ["flex items-center gap-(--layout-header-gap)"],
    // The app bar's middle, split in two: its title, then `pane` (a search bar) in the rest.
    middle: ["flex", "min-w-0", "items-center", "gap-5"],
    pane: ["flex", "min-w-0", "flex-1", "items-center", "justify-center"],
    titleLink: [
      "rounded-xs",
      "outline-none",
      "focus-visible:outline-2",
      "focus-visible:outline-offset-2",
      "focus-visible:outline-secondary",
    ],
  },
});

/** One row of an action's menu (e-store's `AppBarActionItem`; its check / radio rows left out). */
export interface AppBarActionItem {
  id: string;
  label: string;
  href?: string;
  onClick$?: QRL<() => unknown>;
  /** What it opens (`aria-haspopup`). */
  haspopup?: "dialog";
}

/**
 * One header action, as DATA (e-store's `AppBarAction`, `navigation/nav-app-bar-actions.tsx`):
 * an icon button, a menu (`items`) or a text button (`look`) in the trailing area. Ported: `id`,
 * `label`, `icon`, `href`, `onClick$`, `disabled`, `items`, `hiddenBelow`. NEW, not in e-store:
 * `look`, `form`, `target`, `haspopup`, `selected` and its icon and label. Left out (not needed
 * yet): the overflow into "More", `labelFrom` / `visibleLabel`.
 */
export interface AppBarAction {
  id: string;
  /** Accessible name and tooltip; with `look`, the button's text. */
  label: string;
  /** The icon. With `look` it is optional and leads the text. */
  icon?: IconName;
  /** Draws a `Button` with the label instead of an icon button ("Save", "Edit"). */
  look?: "text" | "filled";
  href?: string;
  /** With `href`: `_blank` opens a new tab. */
  target?: "_blank";
  onClick$?: QRL<() => unknown>;
  /** With `look`: submits the form with this id. */
  form?: string;
  disabled?: boolean;
  /** The action opens a menu of these rows. */
  items?: AppBarActionItem[];
  /** What it opens (`aria-haspopup`). */
  haspopup?: "dialog" | "menu";
  /** A toggle (`aria-pressed`): its state. A click calls `onClick$`. */
  selected?: boolean;
  /** A toggle's icon and name while selected. */
  iconSelected?: IconName;
  labelSelected?: string;
  /** Hidden below this window class; `two-pane`: where a list-detail shows one pane (CSS only). */
  hiddenBelow?: "sm" | "md" | "lg" | "two-pane";
}

const HIDDEN_BELOW = {
  sm: "max-sm:hidden",
  md: "max-md:hidden",
  lg: "max-lg:hidden",
  "two-pane": "@max-[43rem]/list-detail:hidden",
} as const;

/** One action in a header's trailing area: a direct item of that area (no wrapper). */
export const AppBarActionButton = component$<{ action: AppBarAction }>(
  ({ action }) => {
    const hidden = action.hiddenBelow && HIDDEN_BELOW[action.hiddenBelow];
    if (action.items)
      return (
        <Menu.Root>
          <Menu.Trigger
            look="icon"
            aria-label={action.label}
            data-action-id={action.id}
            class={hidden}
          >
            <Icon name={action.icon ?? "more_vert"} />
          </Menu.Trigger>
          <Menu.Content align="end">
            {action.items.map((item) => (
              <Menu.Item
                key={item.id}
                type={item.href ? "link" : undefined}
                href={item.href}
                aria-haspopup={item.haspopup}
                onClick$={() => item.onClick$?.()}
              >
                {item.label}
              </Menu.Item>
            ))}
          </Menu.Content>
        </Menu.Root>
      );
    if (action.look)
      return action.href ? (
        <Button
          type="link"
          look={action.look}
          href={action.href}
          target={action.target}
          leadingIcon={action.icon}
          label={action.label}
          data-action-id={action.id}
          class={hidden}
        />
      ) : (
        <Button
          type={action.form ? "submit" : "button"}
          form={action.form}
          look={action.look}
          leadingIcon={action.icon}
          label={action.label}
          disabled={action.disabled}
          aria-haspopup={action.haspopup}
          data-action-id={action.id}
          class={hidden}
          onClick$={() => action.onClick$?.()}
        />
      );
    return action.href ? (
      <IconButton
        type="link"
        href={action.href}
        target={action.target}
        icon={action.icon}
        label={action.label}
        data-action-id={action.id}
        class={hidden}
      />
    ) : (
      <IconButton
        icon={action.icon}
        label={action.label}
        disabled={action.disabled}
        aria-haspopup={action.haspopup}
        toggle={action.selected !== undefined}
        selected={action.selected}
        iconSelected={action.iconSelected}
        labelSelected={action.labelSelected}
        data-action-id={action.id}
        class={hidden}
        onClick$={() => action.onClick$?.()}
      />
    );
  },
);

export type TopAppBarProps = Omit<PropsOf<"header">, "title"> & {
  /** The app's title. */
  title: string;
  /** The leading area (e-store's `leading`): the menu button, or a back arrow while searching. */
  leading?: JSXOutput;
  /** The middle area (e-store's `pane`): a search bar. */
  pane?: JSXOutput;
  /** The trailing area's actions, as data, first (e-store's `AppBarActions`). */
  actions?: AppBarAction[];
  /** The trailing area after the actions (e-store's `trailing`): the account menu. */
  trailing?: JSXOutput;
  /** Makes the title a link (the home page, `/`). */
  titleHref?: string;
  /** 1 (default): the title is the page's main heading. */
  headingLevel?: 1 | 2;
};

/**
 * The top app bar: everything through props, as e-store's `Navigation.AppBar` (`leading`,
 * `title`, `pane`, `trailing`; actions as data), each in its own area of the bar's grid.
 */
export const TopAppBar = component$<TopAppBarProps>(
  ({
    title,
    titleHref,
    headingLevel = 1,
    leading,
    pane,
    actions,
    trailing,
    class: className,
    ...rest
  }) => {
    const styles = topAppBarVariants();
    const Heading = headingLevel === 1 ? "h1" : "h2";
    return (
      <header {...rest} class={[styles.root(), className]}>
        <div class={styles.leading()}>{freshJsx(leading)}</div>
        <div class={styles.middle()}>
          <Heading class={styles.title()}>
            {titleHref ? (
              <a href={titleHref} class={styles.titleLink()}>
                {title}
              </a>
            ) : (
              title
            )}
          </Heading>
          {pane && <div class={styles.pane()}>{freshJsx(pane)}</div>}
        </div>
        <div class={styles.trailing()}>
          {actions?.map((action) => (
            <AppBarActionButton key={action.id} action={action} />
          ))}
          {freshJsx(trailing)}
        </div>
      </header>
    );
  },
);
