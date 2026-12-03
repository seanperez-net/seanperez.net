# Workspace layout: view, bottom panel, side pane (2026-12-02)

Owner: "similar to how it is in VS Code: rail, drawer, files (camera or map) in the main pane, the bottom one with my
terminal; when it's down the messages pop up like chat; also on smaller screens; not a dialog / top-layer sheet
unless it needs to be". Then: "the chat could be a sub pane also, that's how it is in VS Code".

## The map to VS Code
| VS Code                     | Jetson                                                                    |
| --------------------------- | ------------------------------------------------------------------------- |
| Activity bar + side bar     | `Layout.Rail` + drawer (Map, Cameras, Drive; later the camera list)       |
| Editor (a file)             | the primary pane's VIEW: map, one camera, drive (bleed, `PaneHeader`)     |
| Panel (Output, Terminal)    | bottom PANEL: Messages (robot STATUSTEXT), Terminal (not connected yet)   |
| Secondary side bar (Chat)   | `Layout.SupportingPane` companions: Rover, Chat, Map / Camera             |
| Notification toasts         | pop-up at the view's top end for an unseen robot message                  |

## Decision and why (compared 2026-12-02)
Sources: M3 bottom / side sheets and panes (m3.material.io, Android adaptive docs), VS Code "Custom layout",
WebKit / MDN on iOS Safari, our `packages/ui` notes (layout.md, sheet.md, global.css, messages-window.md),
e-store as quoted there (the e-store and cloudflare-os repos are private; not read).
1. **In flow, inside the primary pane** (`components/workspace.tsx`), the bleed pane's ONE body split into rows. Not
   the library `Sheet` (a top-layer popover fixed to the WINDOW's bottom: it would cover the drive pad) and not a
   modal. Precedents: `Layout.ListDetail` splits a pane; e-store's chat splits one pane with a border; M3's
   *standard* bottom sheet coexists with content (no scrim); VS Code's panel takes space from the editor.
   Full screen targets the scaffold, so the panel stays in full screen. Top layer is kept for transient things
   only (menus, snackbars); our pop-up is in the pane, so it also shows in full screen.
2. **Sizes `bar` / `open` (40%) / `max`** with chevrons (VS Code), not a drag: M3 requires a single-pointer
   alternative to dragging sheet heights. A drag handle can come later (M3 pane resizing: temporary).
3. **State in the root layout** (`rover/panel-context.ts`): survives page changes (tested: Chat lines and the tab
   kept from Drive to Map by a rail click).
4. **Chat in the side pane** (VS Code's chat is the secondary side bar). The pane scrolls as a whole, so the
   composer is `sticky` at its bottom on `--field-bg`. Below 840px the side pane is the library's modal side sheet.
5. **Phones**: the panel's tab row pads to `--safe-tap-bottom` (see "Phones, iOS Safari, PWA" below); the drive pad is
   above the panel, so it never sits in Safari's bottom tap dead zone. iPhone Safari has no element full screen:
   there, the installed PWA (standalone, no browser bars) IS the full-screen mode.

## Not done / open
- Terminal backend (needs the owner's go-ahead on the shape): a PTY bridge on the Jetson (e.g. `ttyd`, or node-pty
  + WebSocket) on 127.0.0.1 only, reached through the tunnel on its own hostname with its OWN Access policy (owner
  only, short session), the Worker relaying the WebSocket with the same Origin / service-token checks as
  `/rover/command/`, as a non-root user, ideally in a container with only /data/work mounted, every session
  logged. xterm.js in the Terminal tab (protocol as Cloudflare Sandbox's xterm addon: binary data, JSON resize,
  reconnect with replay). Cloudflare's Sandbox SDK terminal runs in a Cloudflare container, NOT on the Jetson.
- Code editor tab: CodeMirror 6 (light) rather than Monaco; nothing in e-store to reuse that we can see.
- Chat: scroll to the newest line; the assistant seam (Claude on the Jetson) needs an API key decision.
- Not proved on a real phone (iOS keyboard over the chat composer: `visualViewport`), nor the Cameras grid page
  (it has no panel yet: it is a scrolling, non-bleed pane).
- For the Mac (shared library): port the split as a `Layout` part once proved here; layout.md:487-489 still says
  full screen targets `<main>` (it is the scaffold since 2026-12-01); layout.tsx:488 says `popover="auto"` (it is
  `manual`); M3 puts the compact supporting pane BELOW the focus pane (ours is a side sheet, "NOT PROOFED").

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
