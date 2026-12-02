import { $, component$, useComputed$, type Signal } from "@qwik.dev/core";
import {
  MessageComposer,
  MessageList,
  type ChatMessage,
  type ChatPerson,
} from "@seanperez/chat";
import { metres, useRover, type RoverState } from "../rover/rover-context";

/**
 * The Chat companion (2026-12-02): one conversation with the rover, built from
 * `@seanperez/chat`. The robot's own messages (MAVLink STATUSTEXT, from the bridge) arrive in the
 * thread as messages from the Rover; the owner asks questions and gets answers from the LIVE
 * state (status, where, battery, GPS).
 *
 * READ-ONLY BY DESIGN: chat never moves the rover. A typed "stop" must not depend on a parser
 * guessing right, so commands stay buttons (Hold is one tap in the Rover panel; Drive has the
 * dead-man) and the answer says so. The seam for an assistant later (Claude on the Jetson,
 * answering from telemetry and logs) is `answer()`: the same `onSend$`, a streamed reply.
 * The owner's lines live in the layout's signal (`notes`), for this tab only: nothing is stored.
 */

export const ROVER_PERSON: ChatPerson = {
  id: "rover",
  name: "Rover",
  icon: "smart_toy",
};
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

export const ChatPanel = component$<{ notes: Signal<ChatMessage[]> }>(
  ({ notes }) => {
    const { feed } = useRover();
    // The robot's messages and this tab's lines, in time order (read in a computed, rule Q12).
    const messages = useComputed$<ChatMessage[]>(() => {
      const robot: ChatMessage[] =
        feed.value.kind === "ok"
          ? feed.value.state.messages.map((m) => ({
              id: `r-${m.t}-${m.text}`,
              author: ROVER_PERSON,
              body: m.text,
              createdAt: new Date(m.t * 1000).toISOString(),
              mine: false,
            }))
          : [];
      return [...robot, ...notes.value].sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt),
      );
    });

    const send$ = $((text: string) => {
      const body = text.trim();
      if (!body) return false;
      const now = Date.now();
      const state = feed.value.kind === "ok" ? feed.value.state : null;
      notes.value = [
        ...notes.value,
        {
          id: `o-${now}`,
          author: OWNER,
          body,
          createdAt: new Date(now).toISOString(),
          mine: true,
        },
        {
          id: `a-${now}`,
          author: ROVER_PERSON,
          body: answer(body, state),
          createdAt: new Date(now + 1).toISOString(),
          mine: false,
        },
      ];
    });

    return (
      <div class="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-3">
        <MessageList
          class="min-h-0 overflow-y-auto"
          messages={messages.value}
          label="Chat with the rover"
          density="compact"
        />
        <MessageComposer
          onSend$={send$}
          placeholder="Ask the rover (status, where, battery)"
          hint="Answers only: commands are the buttons."
        />
      </div>
    );
  },
);
