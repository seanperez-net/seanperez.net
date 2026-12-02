/**
 * MESSAGES SETTINGS (2026-12-01, owner: "the same as what chat.google.com has"): Google Chat's
 * Settings (Help 9951283) as far as this site allows: Appearance's Density (Comfortable, the
 * default, / Compact; Color and Mode are the SITE theme, `ThemeChanger`, not stored here) and
 * Notifications ("Allow chat notifications" in the browser, "Notification sounds"; no email row:
 * visitors have no email here).
 *
 * Shape from e-store's `@estore/chat` `settings.ts` (`ChatSettings`, `parseChatSettings`,
 * `readLocalChatSettings` / `writeLocalChatSettings`), cut to these fields and moved to valibot
 * (`.claude/rules/schemas.md`). Per-device state, like the theme: localStorage, never a synced doc
 * (memory `local-first-shared-seam`). Plain TS, no Qwik: stored data is untrusted, anything
 * missing or malformed reads as the default.
 */
import * as v from "valibot";
import { CHAT_DENSITIES, type ChatDensity } from "@seanperez/chat";

export interface MessagesSettings {
  density: ChatDensity;
  /** Show a browser notification for a message that arrives while the tab is hidden. */
  notify: boolean;
  /** Play a short sound when a message arrives. */
  sound: boolean;
  /**
   * Google Chat's Home toggle "Split pane mode" (Help 16059642): on = the list and the open
   * conversation side by side where there is room (`Layout.ListDetail` two panes); off = one
   * pane at every width (`panes="one"`). On by default (what Messages did before).
   */
  split: boolean;
}

export const DEFAULT_MESSAGES_SETTINGS: MessagesSettings = {
  density: "comfortable",
  notify: false,
  sound: false,
  split: true,
};

export const MESSAGES_SETTINGS_KEY = "messages.settings";

const schema = v.object({
  density: v.optional(v.picklist(CHAT_DENSITIES)),
  notify: v.optional(v.boolean()),
  sound: v.optional(v.boolean()),
  split: v.optional(v.boolean()),
});

/** A stored value as settings: the default for each field that is missing or malformed. */
export function parseMessagesSettings(raw: unknown): MessagesSettings {
  const parsed = v.safeParse(schema, raw);
  const out = parsed.success ? parsed.output : {};
  return {
    density: out.density ?? DEFAULT_MESSAGES_SETTINGS.density,
    notify: out.notify ?? DEFAULT_MESSAGES_SETTINGS.notify,
    sound: out.sound ?? DEFAULT_MESSAGES_SETTINGS.sound,
    split: out.split ?? DEFAULT_MESSAGES_SETTINGS.split,
  };
}

/** This browser's settings (the defaults when none, unreadable, or no `localStorage`). */
export function readMessagesSettings(): MessagesSettings {
  try {
    const raw = globalThis.localStorage?.getItem(MESSAGES_SETTINGS_KEY);
    return parseMessagesSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...DEFAULT_MESSAGES_SETTINGS };
  }
}

/** Saves them; false when it could not (private mode, a full quota, no window). */
export function writeMessagesSettings(settings: MessagesSettings): boolean {
  try {
    const store = globalThis.localStorage;
    if (!store) return false;
    store.setItem(
      MESSAGES_SETTINGS_KEY,
      JSON.stringify(parseMessagesSettings(settings)),
    );
    return true;
  } catch {
    return false;
  }
}
