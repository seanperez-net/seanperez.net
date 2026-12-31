import { component$, useSignal, useTask$ } from "@qwik.dev/core";
import {
  Form,
  routeAction$,
  routeLoader$,
  valibot$,
  type DocumentHead,
} from "@qwik.dev/router";
import { Layout, Switch } from "@seanperez/ui";
import * as v from "valibot";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import {
  getAppSwitches,
  setAppEnabled,
} from "@seanperez/db/apps/app-settings.server";
import { switchableApp, type SwitchableApp } from "@seanperez/db/apps/apps";

/**
 * The site's apps, on or off (owner 2026-12-31: "the chat should have an on off switch toggle
 * via the admin"; plan and panel: `.claude/notes/admin-app-switch-plan-2026-12-31.md`). One row
 * per switched app in D1 `app_setting` (no row = on); the site reads it on every page
 * (`apps/web/src/apps/off-apps.ts`). Under the admin's root `onRequest` (Access, fails closed),
 * and `requireAdmin` again in the action, as the other pages do.
 */
const NAMES: Record<SwitchableApp, { name: string; what: string }> = {
  messages: {
    name: "Messages",
    what: "Off: no Messages on the rail, in search or on contact pages, and /messages/ is a 404. Visitors' own saved chats stay in their browsers.",
  },
};

export const useAppSwitches = routeLoader$(async ({ platform }) => {
  try {
    return { ok: true as const, apps: await getAppSwitches(platform.env.DB) };
  } catch (error) {
    // The table is missing: migration 0003 is not applied to this database yet.
    console.error("apps: admin read failed", error);
    return { ok: false as const };
  }
});

export const useSetApp = routeAction$(
  async (data, ev) => {
    await requireAdmin(ev);
    // A checkbox posts "on" when checked and nothing when not: absent = off.
    const enabled = data.enabled === "on";
    try {
      await setAppEnabled(ev.platform.env.DB, data.app, enabled);
    } catch (error) {
      console.error("apps: save failed", error);
      return ev.fail(500, {
        message: "Not saved: is migration 0003 applied to this database?",
      });
    }
    return {
      message: `${NAMES[data.app].name} is ${enabled ? "on" : "off"}. The site shows it within about 3 minutes.`,
    };
  },
  valibot$(
    v.object({
      app: switchableApp,
      enabled: v.optional(v.literal("on")),
    }),
  ),
);

/**
 * One app's switch, in its own form: switching it saves at once (an M3 switch applies right
 * away). It shows what is SAVED: after a failed save it flips back (panel 2026-12-31), after a
 * good one the loader's new value arrives.
 */
const AppSwitch = component$<{ id: SwitchableApp; enabled: boolean }>(
  (props) => {
    const save = useSetApp();
    const on = useSignal(props.enabled);
    useTask$(({ track }) => {
      track(() => props.enabled);
      track(() => save.value);
      on.value = props.enabled;
    });
    return (
      <Form action={save}>
        <input type="hidden" name="app" value={props.id} />
        <Switch
          name="enabled"
          label={NAMES[props.id].name}
          description={NAMES[props.id].what}
          bind:checked={on}
          onChange$={(_: Event, el: HTMLInputElement) =>
            el.form?.requestSubmit()
          }
        />
        {/* What the save did, under its own switch (the action's state is this component's). */}
        {save.value && (
          <p
            role="status"
            class={
              save.value.failed
                ? "pt-2 text-body-medium text-error"
                : "pt-2 text-body-medium text-on-surface"
            }
          >
            {save.value.message ?? "Not saved."}
          </p>
        )}
      </Form>
    );
  },
);

export default component$(() => {
  const loaded = useAppSwitches();
  return (
    <Layout.Pane role="primary">
      <Layout.PaneHeader title="Apps" />
      <Layout.PaneContent width="text" gap="lg">
        {!loaded.value.ok ? (
          <p role="alert" class="text-body-large text-error">
            The app settings table does not exist yet. Apply the migrations to
            this database.
          </p>
        ) : (
          <>
            <p class="text-body-medium text-on-surface-variant">
              Turn a site app off for every visitor. A change shows on the site
              within about 3 minutes (each server keeps the setting a minute, and
              pages are cached a minute at the edge and in the browser). A page
              a visitor saved for offline use may still open while they are
              offline.
            </p>
            {loaded.value.apps.map((app) => (
              <AppSwitch key={app.id} id={app.id} enabled={app.enabled} />
            ))}

          </>
        )}
      </Layout.PaneContent>
    </Layout.Pane>
  );
});

export const head: DocumentHead = {
  title: "Apps · Admin",
  meta: [{ name: "robots", content: "noindex", key: "robots" }],
};
