import {
  $,
  component$,
  createContextId,
  isServer,
  useContext,
  useContextProvider,
  useOnDocument,
  useSignal,
  useTask$,
  type Signal,
} from "@qwik.dev/core";
import { IconButton, Modal, Radio, Switch, ThemeChanger } from "@seanperez/ui";
import { CHAT_DENSITIES, type ChatDensity } from "@seanperez/chat";
import {
  DEFAULT_MESSAGES_SETTINGS,
  readMessagesSettings,
  writeMessagesSettings,
  type MessagesSettings,
} from "../messages/settings";

/**
 * Messages settings (2026-12-01, owner: "the same as what chat.google.com has"; choices made by
 * the owner: a DIALOG from a gear in Home's header, Density plus the site's own Color and Mode,
 * browser notifications and sound). Sections and the save-at-once model are e-store's
 * `ChatSettingsView` (`@estore/chat` `settings-view.tsx`): each change is saved on the spot
 * (localStorage here, `messages/settings.ts`) and updates the context, so the transcript follows
 * without a reload. The dialog shape is NEW (e-store's is a pane): `Modal position="adaptive"`,
 * full screen below 600px, a basic dialog from 600px. Nothing to submit, so its only action is
 * Close (M3 full-screen bar: close + title; basic dialog footer: "Done").
 */
export const messagesSettingsContextId = createContextId<
  Signal<MessagesSettings>
>("seanperez.messages.settings");

/** Provided once by the Messages layout; the transcript reads `density` from it. */
export const useMessagesSettingsProvider = () => {
  const settings = useSignal<MessagesSettings>({
    ...DEFAULT_MESSAGES_SETTINGS,
  });
  useContextProvider(messagesSettingsContextId, settings);
  // This browser's copy: on `qinit` for a server-rendered page, and at once when the layout
  // mounts in the browser (a client-side navigation into Messages), as `syncSeen$`.
  const load$ = $(() => {
    settings.value = readMessagesSettings();
  });
  useOnDocument("qinit", load$);
  useTask$(() => {
    if (!isServer) settings.value = readMessagesSettings();
  });
  return settings;
};

export const useMessagesSettings = () => useContext(messagesSettingsContextId);

const DENSITY_TEXT: Record<ChatDensity, [string, string]> = {
  comfortable: [
    "Comfortable",
    "Your messages at the end in bubbles, everyone else's at the start",
  ],
  compact: ["Compact", "Every message on one side in flat rows, less space"],
};

const HEADING = "text-title-medium text-on-surface";
const NOTE = "text-body-medium text-on-surface-variant";

export const MessagesSettingsButton = component$(() => {
  const settings = useMessagesSettings();
  const open = useSignal(false);
  const failed = useSignal(false);
  // The browser refused notifications (or has none): said under the switch.
  const blocked = useSignal("");
  const density = useSignal<string>(settings.value.density);
  // Follows the saved value, also when this browser's copy loads after the dialog first renders.
  useTask$(({ track }) => {
    density.value = track(() => settings.value.density);
  });
  // Bumped when a switch must show the stored value again (a refused save or permission).
  const version = useSignal(0);

  const save$ = $((patch: Partial<MessagesSettings>) => {
    const next = { ...settings.value, ...patch };
    if (!writeMessagesSettings(next)) {
      failed.value = true;
      density.value = settings.value.density;
      version.value++;
      return;
    }
    failed.value = false;
    settings.value = next;
  });

  const setNotify$ = $(async (on: boolean) => {
    blocked.value = "";
    if (on) {
      if (!("Notification" in globalThis)) {
        blocked.value = "This browser can't show notifications.";
      } else {
        const permission =
          Notification.permission === "default"
            ? await Notification.requestPermission()
            : Notification.permission;
        if (permission !== "granted")
          blocked.value =
            "Notifications are blocked for this site in your browser's settings.";
      }
      if (blocked.value) {
        version.value++;
        return;
      }
    }
    await save$({ notify: on });
  });

  return (
    <Modal.Root bind:open={open} position="adaptive">
      <IconButton
        icon="settings"
        label="Settings"
        aria-haspopup="dialog"
        data-messages-settings-open=""
        onClick$={() => {
          failed.value = false;
          blocked.value = "";
          open.value = true;
        }}
      />
      <Modal.Content data-messages-settings="">
        {/* Compact only: the full-screen bar. The Title below names the dialog at every width. */}
        <Modal.CloseTitleAction title="Settings" closeLabel="Close" />
        <Modal.Header>
          <Modal.Title>Settings</Modal.Title>
        </Modal.Header>
        <Modal.Section>
          <div class="grid gap-6 pt-2 pb-2">
            {failed.value && (
              <p role="alert" class="text-body-medium text-error">
                This browser could not save your settings.
              </p>
            )}
            <section
              aria-labelledby="messages-settings-appearance"
              class="grid gap-3"
            >
              <h3 id="messages-settings-appearance" class={HEADING}>
                Appearance
              </h3>
              {/* Color and Mode are the SITE's theme (owner: one state): the same signals as
                  the rail's light / dark switch and the account menu's Theme colors. */}
              <ThemeChanger />
              <h4
                id="messages-settings-density"
                class="pt-2 text-title-small text-on-surface"
              >
                Density
              </h4>
              <Radio.Group
                bind:value={density}
                name="messages-density"
                aria-labelledby="messages-settings-density"
                onValueChange$={(value: string) =>
                  save$({ density: value as ChatDensity })
                }
              >
                {CHAT_DENSITIES.map((d) => (
                  <Radio.Item
                    key={d}
                    value={d}
                    data-messages-density-option={d}
                  >
                    <Radio.Indicator />
                    <div class="min-w-0 flex-1">
                      <Radio.Label>{DENSITY_TEXT[d][0]}</Radio.Label>
                      <Radio.Description>
                        {DENSITY_TEXT[d][1]}
                      </Radio.Description>
                    </div>
                  </Radio.Item>
                ))}
              </Radio.Group>
            </section>
            <section
              aria-labelledby="messages-settings-notifications"
              class="grid gap-3"
              key={`n-${version.value}`}
            >
              <h3 id="messages-settings-notifications" class={HEADING}>
                Notifications
              </h3>
              <p class={NOTE}>Saved in this browser only.</p>
              <Switch
                label="Allow chat notifications"
                description={
                  blocked.value ||
                  "When a message arrives while this tab is in the background"
                }
                checked={settings.value.notify}
                data-messages-notify=""
                onChange$={(_, el) => setNotify$(el.checked)}
              />
              <Switch
                label="Notification sounds"
                description="A short sound when a message arrives"
                checked={settings.value.sound}
                data-messages-sound=""
                onChange$={(_, el) => save$({ sound: el.checked })}
              />
            </section>
          </div>
        </Modal.Section>
        <Modal.Footer>
          <Modal.Close>Done</Modal.Close>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
});

/**
 * Google Chat's "Split pane mode" toggle at the top of Home (Help 16059642), saved with the other
 * Messages settings in this browser. An M3 toggle icon button (`aria-pressed`, one name). Shown
 * only where two panes fit (`@min-[43rem]/list-detail`, the list-detail's own container): below
 * that Messages is one pane anyway.
 */
export const MessagesSplitToggle = component$(() => {
  const settings = useMessagesSettings();
  return (
    <IconButton
      // Placement only: hidden where the list-detail cannot show two panes.
      class="@max-[43rem]/list-detail:hidden"
      toggle
      selected={settings.value.split}
      icon="vertical_split"
      label="Split pane mode"
      data-messages-split=""
      onSelectedChange$={(on: boolean) => {
        const next = { ...settings.value, split: on };
        if (writeMessagesSettings(next)) settings.value = next;
      }}
    />
  );
});
