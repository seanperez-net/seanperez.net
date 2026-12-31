/**
 * THE APP CATALOGUE (2026-12-08, `.claude/notes/app-system-plan-2026-12-08.md` step 1). Owner:
 * the site's apps are to be plugin apps; Contact me is the one that connects to the server, and
 * removing it removes the app and its connection.
 *
 * One `AppDefinition` per app, in code (e-store's `APP-REGISTRY-PLAN.md` §2-3, proofed by the
 * RULE 3 panel 2026-12-08): "an app is a descriptor, not a wiring". The shell (`routes/layout.tsx`)
 * builds the rail and the companion rail from `installedAppIds(...)` and never names an app's
 * parts itself. Which apps a visitor has is `apps.local` (`my-apps.ts`): the catalogue minus the
 * ones they removed; an unknown id there is ignored.
 *
 * `connections` and `localDocs` are DECLARATIONS for now (step 1 changes no behaviour): the page
 * gate and the server sign-out on removal (plan D3 / D6) read them in a later step. Only
 * `contact` writes.
 */
import type { IconName, LayoutCompanion, LayoutRailItem } from "@seanperez/ui";
import { CONTACT_PANEL } from "../components/contact-panel";
import { MAPS_COMPANIONS } from "../components/map-panel";
import {
  isMessagesThreadPath,
  MESSAGES_DETAILS_COMPANION,
} from "../components/messages-details";
import { DEMO } from "../demo/demo";
import type { RemovableApp } from "./my-apps";

/**
 * The server surfaces an app may use (plan D2). `contact` = the contact account: send, verify,
 * resend (the parts an app gate may switch off) and `/api/me`; sign out, delete account and the
 * emailed `/verify` link are account calls that stay reachable after a removal (plan D3, privacy).
 */
export type ConnectionId = "contact" | "search" | "nodes" | "here";

/** A group of an app's companions and the pages it shows on. */
export interface AppCompanions {
  items: readonly LayoutCompanion[];
  /** Shown on a page when this says so; omitted = every page. */
  on?: (pathname: string) => boolean;
}

export interface AppDefinition {
  /** Stable, never renamed: `apps.local` and the companion ids refer to it. */
  id: string;
  name: string;
  icon: IconName;
  /** The visitor may remove it (`apps.local`); its id is then a `RemovableApp`. */
  removable?: boolean;
  /** Part of the showcase layer: gone when `DEMO` is off (`demo/demo.ts`). */
  demoOnly?: boolean;
  /** Its destination on the rail, in catalogue order. */
  rail?: LayoutRailItem;
  /** Its companion-rail panels, after the route's own (catalogue order). */
  companions?: readonly AppCompanions[];
  /** The browser documents it keeps (`sync-docs.ts` names). */
  localDocs?: readonly string[];
  /** The server surfaces it calls (plan D2). */
  connections?: readonly ConnectionId[];
  /** Other apps it needs for part of its work (Messages needs Contact me to reach Sean). */
  needs?: readonly string[];
}

/** Every app, in rail order (rail apps first, then companion-only apps). */
export const APP_CATALOGUE: readonly AppDefinition[] = [
  {
    id: "home",
    name: "Home",
    icon: "home",
    // Home is the feed (owner, 2026-11-24).
    rail: { href: "/", label: "Home", icon: "home" },
  },
  {
    id: "contacts",
    name: "Contacts",
    icon: "contacts",
    // `contacts`: e-store's Contacts app icon, Material's contacts symbol.
    rail: { href: "/contacts/", label: "Contacts", icon: "contacts" },
    localDocs: ["contacts.local"],
  },
  {
    id: "messages",
    name: "Messages",
    icon: "chat",
    // `chat`: Material's messaging symbol.
    rail: { href: "/messages/", label: "Messages", icon: "chat" },
    // A conversation's details (Google Chat's members panel): on `/messages/<id>/` only.
    companions: [
      { items: [MESSAGES_DETAILS_COMPANION], on: isMessagesThreadPath },
    ],
    localDocs: ["messages.local", "conversations.local"],
    // Sean's thread reaches him through Contact me's connection (plan D3).
    needs: ["contact"],
  },
  {
    id: "maps",
    name: "Maps",
    icon: "explore",
    // `prefetchBundles: "intent"` (perf audit 2026-11-24): the router's default `"visible"`
    // fetched the Maps route, MapLibre included (about 250 KB brotli), on every page because
    // the rail is always on screen. Now only on hover or focus of the item.
    rail: {
      href: "/maps/",
      label: "Maps",
      icon: "explore",
      prefetchBundles: "intent",
    },
    companions: [
      { items: MAPS_COMPANIONS, on: (path) => path.startsWith("/maps") },
    ],
    connections: ["nodes", "here"],
  },
  {
    id: "contact",
    name: "Contact me",
    icon: "waving_hand",
    removable: true,
    demoOnly: true,
    // Its own companion on every route, last (owner, 2026-11-24).
    companions: [{ items: [CONTACT_PANEL] }],
    connections: ["contact"],
  },
];

/**
 * The ids of the apps this visitor has: the catalogue minus what they removed (only removable
 * apps can be removed), minus the showcase-only apps when `DEMO` is off, and minus the apps the
 * owner turned off. IDS, not the
 * definitions: a definition holds functions (`on`), and a component keeps this in a signal,
 * whose value Qwik may serialize into the page.
 */
export function installedAppIds(
  removed: readonly RemovableApp[],
  demo: boolean = DEMO,
  // The apps the OWNER turned off in the admin (`off-apps.ts`, 2026-12-31).
  off: readonly string[] = [],
): string[] {
  return APP_CATALOGUE.filter(
    (app) =>
      (demo || !app.demoOnly) &&
      !off.includes(app.id) &&
      !(app.removable && (removed as readonly string[]).includes(app.id)),
  ).map((app) => app.id);
}

/** The definitions of these ids, in catalogue order (unknown ids ignored). */
const appsOf = (ids: readonly string[]) =>
  APP_CATALOGUE.filter((app) => ids.includes(app.id));

/** The rail destinations of these apps, in catalogue order. */
export const railItemsOf = (ids: readonly string[]): LayoutRailItem[] =>
  appsOf(ids).flatMap((app) => (app.rail ? [app.rail] : []));

/** The companions these apps show on this page, in catalogue order. */
export const companionsOf = (
  ids: readonly string[],
  pathname: string,
): LayoutCompanion[] =>
  appsOf(ids).flatMap((app) =>
    (app.companions ?? []).flatMap((group) =>
      !group.on || group.on(pathname) ? [...group.items] : [],
    ),
  );
