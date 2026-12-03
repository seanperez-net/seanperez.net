import {
  $,
  component$,
  useComputed$,
  useSignal,
  useTask$,
  useVisibleTask$,
} from "@qwik.dev/core";
import {
  MessageList,
  type ChatMessage,
  type ChatPerson,
} from "@seanperez/chat";
import { Chip, ChipGroup, Icon, Menu } from "@seanperez/ui";
import { usePanel } from "../../rover/panel-context";
import { metres, useRover, type RoverState } from "../../rover/rover-context";
import { ChatComposer } from "./chat-composer";
import {
  CHAT_TARGETS,
  KIND_LABEL,
  SUGGESTIONS,
  type ChatTarget,
} from "./chat-model";

/**
 * The Chat companion (2026-12-02; redesigned after Claude Code's VS Code panel, Claude in Chrome,
 * Gemini's side panel and Copilot Chat: `docs/workspace-panel.md` "Chat"):
 * - a TARGET switcher at the top (avatar, name, caret: a menu grouped Devices / Assistants, later
 *   People / Rooms from Contacts), one conversation per target;
 * - the conversation (`MessageList`, bubbles), suggestion chips while it is empty;
 * - `ChatComposer`: rounded field, "+" add menu, "/" commands, Send. Sticky at the pane's bottom
 *   (the supporting pane scrolls as a whole), on the pane's fill (`--field-bg`).
 * New chat and More sit in the pane's title row (`ChatHeaderActions`, slot `header-actions`).
 * READ-ONLY BY DESIGN: chat never moves the rover; a typed command could be misread, so commands
 * stay buttons (Hold one tap, Drive's dead-man) and the answer says so. Lines live in the panel
 * context for this browser tab only: nothing is stored.
 */

const OWNER: ChatPerson = { id: "owner", name: "You" };

const GPS_FIX = [
  "no GPS",
  "no fix",
  "2D fix",
  "3D fix",
  "DGPS",
  "RTK float",
  "RTK fixed",
  "static",
];

function answer(text: string, s: RoverState | null): string {
  const q = text.toLowerCase();
  if (!s)
    return "I can't reach the Jetson right now (offline). I'll keep running my own mission and safety rules.";
  if (
    /\b(stop|hold|halt|rtl|return|go ?to|goto|arm|disarm|drive|move|start|mission)\b/.test(
      q,
    )
  )
    return "I don't take commands in chat: a typed command could be misread. Hold is one tap in the Rover panel, Return home is beside it, and Drive has the dead-man. Arming stays on the home network (QGroundControl or the RC).";
  const home =
    s.home && s.lat != null && s.lon != null
      ? `${metres([s.home.lon, s.home.lat], [s.lon, s.lat]).toFixed(0)} m from home`
      : "home not set yet";
  if (/\b(where|location|position|home|far|distance)\b/.test(q))
    return s.lat != null && s.lon != null
      ? `I'm ${home}, at ${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}.`
      : "I don't have a position yet (no GPS fix).";
  if (/\b(batt|battery|volt|power|charge)\b/.test(q))
    return s.battery != null
      ? `Battery ${s.battery.toFixed(1)} V.`
      : "No battery reading.";
  if (/\b(gps|sat|satellites|fix)\b/.test(q))
    return `GPS: ${s.gps_fix != null ? (GPS_FIX[s.gps_fix] ?? s.gps_fix) : "unknown"}${s.sats != null ? `, ${s.sats} satellites` : ""}.`;
  if (/\b(status|how|state|ok|mode|speed|armed|link)\b/.test(q))
    return `${s.connected ? "Link OK" : "No link to the robot"} (last message ${s.age_s ?? "?"} s ago). Mode ${s.mode ?? "?"}, ${s.armed ? "armed" : "disarmed"}, ${(s.speed ?? 0).toFixed(1)} m/s, ${home}.`;
  return "Ask me: status, where are you, battery, GPS. My own alerts show up here too.";
}

function targetOf(id: string): ChatTarget {
  return CHAT_TARGETS.find((t) => t.id === id) ?? CHAT_TARGETS[0];
}

/** The pane title row's actions while Chat is open: New chat, More. */
export const ChatHeaderActions = component$(() => {
  const panel = usePanel();
  const clear$ = $(() => {
    panel.chat = { ...panel.chat, [panel.chatTarget]: [] };
  });
  return (
    <div class="flex items-center">
      <Menu.Root>
        <Menu.Trigger look="icon" aria-label="More chat options">
          <Icon name="more_vert" />
        </Menu.Trigger>
        <Menu.Content align="end">
          <Menu.Item onClick$={clear$}>New chat (clear this one)</Menu.Item>
          <Menu.Item disabled>Chat history (coming)</Menu.Item>
          <Menu.Item disabled>Chat settings (coming)</Menu.Item>
        </Menu.Content>
      </Menu.Root>
    </div>
  );
});

export const ChatPanel = component$(() => {
  const { feed } = useRover();
  const panel = usePanel();
  const target = useComputed$(() => targetOf(panel.chatTarget));
  // The switcher's radio group needs a signal; it follows the context both ways.
  const choice = useSignal(panel.chatTarget);
  useTask$(({ track }) => {
    choice.value = track(() => panel.chatTarget);
  });
  const messages = useComputed$<ChatMessage[]>(
    () => panel.chat[panel.chatTarget] ?? [],
  );
  const position = useComputed$(() => {
    const s = feed.value.kind === "ok" ? feed.value.state : null;
    return s?.lat != null && s.lon != null
      ? `${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}`
      : null;
  });

  // Keep the newest line in view: scroll the pane's scroller (the supporting pane scrolls as a
  // whole, `layout-pane-rulers`; found by walking up, not by its class) to the bottom whenever the
  // thread grows or the target changes.
  const root = useSignal<HTMLElement>();
  // VISIBLE-TASK AUDIT 2026-12-02: KEEP — scrolling needs the laid-out DOM after each new line; browser only
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ track }) => {
    track(() => messages.value.length);
    track(() => panel.chatTarget);
    let el = root.value?.parentElement ?? null;
    while (el) {
      const oy = getComputedStyle(el).overflowY;
      if (
        (oy === "auto" || oy === "scroll") &&
        el.scrollHeight > el.clientHeight
      ) {
        el.scrollTo({ top: el.scrollHeight });
        return;
      }
      el = el.parentElement;
    }
  });

  const send$ = $((text: string) => {
    const body = text.trim();
    if (!body) return;
    const t = targetOf(panel.chatTarget);
    if (body === "/clear") {
      panel.chat = { ...panel.chat, [t.id]: [] };
      return;
    }
    const now = Date.now();
    const state = feed.value.kind === "ok" ? feed.value.state : null;
    const reply = t.ready ? answer(body, state) : (t.notReady ?? "");
    panel.chat = {
      ...panel.chat,
      [t.id]: [
        ...(panel.chat[t.id] ?? []),
        {
          id: `o-${now}`,
          author: OWNER,
          body,
          createdAt: new Date(now).toISOString(),
          mine: true,
        },
        {
          id: `a-${now}`,
          author: t.person,
          body: reply,
          createdAt: new Date(now + 1).toISOString(),
          mine: false,
        },
      ],
    };
  });

  const kinds = [...new Set(CHAT_TARGETS.map((t) => t.kind))];

  return (
    <div
      ref={root}
      class="grid min-h-full grid-rows-[auto_minmax(0,1fr)_auto] gap-3"
    >
      <Menu.Root>
        <Menu.Trigger
          look="plain"
          aria-label={`Chatting with ${target.value.person.name}. Change`}
        >
          <span class="flex items-center gap-2">
            <Icon name={target.value.person.icon ?? "chat"} />
            <span class="text-title-medium">{target.value.person.name}</span>
            <Icon name="arrow_drop_down" />
          </span>
        </Menu.Trigger>
        <Menu.Content align="start">
          {kinds.map((kind) => (
            <Menu.RadioGroup
              key={kind}
              aria-label={KIND_LABEL[kind]}
              value={choice}
              onValueChange$={(v: string) => {
                panel.chatTarget = v;
              }}
            >
              {CHAT_TARGETS.filter((t) => t.kind === kind).map((t) => (
                <Menu.RadioItem key={t.id} value={t.id}>
                  {t.person.name} · {t.note}
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          ))}
          <Menu.Separator />
          <Menu.Item disabled>
            People and rooms (coming, from Contacts)
          </Menu.Item>
        </Menu.Content>
      </Menu.Root>

      {/* The middle row (1fr): the composer stays at the pane's bottom even with a short thread. */}
      <div class="min-w-0 self-end">
        {messages.value.length === 0 ? (
          <div class="grid gap-3 py-2">
            <p class="text-body-medium text-on-surface-variant m-0">
              {target.value.ready
                ? `Ask ${target.value.person.name} how it is doing, or type / for commands. Answers come from its live state; chat never moves it.`
                : target.value.notReady}
            </p>
            {target.value.ready && (
              <ChipGroup label="Suggestions">
                {SUGGESTIONS.map((q) => (
                  <Chip
                    key={q}
                    type="suggestion"
                    label={q}
                    onClick$={() => send$(q)}
                  />
                ))}
              </ChipGroup>
            )}
          </div>
        ) : (
          <MessageList
            messages={messages.value}
            label={`Chat with ${target.value.person.name}`}
          />
        )}
      </div>

      <div class="sticky bottom-0 bg-(--field-bg) py-2">
        <ChatComposer
          onSend$={send$}
          placeholder={target.value.placeholder}
          position={position.value}
        />
      </div>
    </div>
  );
});
