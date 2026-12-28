import { $, component$, sync$, useComputed$ } from "@qwik.dev/core";
import type { JSXOutput, QRL, Signal } from "@qwik.dev/core";
import { tv } from "tailwind-variants/lite";
import { Icon } from "../icon";
import type { IconName, IconSize } from "../icon";
import { useBoundSignal } from "../../utils/use-bound-signal";
import { UnstyledButton } from "../button/unstyled-button";
import type {
  LinkButtonProps,
  NormalButtonProps,
  UnstyledButtonProps,
} from "../button/unstyled-button";

/**
 * Material Design 3 (Expressive) icon button, e-store's `IconButton`.
 * Specs: https://m3.material.io/components/icon-buttons/specs (read 2026-11-23), and material-web's
 * `tokens/versions/latest/sass/_md-comp-icon-button-*.scss` (read 2026-11-23).
 *
 * Four M3 looks (standard, filled, tonal, outlined) plus e-store's `inverse` (for an inverse
 * surface: snackbar, tooltip); five sizes; three widths; two shapes; the toggle. State layer
 * 8% hover, 10% focus, 10% pressed; disabled container on-surface 10%, icon 38% (M3 tokens).
 *
 * Size / default width / narrow / wide / icon (material-web leading + icon + trailing space):
 *   xs 32 / 32 / 28 / 40 / 20     sm 40 / 40 / 32 / 52 / 24     md 56 / 56 / 48 / 72 / 24
 *   lg 96 / 96 / 64 / 128 / 32    xl 136 / 136 / 104 / 184 / 40
 * Corners: square 12 / 12 / 16 / 28 / 28, pressed 8 / 8 / 12 / 16 / 16; a selected toggle takes
 * the other resting shape. Outline 1 / 1 / 1 / 2 / 3dp. Every size is 48dp to the pointer.
 */
export const iconButtonVariants = tv({
  base: [
    // Layout
    "relative",
    "inline-flex",
    "shrink-0",
    "items-center",
    "justify-center",
    // At least 48dp to the pointer (M3).
    "touch-target",
    "cursor-pointer",
    "select-none",
    // Motion: the corner morph uses M3's fast spatial spring (cubic-bezier approximation).
    "transition-[background-color,border-radius,color]",
    "duration-short-4",
    "ease-spring-fast-spatial",
    "motion-reduce:transition-none",
    // State layer: M3 8% hover, 10% focus, 10% pressed.
    "before:absolute",
    "before:inset-0",
    "before:rounded-[inherit]",
    "before:opacity-0",
    "before:transition-opacity",
    "before:pointer-events-none",
    "before:content-['']",
    "hover:before:opacity-8",
    "focus-visible:before:opacity-10",
    "active:before:opacity-10",
    // The M3 focus ring (`tokens/components/focus-ring.css`), e-store's.
    "focus-ring",
    // Disabled, and `softDisabled` (aria-disabled, still focusable) drawn the same (e-store's).
    "disabled:pointer-events-none",
    "aria-disabled:pointer-events-none",
    "forced-colors:disabled:text-[GrayText]",
    "forced-colors:aria-disabled:text-[GrayText]",
  ],
  variants: {
    /**
     * Whether the button has `aria-pressed` (a toggle, or a host's own): its pressed colors and
     * shapes are emitted only then (they match nothing without the attribute).
     */
    pressable: {
      true: "",
      false: "",
    },
    look: {
      standard: [
        "bg-transparent",
        "text-on-surface-variant",
        "before:bg-on-surface-variant",
        "disabled:text-on-surface/38",
        "aria-disabled:text-on-surface/38",
      ],
      filled: [
        "bg-primary",
        "text-on-primary",
        "before:bg-on-primary",
        "disabled:bg-on-surface/10",
        "aria-disabled:bg-on-surface/10",
        "disabled:text-on-surface/38",
        "aria-disabled:text-on-surface/38",
      ],
      tonal: [
        "bg-secondary-container",
        "text-on-secondary-container",
        "before:bg-on-secondary-container",
        "disabled:bg-on-surface/10",
        "aria-disabled:bg-on-surface/10",
        "disabled:text-on-surface/38",
        "aria-disabled:text-on-surface/38",
      ],
      /*
       * An inset ring (width per size in compoundVariants), in M3 Expressive's outline-variant,
       * which it keeps when disabled (material-web `disabled-outline-color`). e-store draws a
       * 1px `outline` border at every size.
       */
      outlined: [
        "bg-transparent",
        "inset-ring-outline-variant",
        "text-on-surface-variant",
        "before:bg-on-surface-variant",
        "disabled:text-on-surface/38",
        "aria-disabled:text-on-surface/38",
      ],
      /*
       * e-store's: for an icon button ON `inverse-surface` (a snackbar, a tooltip). Not an M3 icon
       * button style; it uses M3's inverse roles (selected: inverse-primary).
       */
      inverse: [
        "bg-transparent",
        "text-inverse-on-surface",
        "before:bg-inverse-on-surface",
        "disabled:text-inverse-on-surface/38",
        "aria-disabled:text-inverse-on-surface/38",
      ],
    },
    /** M3 Expressive heights; the width is in compoundVariants (per `width`). */
    size: {
      xs: "h-8",
      sm: "h-10",
      md: "h-14",
      lg: "h-24",
      xl: "h-34",
    },
    /** M3 Expressive widths: `default` square, `narrow` portrait, `wide` landscape. */
    width: {
      default: "",
      narrow: "",
      wide: "",
    },
    shape: {
      rounded: "",
      squared: "",
    },
  },
  compoundVariants: [
    // ── A toggle's colors (`aria-pressed`), only on a button that can carry it (`pressable`,
    // 2026-12-28: they were about 300 characters on every button's class) ──
    {
      look: "standard",
      pressable: true,
      class: [
        // Toggle selected: primary.
        "aria-pressed:text-primary",
        "aria-pressed:before:bg-primary",
        "aria-pressed:disabled:text-on-surface/38",
        "aria-pressed:aria-disabled:text-on-surface/38",
      ],
    },
    {
      look: "filled",
      pressable: true,
      class: [
        // Toggle unselected: surface-container / on-surface-variant; selected as default.
        "aria-[pressed=false]:bg-surface-container",
        "aria-[pressed=false]:text-on-surface-variant",
        "aria-[pressed=false]:before:bg-on-surface-variant",
        "aria-[pressed=false]:disabled:bg-on-surface/10",
        "aria-[pressed=false]:aria-disabled:bg-on-surface/10",
        "aria-[pressed=false]:disabled:text-on-surface/38",
        "aria-[pressed=false]:aria-disabled:text-on-surface/38",
      ],
    },
    {
      look: "tonal",
      pressable: true,
      class: [
        // Toggle selected: secondary / on-secondary.
        "aria-pressed:bg-secondary",
        "aria-pressed:text-on-secondary",
        "aria-pressed:before:bg-on-secondary",
        "aria-pressed:disabled:bg-on-surface/10",
        "aria-pressed:aria-disabled:bg-on-surface/10",
        "aria-pressed:disabled:text-on-surface/38",
        "aria-pressed:aria-disabled:text-on-surface/38",
      ],
    },
    {
      look: "outlined",
      pressable: true,
      class: [
        // Toggle selected: inverse-surface / inverse-on-surface, no outline.
        "aria-pressed:bg-inverse-surface",
        "aria-pressed:text-inverse-on-surface",
        "aria-pressed:before:bg-inverse-on-surface",
        "aria-pressed:inset-ring-transparent",
        "aria-pressed:disabled:bg-on-surface/10",
        "aria-pressed:aria-disabled:bg-on-surface/10",
        "aria-pressed:disabled:text-on-surface/38",
        "aria-pressed:aria-disabled:text-on-surface/38",
      ],
    },
    {
      look: "inverse",
      pressable: true,
      class: [
        "aria-pressed:text-inverse-primary",
        "aria-pressed:before:bg-inverse-primary",
        "aria-pressed:disabled:text-inverse-on-surface/38",
        "aria-pressed:aria-disabled:text-inverse-on-surface/38",
      ],
    },

    // ── Widths ──
    { size: "xs", width: "default", class: "w-8" },
    { size: "sm", width: "default", class: "w-10" },
    { size: "md", width: "default", class: "w-14" },
    { size: "lg", width: "default", class: "w-24" },
    { size: "xl", width: "default", class: "w-34" },
    { size: "xs", width: "narrow", class: "w-7" },
    { size: "sm", width: "narrow", class: "w-8" },
    { size: "md", width: "narrow", class: "w-12" },
    { size: "lg", width: "narrow", class: "w-16" },
    { size: "xl", width: "narrow", class: "w-26" },
    { size: "xs", width: "wide", class: "w-10" },
    { size: "sm", width: "wide", class: "w-13" },
    { size: "md", width: "wide", class: "w-18" },
    { size: "lg", width: "wide", class: "w-32" },
    { size: "xl", width: "wide", class: "w-46" },

    // ── Outline width ──
    { look: "outlined", size: ["xs", "sm", "md"], class: "inset-ring" },
    { look: "outlined", size: "lg", class: "inset-ring-2" },
    { look: "outlined", size: "xl", class: "inset-ring-3" },

    // ── Resting shape; a selected toggle takes the other one ──
    { shape: "rounded", class: "rounded-full" },
    {
      shape: "rounded",
      size: ["xs", "sm"],
      pressable: true,
      class: "aria-pressed:rounded-md",
    },
    {
      shape: "rounded",
      size: "md",
      pressable: true,
      class: "aria-pressed:rounded-lg",
    },
    {
      shape: "rounded",
      size: ["lg", "xl"],
      pressable: true,
      class: "aria-pressed:rounded-xl",
    },
    { shape: "squared", size: ["xs", "sm"], class: "rounded-md" },
    { shape: "squared", size: "md", class: "rounded-lg" },
    { shape: "squared", size: ["lg", "xl"], class: "rounded-xl" },
    { shape: "squared", pressable: true, class: "aria-pressed:rounded-full" },

    // ── Pressed shape, the same for both shapes ──
    {
      size: ["xs", "sm"],
      class: "active:rounded-sm",
    },
    {
      size: ["xs", "sm"],
      pressable: true,
      class: "aria-pressed:active:rounded-sm",
    },
    {
      size: "md",
      class: "active:rounded-md",
    },
    {
      size: "md",
      pressable: true,
      class: "aria-pressed:active:rounded-md",
    },
    {
      size: ["lg", "xl"],
      class: "active:rounded-lg",
    },
    {
      size: ["lg", "xl"],
      pressable: true,
      class: "aria-pressed:active:rounded-lg",
    },
  ],
  defaultVariants: {
    look: "standard",
    size: "sm",
    width: "default",
    shape: "rounded",
  },
});

export type IconButtonLook = keyof typeof iconButtonVariants.variants.look;
export const iconButtonLooks = Object.keys(
  iconButtonVariants.variants.look,
) as IconButtonLook[];
export type IconButtonSize = keyof typeof iconButtonVariants.variants.size;
export const iconButtonSizes = Object.keys(
  iconButtonVariants.variants.size,
) as IconButtonSize[];
export type IconButtonWidth = keyof typeof iconButtonVariants.variants.width;
export const iconButtonWidths = Object.keys(
  iconButtonVariants.variants.width,
) as IconButtonWidth[];
export type IconButtonShape = keyof typeof iconButtonVariants.variants.shape;
export const iconButtonShapes = Object.keys(
  iconButtonVariants.variants.shape,
) as IconButtonShape[];

/** The icon's size per button size (M3 tokens): 20 / 24 / 24 / 32 / 40. */
const iconSizeFor: Record<IconButtonSize, IconSize> = {
  xs: "sm",
  sm: "md",
  md: "md",
  lg: "buttonLg",
  xl: "lg",
};

/** The box an icon of your own (`icon` as JSX) is drawn in: the same size as the `Icon` it replaces. */
const ownIconBoxFor: Record<IconButtonSize, string> = {
  xs: "size-5",
  sm: "size-6",
  md: "size-6",
  lg: "size-8",
  xl: "size-10",
};

type IconButtonOwnProps = {
  /** Named, and passed on by name: a handler is never left to the `...rest` spread. */
  onClick$?: QRL<(event: PointerEvent, element: HTMLElement) => void>;
  /**
   * The icon: an `IconName`, or (e-store's type, `JSXOutput`) an icon of your own such as a brand
   * mark (`<GithubIcon aria-hidden="true" />`), drawn in the same box and in the button's color.
   * Mark your own icon decorative: `label` names the button. NEW here 2026-11-24 (social icon row);
   * e-store's `icon` is `JSXOutput` only.
   */
  icon: IconName | JSXOutput;
  /** What the button does: its name for screen readers and its plain tooltip. */
  label: string;
  /** M3 color style. Defaults to "standard". */
  look?: IconButtonLook;
  /** M3 Expressive size. Defaults to "sm" (40dp). */
  size?: IconButtonSize;
  /** M3 Expressive width. Defaults to "default" (square). */
  width?: IconButtonWidth;
  /** M3 Expressive shape. Defaults to "rounded". */
  shape?: IconButtonShape;
  /** A toggle: a click flips `selected`, shown by `aria-pressed`, color and shape. */
  toggle?: boolean;
  /** The toggle's state. Follows the prop when it changes. */
  selected?: boolean;
  /** Two-way binding for the toggle's state. */
  "bind:selected"?: Signal<boolean>;
  /** Called with the new state after a click flips it. */
  onSelectedChange$?: QRL<(selected: boolean) => void>;
  /** The icon while selected (M3: a selected toggle shows the filled icon), e.g. `star_filled`. */
  iconSelected?: IconName;
  /** The name while selected (e-store's `aria-label-selected`), e.g. "Remove from favourites". */
  labelSelected?: string;
  /** Mirror the icon in right-to-left text (arrows and other directional icons). */
  flipIconInRtl?: boolean;
  /** Disabled but still focusable: `aria-disabled`, drawn as disabled, clicks do nothing. */
  softDisabled?: boolean;
  /**
   * Show `label` under the button (label-small), as the quick actions on a Google Contacts person
   * page (Email, Chat, Video: 40dp tonal buttons, 11px / 500 caption, 62px cells, measured in
   * Chrome 2026-11-24). NEW here (not M3, not e-store; owner asked for Google's page). The caption
   * is hidden from screen readers (the button already carries `label`) and the tooltip is dropped
   * (it would repeat the visible caption).
   */
  showLabel?: boolean;
};

/**
 * `type="link"` + `href` renders the router's `<Link>` (`reload`: a plain `<a>`; `target="_blank"`:
 * a new tab); otherwise a `<button>`. As e-store's `IconButton` (on `UnstyledButton`).
 */
export type IconButtonProps = IconButtonOwnProps &
  (
    | Omit<LinkButtonProps, "onClick$" | "children">
    | Omit<NormalButtonProps, "onClick$" | "children">
  );

/** A soft-disabled button's click: nothing (replaces the handlers; see Button's note). */
const ignoreClick = sync$(() => {});

/** A Material 3 icon button, or a link drawn as one. */
export const IconButton = component$<IconButtonProps>((props) => {
  const {
    icon,
    label,
    look,
    size = "sm",
    width,
    shape,
    toggle,
    selected: selectedProp,
    "bind:selected": bindSelected,
    onSelectedChange$,
    iconSelected,
    labelSelected,
    flipIconInRtl,
    softDisabled,
    showLabel,
    class: className,
    onClick$,
    ...rest
  } = props;
  // The live props proxy, typed to the one field read (see `useBoundSignal`).
  const reactiveProps: Pick<IconButtonOwnProps, "selected"> = props;
  const selected = useBoundSignal(
    bindSelected,
    selectedProp ?? false,
    useComputed$(() => reactiveProps.selected),
  );
  const isToggle = !!toggle && rest.type !== "link";
  const disabled = "disabled" in rest && !!rest.disabled;
  const flip$ = $(() => {
    if (disabled) return;
    selected.value = !selected.value;
    onSelectedChange$?.(selected.value);
  });
  const click = softDisabled
    ? ignoreClick
    : isToggle
      ? [flip$, onClick$]
      : onClick$;
  const button = (
    <UnstyledButton
      {...(rest as UnstyledButtonProps)}
      aria-label={
        isToggle && labelSelected && selected.value ? labelSelected : label
      }
      // Its plain tooltip: `TooltipProvider` (in `Layout.Root`) shows the `aria-label` on hover
      // and keyboard focus. Replaces the native `title`, which cannot be styled and shows on
      // neither keyboard focus nor touch (MDN, `title` accessibility concerns).
      data-tooltip={showLabel ? undefined : ""}
      // A host's own `aria-pressed` (in `rest`) is kept when this is not a toggle (e-store's).
      aria-pressed={isToggle ? selected.value : rest["aria-pressed"]}
      aria-disabled={softDisabled || undefined}
      class={[
        iconButtonVariants({
          look,
          size,
          width,
          shape,
          pressable: isToggle || rest["aria-pressed"] !== undefined,
        }),
        className,
      ]}
      onClick$={click as typeof onClick$}
    >
      {isToggle && iconSelected && selected.value ? (
        <Icon
          name={iconSelected}
          size={iconSizeFor[size]}
          data-flip={flipIconInRtl ? "" : undefined}
          class="rtl:data-flip:-scale-x-100"
        />
      ) : typeof icon === "string" ? (
        <Icon
          name={icon as IconName}
          size={iconSizeFor[size]}
          data-flip={flipIconInRtl ? "" : undefined}
          class="rtl:data-flip:-scale-x-100"
        />
      ) : (
        // Your own icon (as Button's `leadingIcon`): the Icon's box and color.
        <span
          data-flip={flipIconInRtl ? "" : undefined}
          class={[
            ownIconBoxFor[size],
            "inline-flex shrink-0 *:size-full *:fill-current",
            "rtl:data-flip:-scale-x-100",
          ]}
        >
          {icon}
        </span>
      )}
    </UnstyledButton>
  );
  return showLabel ? (
    <span class={captionVariants()}>
      {button}
      <span aria-hidden="true" class="text-label-small text-on-surface">
        {isToggle && labelSelected && selected.value ? labelSelected : label}
      </span>
    </span>
  ) : (
    button
  );
});

/** `showLabel`'s cell: the button over its caption, 62px wide (Google's quick actions). */
const captionVariants = tv({
  base: [
    "inline-flex",
    "min-w-15.5",
    "flex-col",
    "items-center",
    "text-center",
  ],
});
