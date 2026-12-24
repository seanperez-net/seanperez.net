import {
  component$,
  Slot,
  useComputed$,
  useSignal,
  useTask$,
} from "@qwik.dev/core";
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
import { ChatHeaderActions, ChatPanel } from "../components/chat/chat-panel";
import { CameraPanel, MapPanel } from "../components/companion-panels";
import { DevicesPanel } from "../components/devices-panel";
import { LiveAlerts } from "../components/live-alerts";
import { accessUser } from "../rover/access-user.server";
import { loadCameras } from "../rover/cameras.server";
import { useChatProvider } from "../rover/chat-context";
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

/** The rover's own camera (the first one riding on it, `devices.yaml`): Drive and the Camera panel. */
export const useRoverCamera = routeLoader$(async (ev) => {
  await requireAdmin(ev);
  ev.cacheControl({ noStore: true });
  const cams = await loadCameras(ev);
  return cams?.find((c) => c.vehicle === "rover") ?? null;
});

const RAIL_ITEMS: LayoutRailItem[] = [
  { href: "/map/", label: "Map", icon: "explore" },
  { href: "/cameras/", label: "Cameras", icon: "videocam" },
  { href: "/drive/", label: "Drive", icon: "directions_car" },
  { href: "/logs/", label: "Logs", icon: "article" },
  { href: "/system/", label: "System", icon: "computer" },
];

const ROVER_PANEL = {
  id: "devices",
  label: "Devices",
  icon: "devices",
} satisfies LayoutCompanion;
const CHAT_PANEL = {
  id: "chat",
  label: "Chat",
  icon: "chat",
} satisfies LayoutCompanion;
const MAP_PANEL = {
  id: "map",
  label: "Map",
  icon: "explore",
} satisfies LayoutCompanion;
const CAMERA_PANEL = {
  id: "camera",
  label: "Camera",
  icon: "videocam",
} satisfies LayoutCompanion;

export default component$(() => {
  useRoverProvider();
  // The Chat companion's conversations, kept across pages.
  useChatProvider();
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
  const roverCam = useRoverCamera();
  // Each route gets the panels it does not already show (as apps/web's companions by route).
  const companions = useComputed$<LayoutCompanion[]>(() => {
    const path = loc.url.pathname;
    return [
      ROVER_PANEL,
      CHAT_PANEL,
      ...(path.startsWith("/map/") ? [] : [MAP_PANEL]),
      ...(roverCam.value &&
      !path.startsWith("/cameras/") &&
      !path.startsWith("/drive/")
        ? [CAMERA_PANEL]
        : []),
    ];
  });
  // A route that drops the open panel falls back to Rover (apps/web's layout does the same).
  useTask$(({ track }) => {
    const ids = track(() => companions.value.map((c) => c.id));
    if (!ids.includes(activeCompanion.value))
      activeCompanion.value = ROVER_PANEL.id;
  });
  return (
    <Snackbar.Root>
      <LiveAlerts />
      <Layout.Root
        title="Jetson"
        titleHref="/map/"
        activeHref={activeHref.value}
        railItems={RAIL_ITEMS}
        companions={companions.value}
        themeToggle="rail"
        bind:supportExpanded={supportExpanded}
        bind:activeCompanion={activeCompanion}
      >
        <Layout.Rail />
        <Layout.Drawer />
        <Layout.AppBar
          // The app bar takes its parts as props (2026-12-15, @seanperez/ui).
          trailing={
            <>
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
            </>
          }
        />
        <Slot />
        <Layout.SupportingPane>
          {activeCompanion.value === CHAT_PANEL.id && (
            <ChatHeaderActions q:slot="header-actions" />
          )}
          {/* The pane's ONE body element (layout.md). */}
          <div>
            {activeCompanion.value === ROVER_PANEL.id && <DevicesPanel />}
            {activeCompanion.value === CHAT_PANEL.id && <ChatPanel />}
            {activeCompanion.value === MAP_PANEL.id && <MapPanel />}
            {activeCompanion.value === CAMERA_PANEL.id && roverCam.value && (
              <CameraPanel
                name={roverCam.value.name}
                label={roverCam.value.label}
              />
            )}
          </div>
        </Layout.SupportingPane>
        <Layout.CompanionRail />
      </Layout.Root>
    </Snackbar.Root>
  );
});
