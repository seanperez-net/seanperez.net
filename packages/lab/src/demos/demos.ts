import type { LayoutRailItem } from "@seanperez/ui";

/**
 * Every demo, ONE list: the rail and the index page's `List` both read it (rule L24). Add a demo
 * as its own route under `src/routes/<slug>/` and one entry here.
 */
export type LabDemo = LayoutRailItem & {
  /** One line for the index page's row. */
  summary: string;
};

export const LAB_DEMOS: LabDemo[] = [
  {
    href: "/tap-zone/",
    label: "Tap zone",
    icon: "my_location",
    summary:
      "How close to the bottom edge a tap still reaches the page, with the browser's bar small or full",
  },
  {
    href: "/viewport/",
    label: "Viewport",
    icon: "smartphone",
    summary:
      "Viewport sizes, safe-area insets, svh / lvh / dvh and the media queries, live",
  },
];
