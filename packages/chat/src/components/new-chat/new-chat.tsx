import {
  $,
  component$,
  useComputed$,
  useId,
  useSignal,
  useTask$,
  type QRL,
  type Signal,
} from "@qwik.dev/core";
import { Button, Chip, Combobox, Modal } from "@seanperez/ui";
import { chatLabels, fillLabel, type ChatLabels } from "../../labels";
import type { ChatPerson } from "../../types";

/**
 * Google Chat's "New chat" (support.google.com/chat/answer/7652736, read 2026-12-29): ONE field
 * "Enter a name or an email address", suggestions as you type, more people make a group. Plan and
 * panel: `.claude/notes/messages-new-chat-plan-2026-12-29.md` (revised v1 scope).
 *
 * The field is our `Combobox` (free text, the caller's own filter) with the picked people as
 * input `Chip`s above it (APG has no multi-select chips combobox; panel 2 of 3). Enter on a
 * highlighted suggestion adds it; Enter on typed text adds that text (an email if it looks like
 * one, else a name); Enter on an empty field starts the chat; Backspace on an empty field removes
 * the last person. The host decides what starting means (`onStart$`): this holds no data.
 */

/** Someone to start a chat with: a suggestion (`id`) or typed text (`name`, maybe `email`). */
export interface ChatRecipient {
  /** The suggestion's id; absent for typed text. */
  id?: string;
  name: string;
  email?: string;
}

/** A suggestion: a person the host knows, with the email they are matched by. */
export interface ChatSuggestion extends ChatPerson {
  email?: string;
}

export interface ChatNewChatProps {
  open: Signal<boolean>;
  /** Who can be suggested (the host's contacts and accounts). */
  suggestions: ChatSuggestion[];
  /** Runs with the picked people; the dialog then closes. */
  onStart$: QRL<(recipients: ChatRecipient[]) => void>;
  /** Most people besides the viewer (default 19: a group of 20, e-store's cap). */
  max?: number;
  /** Most suggestions shown at once (default 8). */
  limit?: number;
  labels?: Partial<ChatLabels>;
}

/** Folds case and accents ("Muñoz" matches "munoz"), as the site's search does. */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();

/** The same test as the contacts book's (`apps/web` `local-book.ts` `EMAIL_RE`). */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The suggestions for some typed text: not yet picked, name or email containing it. */
const matching = (
  suggestions: ChatSuggestion[],
  typed: string,
  chosen: ChatRecipient[],
  limit: number,
) => {
  const term = fold(typed);
  const ids = new Set(chosen.map((p) => p.id).filter(Boolean));
  return suggestions
    .filter((s) => !ids.has(s.id))
    .filter(
      (s) =>
        !term ||
        fold(s.name).includes(term) ||
        (s.email ? fold(s.email).includes(term) : false),
    )
    .slice(0, limit);
};

export const ChatNewChat = component$<ChatNewChatProps>(
  ({ open, suggestions, onStart$, max = 19, limit = 8, labels }) => {
    const l = chatLabels(labels);
    const picked = useSignal<ChatRecipient[]>([]);
    const text = useSignal("");
    const said = useSignal("");
    // One start at a time: a held or second Enter while the dialog closes must not start twice.
    const starting = useSignal(false);
    const uid = useId();

    // Each opening starts empty.
    useTask$(({ track }) => {
      if (!track(open)) return;
      starting.value = false;
      picked.value = [];
      text.value = "";
      said.value = "";
    });

    const shown = useComputed$(() =>
      matching(suggestions, text.value, picked.value, limit),
    );
    const full = useComputed$(() => picked.value.length >= max);

    const add$ = $((recipient: ChatRecipient) => {
      if (picked.value.length >= max) return;
      const key = (r: ChatRecipient) =>
        r.id ?? `${fold(r.email ?? "")}|${fold(r.name)}`;
      if (picked.value.some((p) => key(p) === key(recipient))) return;
      picked.value = [...picked.value, recipient];
      text.value = "";
      said.value = fillLabel(l.newChatAdded, { name: recipient.name });
    });

    const remove$ = $((index: number) => {
      const gone = picked.value[index];
      picked.value = picked.value.filter((_, i) => i !== index);
      if (gone) said.value = fillLabel(l.newChatRemoved, { name: gone.name });
    });

    // Declared before start$ and enter$, which capture it (a $() captures at declaration:
    // declared after them, the server render threw "Cannot access before initialization").
    // Who typed text means: a whole email is that address (a contact with it, else a new person);
    // other text that matches someone is the top suggestion (accents folded); text that matches
    // no one is a new person. (A partial match never wins over a whole email: panel 2026-12-31.)
    const recipientFor = $((value: string): ChatRecipient => {
      const asSuggestion = (m: ChatSuggestion): ChatRecipient => ({
        id: m.id,
        name: m.name,
        email: m.email,
      });
      if (EMAIL_RE.test(value)) {
        const owner = suggestions.find(
          (s) => s.email && fold(s.email) === fold(value),
        );
        return owner ? asSuggestion(owner) : { name: value, email: value };
      }
      const match = matching(suggestions, value, picked.value, limit)[0];
      return match ? asSuggestion(match) : { name: value };
    });

    const start$ = $(async () => {
      if (starting.value) return;
      // Text typed but not yet a chip counts (Start, Ctrl / Cmd + Enter): it is who they meant.
      const typed = text.value.trim();
      if (typed) await add$(await recipientFor(typed));
      const people = picked.value;
      if (people.length === 0) return;
      starting.value = true;
      // Close FIRST, and start only once the dialog has left the top layer: closing a modal
      // dialog gives focus back to its opener, which would take it from whatever the host opens
      // (seen 2026-12-30: focus went back to New chat, not the new conversation's composer).
      open.value = false;
      const dialog = document
        .querySelector(`[data-chat-new-chat="${uid}"]`)
        ?.closest("dialog");
      for (let i = 0; dialog?.open && i < 60; i++)
        await new Promise((r) => requestAnimationFrame(r));
      await onStart$(people);
    });

    const enter$ = $(async (typed: string, event: KeyboardEvent) => {
      const value = typed.trim();
      if (!value || event.ctrlKey || event.metaKey) {
        // From the text Enter saw (the field's own state may still be a keystroke behind).
        if (value) text.value = value;
        await start$();
        return;
      }
      if (picked.value.length >= max) return;
      await add$(await recipientFor(value));
    });

    const keys$ = $((event: KeyboardEvent, input: HTMLInputElement) => {
      if (event.key === "Backspace" && input.value === "" && picked.value.length)
        remove$(picked.value.length - 1);
    });

    return (
      <Modal.Root bind:open={open} position="adaptive">
        <Modal.Content data-chat-new-chat={uid}>
          <Modal.CloseTitleAction
            title={l.newChat}
            closeLabel={l.newChatCancel}
            actionLabel={l.newChatStart}
            onAction$={start$}
          />
          <Modal.Header>
            <Modal.Title>{l.newChat}</Modal.Title>
          </Modal.Header>
          <Modal.Section>
            <div class="flex flex-col gap-3">
              {picked.value.length > 0 && (
                <ul
                  class="flex flex-wrap gap-2"
                  aria-label={l.newChatPeople}
                >
                  {picked.value.map((p, i) => (
                    <li key={p.id ?? `${p.email ?? ""}|${p.name}`}>
                      <Chip
                        type="input"
                        label={p.name}
                        leadingIcon={p.id ? "person" : p.email ? "mail" : "person"}
                        removeLabel={l.newChatRemove}
                        onRemove$={() => remove$(i)}
                      />
                    </li>
                  ))}
                </ul>
              )}
              <Combobox.Root
                freeText
                filter={false}
                bind:value={text}
                supportingText={full.value ? l.newChatFull : l.newChatHint}
              >
                <Combobox.Input
                  // At the cap: no more typing, but Backspace and Enter still work (not disabled).
                  readOnly={full.value}
                  label={l.newChatField}
                  autofocus
                  onEnter$={enter$}
                  onKeyDown$={keys$}
                />
                <Combobox.Content>
                  {shown.value.map((s) => (
                    <Combobox.Item
                      key={s.id}
                      value={s.id}
                      label={s.name}
                      keywords={s.email ? [s.email] : undefined}
                      onClick$={() =>
                        add$({ id: s.id, name: s.name, email: s.email })
                      }
                    >
                      {s.email && (
                        <span class="text-body-small text-on-surface-variant truncate">
                          {s.email}
                        </span>
                      )}
                    </Combobox.Item>
                  ))}
                  <Combobox.Empty>{l.newChatNoMatch}</Combobox.Empty>
                </Combobox.Content>
              </Combobox.Root>
              {/* Spoken only: who was added or removed (the chips change silently otherwise). */}
              <p class="sr-only" aria-live="polite">
                {said.value}
              </p>
            </div>
          </Modal.Section>
          <Modal.Footer>
            <Modal.Close>{l.newChatCancel}</Modal.Close>
            <Button
              look="filled"
              label={l.newChatStart}
              // Typed text counts: Start makes it the chat's person (`start$`).
              disabled={picked.value.length === 0 && !text.value.trim()}
              onClick$={start$}
            />
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>
    );
  },
);
