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
5. **Phones**: the panel's tab row pads to `--safe-tap-bottom` (see the iOS notes in `CLAUDE.md`); the drive pad is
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
