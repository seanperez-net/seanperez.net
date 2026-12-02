import type { ChatPerson } from "@seanperez/chat";
import type { IconName } from "@seanperez/ui";

/**
 * Who or what the Chat companion talks to (2026-12-02, owner: "change the chat room or the person
 * you're sending to, as in the Messages / Contacts apps"), and the "/" commands. Port candidate
 * for `@seanperez/chat` (shared; the Mac reviews): see `docs/workspace-panel.md` "Chat".
 */
export type ChatTargetKind = "device" | "assistant" | "person" | "room";

export interface ChatTarget {
  id: string;
  kind: ChatTargetKind;
  person: ChatPerson;
  /** One line under the name in the switcher. */
  note: string;
  /** False: listed so the owner sees it is coming, but it answers with `notReady`. */
  ready: boolean;
  notReady?: string;
  placeholder: string;
}

export const CHAT_TARGETS: ChatTarget[] = [
  {
    id: "rover",
    kind: "device",
    person: { id: "rover", name: "Rover", icon: "smart_toy" },
    note: "Answers from its live state",
    ready: true,
    placeholder: "Ask the rover",
  },
  {
    id: "jetson",
    kind: "assistant",
    person: { id: "jetson", name: "Jetson assistant", icon: "deployed_code" },
    note: "Not set up yet",
    ready: false,
    notReady:
      "Not set up yet: the assistant needs a model and an API key on the Jetson (the owner decides). It will answer from telemetry, logs and the cameras, and it will never drive.",
    placeholder: "Ask the assistant",
  },
];

export const KIND_LABEL: Record<ChatTargetKind, string> = {
  device: "Devices",
  assistant: "Assistants",
  person: "People",
  room: "Rooms",
};

export interface ChatCommand {
  name: string;
  description: string;
  icon: IconName;
}

/** Read-only by design: no command moves the rover (Hold and Drive are buttons). */
export const CHAT_COMMANDS: ChatCommand[] = [
  { name: "status", description: "Link, mode, motors, speed", icon: "sensors" },
  {
    name: "where",
    description: "Position and distance from home",
    icon: "my_location",
  },
  { name: "battery", description: "Battery voltage", icon: "sensors" },
  { name: "gps", description: "GPS fix and satellites", icon: "location_on" },
  { name: "help", description: "What you can ask", icon: "info" },
  { name: "clear", description: "Clear this conversation", icon: "delete" },
];

export const SUGGESTIONS = ["How are you?", "Where are you?", "Battery?"];
