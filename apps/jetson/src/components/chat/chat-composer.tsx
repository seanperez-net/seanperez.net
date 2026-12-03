import {
  $,
  component$,
  useComputed$,
  useId,
  useSignal,
  useVisibleTask$,
  type QRL,
} from "@qwik.dev/core";
import { Icon, IconButton, Menu } from "@seanperez/ui";
import { CHAT_COMMANDS, type ChatCommand } from "./chat-model";

/**
 * The side-pane chat's composer (2026-12-02), after Claude Code's VS Code panel, Copilot Chat and
 * Gemini's composer (research in `docs/workspace-panel.md` "Chat"):
 * - a rounded field (`surface-container-high`, 24dp corners) with the text on top and a toolbar
 *   under it: "+" (add: a menu), "/" (commands), a spacer, then Send (filled icon button);
 * - "/" at the start opens the command list ABOVE the field: the WAI-ARIA APG combobox pattern
 *   (focus stays in the textarea, `aria-activedescendant`; Up / Down, Enter or Tab to run, Escape
 *   to close; typing filters). Choosing a command sends it at once (they take no arguments);
 * - Enter sends, Shift+Enter adds a line, never during an IME composition.
 * Keys are NATIVE listeners (a lazy `$()` runs too late to stop Enter's newline).
 * Port candidate for `@seanperez/chat` (its `MessageComposer` has no slots, menus or commands).
 */

export interface ChatComposerProps {
  onSend$: QRL<(text: string) => void>;
  placeholder: string;
  /** Rover position as "lat, lon", for "+ Insert the rover's position"; null when unknown. */
  position: string | null;
  disabled?: boolean;
}

export const ChatComposer = component$<ChatComposerProps>((props) => {
  const id = useId();
  const field = useSignal<HTMLTextAreaElement>();
  const text = useSignal("");
  const active = useSignal(0);
  const dismissed = useSignal(false);

  // "/" + letters, nothing else typed yet: the command list, filtered.
  const matches = useComputed$<ChatCommand[]>(() => {
    const m = /^\/(\w*)$/.exec(text.value);
    if (!m || dismissed.value) return [];
    return CHAT_COMMANDS.filter((c) => c.name.startsWith(m[1].toLowerCase()));
  });
  const rows = useComputed$(() =>
    Math.min(6, Math.max(1, text.value.split("\n").length)),
  );

  const send$ = $(async (value: string) => {
    const body = value.trim();
    if (!body || props.disabled) return;
    text.value = "";
    if (field.value) field.value.value = "";
    active.value = 0;
    dismissed.value = false;
    await props.onSend$(body);
    field.value?.focus();
  });

  const insert$ = $((snippet: string) => {
    const el = field.value;
    const before = text.value && !/\s$/.test(text.value) ? " " : "";
    text.value = `${text.value}${before}${snippet}`;
    if (el) {
      el.value = text.value;
      el.focus();
    }
  });

  // VISIBLE-TASK AUDIT 2026-12-02: KEEP — Enter / arrows / Escape must be handled synchronously on the textarea (preventDefault before the newline or the caret move); a lazy handler runs too late; plus the visualViewport listener (phone keyboard); browser only
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ cleanup }) => {
    const el = field.value;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      const list = matches.value;
      if (list.length) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const step = e.key === "ArrowDown" ? 1 : -1;
          active.value = (active.value + step + list.length) % list.length;
          return;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          void send$(`/${list[Math.min(active.value, list.length - 1)].name}`);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          dismissed.value = true;
          return;
        }
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        void send$(el.value);
      }
    };
    el.addEventListener("keydown", onKey);
    // Phones: the on-screen keyboard does not resize `dvh` (iOS Safari), so when the visual
    // viewport shrinks while the field has focus, bring the field back above the keyboard.
    const vv = window.visualViewport;
    const onViewport = () => {
      if (document.activeElement === el)
        el.scrollIntoView({ block: "nearest" });
    };
    vv?.addEventListener("resize", onViewport);
    cleanup(() => {
      el.removeEventListener("keydown", onKey);
      vv?.removeEventListener("resize", onViewport);
    });
  });

  const listId = `${id}-commands`;
  const optionId = (i: number) => `${id}-cmd-${i}`;

  return (
    <div class="relative">
      {matches.value.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Commands (/)"
          class="bg-surface-container shadow-elevation-2 absolute inset-x-0 bottom-full z-1 m-0 mb-2 list-none rounded-xl p-0 py-2"
        >
          {matches.value.map((c, i) => (
            <li
              key={c.name}
              id={optionId(i)}
              role="option"
              aria-selected={i === active.value}
              class={[
                "text-on-surface flex cursor-pointer items-center gap-3 px-4 py-2",
                i === active.value ? "bg-on-surface/8" : "",
              ]}
              preventdefault:pointerdown
              onClick$={() => send$(`/${c.name}`)}
            >
              <Icon name={c.icon} class="text-on-surface-variant" />
              <span class="text-body-large">/{c.name}</span>
              <span class="text-body-small text-on-surface-variant truncate">
                {c.description}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div class="bg-surface-container-high focus-within:outline-primary grid gap-1 rounded-3xl p-2 focus-within:outline-2">
        <textarea
          ref={field}
          rows={rows.value}
          value={text.value}
          disabled={props.disabled}
          placeholder={props.placeholder}
          aria-label="Message"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={matches.value.length > 0}
          aria-controls={listId}
          aria-activedescendant={
            matches.value.length > 0 ? optionId(active.value) : undefined
          }
          enterKeyHint="send"
          autocomplete="off"
          class="text-body-large text-on-surface placeholder:text-on-surface-variant w-full resize-none border-0 bg-transparent px-3 py-2 outline-none"
          onInput$={(_, el) => {
            text.value = el.value;
            active.value = 0;
            dismissed.value = false;
          }}
        />
        <div class="flex items-center gap-1">
          <Menu.Root>
            <Menu.Trigger look="icon" aria-label="Add">
              <Icon name="add" />
            </Menu.Trigger>
            <Menu.Content side="top" align="start">
              <Menu.Item
                disabled={!props.position}
                onClick$={() => props.position && insert$(props.position)}
              >
                Insert the rover's position
              </Menu.Item>
              <Menu.Item disabled>Camera snapshot (coming)</Menu.Item>
              <Menu.Item disabled>Attach a file (coming)</Menu.Item>
            </Menu.Content>
          </Menu.Root>
          <IconButton
            icon="keyboard"
            label="Commands (/)"
            onClick$={() => {
              if (!text.value.startsWith("/")) insert$("/");
            }}
          />
          <span class="flex-1" />
          <IconButton
            look="filled"
            icon="arrow_upward"
            label="Send"
            disabled={props.disabled || !text.value.trim()}
            onClick$={() => send$(text.value)}
          />
        </div>
      </div>
    </div>
  );
});
