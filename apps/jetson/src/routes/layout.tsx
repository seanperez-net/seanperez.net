import { component$, Slot, useComputed$, useSignal } from "@qwik.dev/core";
import {
  routeLoader$,
  useLocation,
  type RequestHandler,
} from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import {
  AccountMenu,
  Layout,
  Snackbar,
  type LayoutCompanion,
  type LayoutRailItem,
} from "@seanperez/ui";
import { RoverPanel } from "../components/rover-panel";
import { accessUser } from "../rover/access-user.server";
import { useRoverProvider } from "../rover/rover-context";

/**
 * jetson.seanperez.net's ONE scaffold (2026-12-02), built like apps/web's Maps. Rail: Map (the
 * rover, full bleed) and Cameras (every camera live, each with its own page). The Rover panel
 * (status, safe commands, messages) is a companion in the supporting pane on every page, and
 * ONE `Snackbar.Root` holds command results.
 *
 * The gate, as apps/admin's root layout (its comment has the why): Cloudflare Access fronts the
 * whole host; `requireAdmin` checks its token and FAILS CLOSED; only `vite dev` skips it. This
 * root layout's `onRequest` runs before every page, loader and endpoint here (`rover/state/`,
 * `rover/command/`). Every response is private and never indexed.
 */
export const onRequest: RequestHandler = async (ev) => {
  await requireAdmin(ev);
  ev.headers.set("Cache-Control", "private, no-store");
  ev.headers.set("X-Robots-Tag", "noindex");
};

/** The signed-in owner, from the Access token `onRequest` just verified (`access-user.server.ts`). */
export const useAccessUser = routeLoader$(async (ev) => {
  await requireAdmin(ev);
  return accessUser(ev);
});

const RAIL_ITEMS: LayoutRailItem[] = [
  { href: "/map/", label: "Map", icon: "explore" },
  { href: "/cameras/", label: "Cameras", icon: "videocam" },
  { href: "/drive/", label: "Drive", icon: "directions_car" },
];

const ROVER_PANEL = {
  id: "rover",
  label: "Rover",
  icon: "smart_toy",
} satisfies LayoutCompanion;

export default component$(() => {
  useRoverProvider();
  const user = useAccessUser();
  const loc = useLocation();
  // The rail destination the page is in (a camera's page sits under Cameras), read in a
  // computed, not the component body (rule Q12). As apps/admin's layout.
  const activeHref = useComputed$(
    () =>
      RAIL_ITEMS.map((item) => item.href).find((href) =>
        loc.url.pathname.startsWith(href),
      ) ?? "/map/",
  );
  // Open by default from 840px (below that the supporting pane is a sheet: closed).
  const supportExpanded = useSignal(true);
  const activeCompanion = useSignal<string>(ROVER_PANEL.id);
  return (
    <Snackbar.Root>
      <Layout.Root
        title="Jetson"
        titleHref="/map/"
        activeHref={activeHref.value}
        railItems={RAIL_ITEMS}
        companions={[ROVER_PANEL]}
        themeToggle="rail"
        bind:supportExpanded={supportExpanded}
        bind:activeCompanion={activeCompanion}
      >
        <Layout.Rail />
        <Layout.Drawer />
        <Layout.AppBar>
          {/* Who Cloudflare Access signed in (its token's email; no account system here). Sign
            out is Access's own logout for this host, which ends the session. */}
          <AccountMenu
            user={
              user.value
                ? {
                    id: user.value.email,
                    name: user.value.email.split("@")[0],
                    email: user.value.email,
                  }
                : null
            }
            signOutHref="/cdn-cgi/access/logout"
            signOutLabel="Sign out"
          />
        </Layout.AppBar>
        <Slot />
        <Layout.SupportingPane>
          {/* The pane's ONE body element (layout.md). */}
          <div>
            {activeCompanion.value === ROVER_PANEL.id && <RoverPanel />}
          </div>
        </Layout.SupportingPane>
        <Layout.CompanionRail />
      </Layout.Root>
    </Snackbar.Root>
  );
});
