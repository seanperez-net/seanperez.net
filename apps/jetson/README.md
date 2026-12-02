# apps/jetson

jetson.seanperez.net: the owner's pages for the Jetson AGX Xavier at home. Its own Worker, as apps/admin, behind
Cloudflare Access (the whole host). Today: the rover.

- `/rover/`: built like apps/web's Maps. The map fills the primary pane (MapLibre on OpenFreeMap, private: not the
  public Maps nodes layer); the Rover companion panel (supporting pane) has status (M3 list), the safe commands
  (Hold, Return home, Go to a point within the geofence) and the robot's messages; results in the snackbar.
- One poller (`src/rover/rover-context.ts`) reads `/rover/state/`; commands POST `/rover/command/`. Both go from this
  Worker to the Jetson's `bridge.py` (repo `rover`) through a Cloudflare Tunnel hostname that only accepts this
  Worker's Access service token; commands also carry the bridge's own key. No arming from here.
- The app bar's account menu shows the email in the Access token; Sign out is `/cdn-cgi/access/logout`.

```sh
pnpm dev:jetson       # http://localhost:5181 (Access skipped in dev); .dev.vars: ROVER_BRIDGE_URL=http://127.0.0.1:8100
pnpm build:jetson
pnpm deploy:jetson    # create the Access app for jetson.seanperez.net FIRST
```

Secrets (`wrangler secret put`, names in `.dev.vars.example`): ACCESS_TEAM_DOMAIN, ACCESS_POLICY_AUD,
ACCESS_ALLOWED_EMAIL, ROVER_BRIDGE_URL, ROVER_ACCESS_CLIENT_ID, ROVER_ACCESS_CLIENT_SECRET, ROVER_COMMAND_KEY.

## PWA (installable app)
- `public/manifest.json` (start `/map/`, shortcuts Map / Cameras / Drive), icons in `public/icons/`, head tags in
  `src/root.tsx` (manifest fetched with credentials, or Cloudflare Access would block installing). No og:/twitter:
  tags: nothing here is shared or indexed.
- `src/routes/service-worker.ts`: stores only `offline.html` and the icons, shows that page when a navigation fails.
  It never stores a page, loader or rover state (all `private, no-store`, all live). In `pnpm dev` Qwik serves a
  placeholder worker; test the real one from `dist/`.
- Icons: drawn by hand in `public/icons/icon*.svg` (the `smart_toy` glyph on the brand primary `#415f91`); the PNGs
  (192, 512, maskable 512, apple-touch 180) were rendered from them with `@resvg/resvg-wasm` (already in the
  monorepo for apps/web). Re-render them if the SVGs change.
