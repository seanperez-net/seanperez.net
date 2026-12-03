# Layout: a bottom pane (planned), chat in the side pane

## 2026-12-03: the in-pane bottom panel was REMOVED
The first try (2026-12-02, `components/workspace.tsx`) split the primary pane into the view + a tabbed panel
(Messages / Terminal) with a border between. The owner rejected it: "it's its own pane, not a pane in a pane,
completely independent; it looks stupid". Removed; the robot's messages are back in the Rover companion
(newest first). Lesson: in VS Code the Panel is its OWN workbench part beside the editor, with its own frame.

## Research (2026-12-03)
- **M3 / Compose adaptive** (developer.android.com canonical layouts; `PaneScaffoldDirective`:
  `maxVerticalPartitions`, `verticalPartitionSpacerSize`; `AdaptStrategy.Reflow(reflowUnder)`; adaptive 1.2.0):
  a pane BELOW another pane is a real M3 concept (a vertical partition with its own spacer, 24dp like the
  horizontal one), and compact windows put supporting content "below the main content or inside a bottom sheet".
  M3 has no VS Code-style "bottom panel next to a side pane"; that is our (legitimate) extension.
  Resizing: Compose `PaneExpansionState` / drag handle in the spacer.
- **VS Code** (code.visualstudio.com/docs/configure/custom-layout): the Panel is a separate region below the editor
  (or left / right / top). Alignment center (default: under the editor only), justify (full width), left / right.
  Its own sash; title row = tabs on the left, actions (maximize, close) on the right; close hides the region.
- **Others**: Google Cloud Shell opens as a frame at the console's bottom; JupyterLab has a "down area" peer of
  the main area. Neither defines phone behavior.
- **Our library** (`packages/ui` `tokens/layout/layout.css`): one scaffold grid, columns
  `rail | nav | margin | body-col | margin | spacer | support | trail`, rows `bar | body | bottom` (bottom = margin or
  `Layout.Footer`). No third pane, no vertical split, no resize handle.

## Recommendation (needs `packages/ui`, so a Mac change)
A real third region `Layout.BottomPane`, a SIBLING of `Layout.Pane` in the scaffold grid (never inside it):
- **>= 840px**: rows `main | 24px spacer | bottom pane` in the body column (VS Code "center"); the supporting pane
  keeps its full height (rover status, camera). Own surface, 28px corners, its own header: tabs (Messages,
  Terminal) on the left; collapse (header only), maximize (main track to 0) and close on the right. A drag handle
  in the 24px spacer (`role="separator"`, arrow keys) with chevrons as the single-pointer alternative.
- **600-839px**: the same stack in the body column (the supporting pane is a side sheet there).
- **< 600px**: no third partition: a bottom sheet (peek = the tab header; tap or drag to open), top corners 28px,
  padded by `--safe-tap-bottom` for Safari's toolbar.
- Full screen (targets the scaffold) keeps it, as it keeps the supporting pane.
- API sketch: `Layout.BottomPane` (tabs, `bind:activeTab`, `bind:state` open | collapsed | maximized | hidden,
  `bind:size`, `align` center | justify), `Layout.PanelToggle`; rows `panel-spacer` / `panel` in layout.css, 0 unless
  the scaffold `:has([data-layout-bottom])`; tokens `--layout-panel-default` (~280px), `--layout-panel-min`.
Nothing is built until the owner sees and agrees on this.

Open: the Terminal tab's backend (owner's call: a PTY on 127.0.0.1 such as ttyd, behind its own Access policy,
non-root, ideally a container with only /data/work; xterm.js in the page). For the Mac: layout.md still says full
screen targets `<main>` (it is the scaffold); layout.tsx says `popover="auto"` (it is `manual`).

## Chat (redesign, 2026-12-02)
Owner: the small chat in the side pane "looks bad"; do it like the Claude side panel in Chrome, Claude Code in VS Code
and Gemini's side panel: "/" commands, "+", options, and a way to change the chat room or the person, as in the
Messages / Contacts apps. Built in `src/components/chat/` (port candidate for `@seanperez/chat`: its
`MessageComposer` has no slots, menus or commands; the library's Menu / Combobox only anchor to their own trigger):
- Title row (`header-actions` slot of the supporting pane): More (New chat, history and settings coming).
- Target switcher at the top (avatar, name, caret): a menu grouped by kind (Devices, Assistants; People / Rooms
  from Contacts later), one conversation per target (`panel.chat[targetId]`). Jetson assistant listed, not set up.
- Empty state: what to ask + M3 suggestion chips. Then `MessageList` bubbles.
- Composer (`chat-composer.tsx`): a rounded `surface-container-high` field (Gemini's pill, Claude Code's prompt
  box), toolbar under the text: "+" menu (insert the rover's position; camera snapshot and files coming), "/"
  button, Send (filled). "/" opens the command list above the field: WAI-ARIA APG combobox (focus stays in the
  textarea, `aria-activedescendant`, Up / Down, Enter or Tab, Escape). Commands are read-only.
- Pinned to the pane's bottom (a full-height grid; sticky once the thread overflows).
Sources: code.claude.com/docs/en/vs-code; support.claude.com "Get started with Claude in Chrome"; support.google.com
Gemini in Chrome (16283624); code.visualstudio.com Copilot Chat context; w3.org APG combobox; M3 chips.
Not done: "@" mentions, history, settings, streaming replies (the assistant), Esc to stop a reply.

Bottom panel: kept as is (owner, 2026-12-02: "fine for now"). To look at: M3 standard bottom sheet styling
(`surface-container-low`, 28dp top corners, level 1, optional 32x4dp drag handle) instead of a plain border, and
minimized pop-ups docking in the margin (Gmail: title-bar pills at the bottom end, side by side). No M3 rule found.

## Phones, iOS Safari, PWA (rules for every page here; keep in step with the Mac's QWIK-DEFAULTS.md)
- Never place a tappable control by `env(safe-area-inset-bottom)` alone: in a Safari TAB the browser's bottom
  toolbar takes taps near the bottom edge (WebKit 194235, "expected behavior") and the inset reads 0 while it is
  minimized. Use the library's `--safe-tap-bottom` (packages/ui `global.css`: inset, or >= 40px for a coarse
  pointer in `display-mode: browser`; measured on the owner's iPhone 2026-11-30). Use `--safe-*`, never `env()`.
- No `position: fixed` bottom bars: the scaffold is a `100dvh` grid that does not scroll; bottom UI is a grid row
  (fixed bars jump on iOS 15+ and iOS 26's floating tab bar; WebKit 297779).
- iPhone Safari has no element full screen (the library hides the button); the installed PWA is the full screen.
- The iOS keyboard does not resize `dvh`; keep an input above it with `visualViewport` (Safari ignores the
  `interactive-widget` viewport key). The chat composer scrolls itself back into view on a visualViewport
  resize (not yet checked on a real iPhone).
- Installed PWA: no toolbar, but the home indicator is `--safe-bottom`. The manifest link needs
  `crossOrigin="use-credentials"` or Access blocks install. Every page is `private, no-store`: the service worker
  stores only the offline page and icons, never rover state.
