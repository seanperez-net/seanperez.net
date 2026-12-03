# BlueOS vs jetson.seanperez.net (audit, 2026-12-02)

BlueOS (Blue Robotics) is a web UI on a vehicle's companion computer next to ArduPilot: the same job as this
dashboard + the `rover` repo. Source: blueos.cloud/docs/latest/usage/overview and /advanced. It is a core Docker
container (services as tmux sessions) plus extensions (more containers) from a store.

"Admin" and "packages" here are something else: `apps/admin` is seanperez.net's site admin (accounts, messages,
profile); `packages/*` (ui, chat, server, db, lab) are code libraries. Neither manages the Jetson.

## Have (or equivalent)
| BlueOS | Ours |
|---|---|
| Header status (heartbeat, GPS, battery) | Rover companion panel (connection, mode, home, speed, battery, GPS) |
| Video Streams (WebRTC, RTSP) | MediaMTX + WHEP camera pages, Drive |
| MAVLink routing (MAVLinkRouter) | mavlink-router + bridge.py |
| Notifications | Messages tab + pop-ups (STATUSTEXT) |
| SITL | ArduPilot SITL in compose |
| Safe Mode (confirm when armed) | Stronger: the web never arms, dead-man on Drive, chat never commands |
| Map / control station (their "Cockpit" app) | Map, Drive, commands (Hold, Return home) |

## Missing, worth adding (in order)
1. **System info widgets** (DONE 2026-12-02, `/system/`): CPU, memory, disk, temperature, power mode, throttling. Matters here: no heatsink yet
   (`tegrastats` / jetson-stats on the Jetson, a small read-only endpoint, header or Rover panel chips).
2. **Services / containers** (read-only list DONE, on `/system/`): list the compose services with status, logs and restart (Portainer-like, read-mostly).
3. **Log Browser** (DONE 2026-12-03, `/logs/`): ArduPilot `.bin` logs list, download, plot (we have `plot_track.py`; already a pending item).
4. **MAVLink Inspector**: live message list (bridge already sees them); good for debugging.
5. **Terminal**: BlueOS uses ttyd (web tmux). Still the owner's decision: full shell vs a container.
6. **Parameters**: view (read-only first); editing changes the vehicle, so owner sign-off.
7. **Power**: restart the rover stack; reboot the Jetson (confirm, owner only).

## Skip (not for this machine / real-vehicle setup to do with the owner)
Wi-Fi / hotspot (no Wi-Fi card), wired network config (risky remotely), firmware flashing and Version Chooser,
vehicle calibration / PWM outputs / motor tests (real vehicle, QGC), Ping sonar, NMEA injector, serial bridges,
extension store, Bag Editor, network speed test.

## Portainer / Proxmox / Cockpit / CasaOS
- **Portainer**: a Docker web UI (containers, logs, restart, compose stacks), arm64. Fits, since everything here is
  Docker Compose; it covers item 2 without building it. Caveat: it holds the Docker socket = root on the Jetson,
  so only behind Access, never public.
- **Proxmox**: a hypervisor OS for x86 servers; it would replace JetPack and the Connect Tech BSP. No.
- **Cockpit** (Red Hat): Linux admin page (terminal, logs, services, graphs). Covers items 1 and 5 for the host.
- **CasaOS**: home-server web desktop with widgets and a Docker app store. Overlaps Portainer; takes port 80.
- Recommendation: build items 1, 3, 4 into the dashboard (rover-specific, our UI); for item 2 either a small
  read-only Services page or Portainer behind Access; don't install Proxmox or CasaOS.
