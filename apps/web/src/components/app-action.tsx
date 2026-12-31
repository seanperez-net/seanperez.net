import { $, component$, useContext } from "@qwik.dev/core";
import { Layout, useSnackbar } from "@seanperez/ui";
import type { IconName, LayoutDrawerItem } from "@seanperez/ui";
import { DEMO } from "../demo/demo";
import { NewChatOpenContext } from "../messages/use-local-conversations";
import { NewChatHost } from "./new-chat-host";

/**
 * Each app's KEY ACTION (owner, 2026-11-24: "we have a create button in the estore"), as e-store
 * Calendar's create button (`FABMenu extended="nav"`): EXTENDED in the drawer's header row
 * (`LayoutDrawerItem.create`: the docked drawer, the floating card, the phone's modal drawer), and
 * COLLAPSED to a 56dp icon FAB in the list pane header's first column (where a back arrow sits)
 * while the drawer is not docked; CSS decides (`layout.css`, owner 2026-12-12). Never on the rail.
 *
 * Contacts' Create contact is REAL and local (2026-11-24): a link to `/contacts/new/`. Messages'
 * New chat is real and local since 2026-12-30: it opens the New chat dialog (`dialog: true`,
 * `new-chat-host.tsx`), from any page, since the Messages card floats from every route.
 */
export interface AppAction {
  label: string;
  icon: IconName;
  /** Where it goes: a real action (Contacts' Create contact, 2026-11-24). */
  href?: string;
  /** Opens the New chat dialog instead (Messages, 2026-12-30). */
  dialog?: boolean;
  /** What the demo snackbar says, for an action that does nothing yet. */
  notice?: string;
  /** DEMO: only the showcase layer has it (it only shows the demo snackbar). */
  demo?: boolean;
}

/** The app whose action a path shows, by the rail destination it sits under. */
const APP_ACTIONS: { href: string; action: AppAction }[] = [
  {
    href: "/messages/",
    action: {
      label: "New chat",
      icon: "chat_add_on",
      dialog: true,
    },
  },
  {
    href: "/contacts/",
    action: {
      label: "Create contact",
      icon: "person_add",
      // Real and local since 2026-11-24 (`routes/contacts/new/`): the editor, saved in this
      // browser. Until then the demo snackbar.
      href: "/contacts/new/",
    },
  },
];

// DEMO: an action that only shows a demo snackbar (`demo: true`; none since New chat became real,
// 2026-12-30) exists only with the layer on; off, there is no FAB for it (a button that starts
// nothing is worse than none, second agent 2026-11-24). A real action shows either way.
export const appActionFor = (pathname: string): AppAction | null => {
  const action =
    APP_ACTIONS.find(({ href }) => pathname.startsWith(href))?.action ?? null;
  return action && (!action.demo || DEMO) ? action : null;
};

/**
 * From 600px the app's action is the extended FAB at the top of its drawer section (owner
 * 2026-12-01, after a RULE 3 panel: Google's web apps put "Compose" / "Create contact" / "New
 * chat" at the top of their sidebar; a rail FAB on only some apps moved every destination and
 * overflowed landscape rails). The section's `create`, from the same `appActionFor`.
 */
export const drawerCreate = (sectionHref: string): LayoutDrawerItem["create"] => {
  const action = appActionFor(sectionHref);
  return action
    ? { label: action.label, icon: action.icon, href: action.href }
    : undefined;
};

/**
 * `Layout.Drawer`, with what a create action without a page does: New chat's dialog, or a demo
 * snackbar.
 * A component of its own so it is inside the site's `Snackbar.Root` (`routes/layout.tsx`).
 */
export const AppDrawer = component$(() => {
  const { showSnackbar$ } = useSnackbar();
  const newChatOpen = useContext(NewChatOpenContext);
  return (
    <>
      <Layout.Drawer
        onCreate$={$((sectionHref: string) => {
          const action = appActionFor(sectionHref);
          if (action?.dialog) newChatOpen.value = true;
          else if (action?.notice) showSnackbar$({ message: action.notice });
        })}
      />
      {/* New chat's dialog: one per page, beside the drawer whose button opens it. */}
      <NewChatHost />
    </>
  );
});
