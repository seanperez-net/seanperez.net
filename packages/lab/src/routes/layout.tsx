import { Slot, component$ } from "@qwik.dev/core";
import { useLocation } from "@qwik.dev/router";
import { Layout } from "@seanperez/ui";
import { LAB_DEMOS } from "../demos/demos";

/** The rail: the index, then every demo (one list, `LAB_DEMOS`). */
const RAIL_ITEMS = [
  { href: "/", label: "Demos", icon: "home" as const },
  ...LAB_DEMOS.map(({ href, label, icon }) => ({ href, label, icon })),
];

/**
 * The lab's ONE scaffold (rule L2), the library's own `Layout`: the rail of demos, the app bar,
 * and each route's demo in the primary pane (a `Layout.PaneHeader` and one body). No drawer
 * items, so no drawer (rule L9). Light / dark in the rail (rule L7).
 */
export default component$(() => {
  const location = useLocation();
  return (
    <Layout.Root
      title="@seanperez/lab"
      titleHref="/"
      activeHref={location.url.pathname}
      railItems={RAIL_ITEMS}
      themeToggle="rail"
    >
      <Layout.Rail />
      <Layout.Drawer />
      <Layout.AppBar />
      <Layout.Pane role="primary">
        <Slot />
      </Layout.Pane>
    </Layout.Root>
  );
});
