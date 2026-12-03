import {
  $,
  component$,
  Slot,
  useComputed$,
  useSignal,
  useTask$,
} from "@qwik.dev/core";
import { isBrowser } from "@qwik.dev/core/build";
import { Badge, IconButton, List, Tabs } from "@seanperez/ui";
import { usePanel, type PanelTab } from "../rover/panel-context";
import { useRover } from "../rover/rover-context";
import { timeOfDay } from "../rover/time";

/**
 * The workspace (2026-12-02, owner: "like VS Code ... the bottom one with my terminal"): the ONE
 * body of a bleed primary pane, split into the VIEW (map, camera, drive; the route's slot) and a
 * tabbed PANEL under it (robot Messages, Terminal; chat is the side pane, as VS Code's chat is its secondary side bar). Decided after comparing M3, VS Code,
 * iOS Safari and our library (`docs/workspace-panel.md`):
 * - IN FLOW, not top layer: a grid row of the pane, like `Layout.ListDetail` splits a pane and
 *   e-store's chat splits one pane with a border. It takes space from the view instead of covering
 *   it, so it can never hide the drive controls, and it is inside the scaffold, so full screen
 *   (which targets the scaffold) keeps it. M3 "standard bottom sheet" behaviour (coexists with the
 *   content, no scrim), VS Code's Panel (toggle, maximize, tabs).
 * - Sizes, not a drag: `bar` (tab row only) / `open` (40%) / `max` (the view folds away), with
 *   buttons (M3: sheet heights need a single-pointer alternative; a drag handle can come later).
 * - Pop-ups: a robot message the owner is not looking at (panel at `bar`, or another tab) shows
 *   for 6 s at the view's top end (VS Code's toasts; away from the stick and Safari's bottom bar),
 *   in the pane, so it shows in full screen too. Tapping it opens Messages.
 * - The tab row clears the phone's bottom tap dead zone (`--safe-tap-bottom`, packages/ui
 *   global.css) beyond the pane's own bottom margin.
 */

const POPUP_MS = 6000;

export const Workspace = component$(() => {
  const panel = usePanel();
  const { feed } = useRover();
  const popup = useSignal<{ t: number; text: string } | null>(null);
  const messages = useComputed$(() =>
    feed.value.kind === "ok" ? feed.value.state.messages : [],
  );
  const unread = useComputed$(
    () => messages.value.filter((m) => m.t > panel.seenT).length,
  );
  const looking = useComputed$(
    () => panel.size !== "bar" && panel.tab === "messages",
  );

  // New robot messages: seen at once while Messages is open; otherwise the newest pops up.
  useTask$(({ track, cleanup }) => {
    const list = track(() => messages.value);
    const isLooking = track(() => looking.value);
    if (!isBrowser || !list.length) return;
    const newest = list.reduce((a, m) => (m.t > a.t ? m : a), list[0]);
    if (panel.seenT === 0 || isLooking) {
      // First load: the backlog is not news. Looking: it is read.
      panel.seenT = Math.max(panel.seenT, newest.t);
      popup.value = null;
      return;
    }
    if (newest.t > panel.seenT && popup.value?.t !== newest.t) {
      popup.value = newest;
      const timer = setTimeout(() => {
        if (popup.value?.t === newest.t) popup.value = null;
      }, POPUP_MS);
      cleanup(() => clearTimeout(timer));
    }
  });

  const show$ = $((tab: PanelTab) => {
    panel.tab = tab;
    if (panel.size === "bar") panel.size = "open";
  });

  return (
    <div
      class={[
        "grid size-full min-h-0",
        panel.size === "bar"
          ? "grid-rows-[minmax(0,1fr)_auto]"
          : panel.size === "open"
            ? "grid-rows-[minmax(0,3fr)_minmax(0,2fr)]"
            : "grid-rows-[0_minmax(0,1fr)]",
      ]}
    >
      <div class="relative min-h-0 overflow-hidden">
        <Slot />
        <div class="absolute end-3 top-3 z-1 max-w-80" aria-live="polite">
          {popup.value && (
            <button
              type="button"
              class="bg-inverse-surface text-inverse-on-surface text-body-medium shadow-elevation-3 flex w-full items-start gap-2 rounded-md px-4 py-3 text-start"
              onClick$={() => {
                popup.value = null;
                return show$("messages");
              }}
            >
              <span class="font-medium">Rover:</span>
              <span>{popup.value.text}</span>
            </button>
          )}
        </div>
      </div>

      <Tabs.Root
        value={panel.tab}
        onChange$={(v: string) => show$(v as PanelTab)}
        look="secondary"
        class="border-outline-variant bg-surface grid min-h-0 grid-rows-[auto_minmax(0,1fr)] border-t"
      >
        <div
          class={[
            "flex min-w-0 items-center gap-1 pe-2",
            panel.size === "bar"
              ? "pb-[max(0px,calc(var(--safe-tap-bottom)-var(--layout-margin,16px)))]"
              : "",
          ]}
        >
          <Tabs.List aria-label="Panel" align="start" class="min-w-0 flex-1">
            <Tabs.Trigger
              value="messages"
              label="Messages"
              icon="notifications"
              iconPosition="start"
            >
              {unread.value > 0 && !looking.value && (
                <Badge.Badge q:slot="badge" value={unread.value} />
              )}
            </Tabs.Trigger>
            <Tabs.Trigger
              value="terminal"
              label="Terminal"
              icon="keyboard"
              iconPosition="start"
            />
          </Tabs.List>
          {/* Named slot "pinned": what a view must keep reachable while the panel is maximized and
            the view is hidden (Drive: Hold). Shown only then. */}
          <div class={panel.size === "max" ? "contents" : "hidden"}>
            <Slot name="pinned" />
          </div>
          {/* VS Code's chevrons: up grows the panel (bar, open, max), down shrinks it. */}
          {panel.size !== "max" && (
            <IconButton
              icon="expand_less"
              label={
                panel.size === "bar" ? "Open the panel" : "Maximize the panel"
              }
              onClick$={() => {
                panel.size = panel.size === "bar" ? "open" : "max";
              }}
            />
          )}
          {panel.size !== "bar" && (
            <IconButton
              icon="expand_more"
              label={
                panel.size === "max" ? "Restore the panel" : "Close the panel"
              }
              onClick$={() => {
                panel.size = panel.size === "max" ? "open" : "bar";
              }}
            />
          )}
        </div>

        <div class="min-h-0" hidden={panel.size === "bar"}>
          <Tabs.Content value="messages" class="h-full overflow-y-auto">
            {messages.value.length ? (
              <List.Root aria-label="Robot messages" padding="none">
                {[...messages.value]
                  .sort((a, b) => b.t - a.t)
                  .map((m) => (
                    <List.Item
                      key={`${m.t}${m.text}`}
                      headline={m.text}
                      supportingText={timeOfDay(m.t)}
                    />
                  ))}
              </List.Root>
            ) : (
              <p class="text-body-medium text-on-surface-variant m-0 p-4">
                {feed.value.kind === "ok"
                  ? "No messages from the robot yet."
                  : "Offline: no messages while the Jetson is not answering."}
              </p>
            )}
          </Tabs.Content>
          <Tabs.Content value="terminal" class="h-full overflow-y-auto p-4">
            <p class="text-body-medium text-on-surface-variant m-0 max-w-160">
              Not connected yet. The terminal will be a shell on the Jetson,
              through its own locked-down tunnel route (plan:
              docs/workspace-panel.md). Until then, use SSH from the Mac.
            </p>
          </Tabs.Content>
        </div>
      </Tabs.Root>
    </div>
  );
});
