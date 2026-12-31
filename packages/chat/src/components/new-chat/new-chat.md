# ChatNewChat

Google Chat's "New chat" (support.google.com/chat/answer/7652736, read 2026-12-29): ONE field,
"Enter a name or an email address", suggestions as you type, two or more people make a group.
Plan and RULE 3 panel: `.claude/notes/messages-new-chat-plan-2026-12-29.md` ("Revised v1 scope").
NEW here (2026-12-30); e-store's `new-chat.tsx` was read, not ported: it has a menu of five flows
and accepts no typed names or emails.

## API

| Prop          | Type                                        | What                                             |
| ------------- | ------------------------------------------- | ------------------------------------------------ |
| `open`        | `Signal<boolean>`                           | Opens / closes the dialog; each opening is empty |
| `suggestions` | `ChatSuggestion[]` (`ChatPerson` + `email`) | Who can be suggested (the host's people)          |
| `onStart$`    | `QRL<(recipients: ChatRecipient[]) => void>` | Runs with the picked people; then it closes      |
| `max`         | `number` (19)                               | People besides the viewer (a group of 20)        |
| `limit`       | `number` (8)                                | Suggestions shown at once                        |
| `labels`      | `Partial<ChatLabels>`                       | The `newChat*` words                             |

`ChatRecipient` = `{ id?, name, email? }`: `id` for a suggestion, none for typed text. The host
decides what starting means (reuse a DM, make a group); this component holds no data.

## Keys

| Key                           | Does                                                                  |
| ----------------------------- | --------------------------------------------------------------------- |
| Typing                        | Suggestions whose name or email contains the text (case and accents folded) |
| ArrowDown / Up, Enter         | Highlight and add a suggestion (Combobox)                             |
| Enter on typed text           | Adds the top suggestion; with none, the text (an email if it looks like one) |
| Enter on an empty field       | Starts the chat (Google: Enter again starts); also Ctrl / Cmd + Enter |
| Backspace on an empty field   | Removes the last person                                               |
| Escape                        | Closes the list first, then the dialog                                |

Who was added or removed is said through a polite live region.

## Parts

`Modal position="adaptive"` (full screen with the Start chat bar below 600px, a 560px dialog with
Cancel / Start chat from 600px), input `Chip`s in a `<ul>` above the field, and `Combobox`
(`freeText`, `filter={false}`: the component filters, so the Combobox's own substring match does
not hide accent-folded matches). The field has `autofocus` (memory `focus-first-field-on-open`).

Checked in Chrome 2026-12-30 (dev route, `pnpm dev:chat`): "mu" finds Cami Muñoz; pick by arrows;
an email and a new name become chips; Backspace removes; Enter on empty starts ("(group)");
Escape order; 386px frame full screen with the bar. NOT checked: Safari / iOS, a screen reader.
Not built yet (plan): Ctrl / Cmd + Enter = a 1:1 with the HIGHLIGHTED person (now it starts with
everyone picked), avatars on the suggestion rows.
