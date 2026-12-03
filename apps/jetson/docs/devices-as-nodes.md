# Devices as nodes (plan, 2026-12-03)

Owner: "the map can have many rovers or drones or sensors etc which are devices, similar to how they are called in
e-store or in seanperez.net ... like nodes, like Node-RED" and "n8n is the one that's like Node-RED now, but we want
it like Qwik". So: one node model across seanperez.net, built in our own stack (Qwik, packages/ui, Cloudflare),
borrowing ideas, not running n8n / Node-RED.

## What already exists (apps/web, read 2026-12-03)
- `MapNode` (`apps/web/src/components/map-nodes.ts:79-105`): `id, name, kind, lngLat, heading, speed, altitude?,
  battery, online, rssi?, snr?, status?: MachineStatus, ts, program`. Kinds (`:21-33`): gateway, sensor, wifi,
  truck, drone, boat, printer, printer3d, cnc, phone, computer; `NODE_KINDS` gives label, icon, group (map colour,
  trails). Per-kind detail is the tagged union `MachineStatus` (printer / printer3d / cnc).
- Wire: `node-schema.ts` (valibot; ids `^[a-z0-9][a-z0-9._-]*$`), `NodesMessage {v:1, type:"nodes", at, nodes[],
  trails?}` (full snapshot each time).
- Hub: `NodeHub` Durable Object (`nodes/node-hub.server.ts`): ingest by POST with one shared token, live to browsers
  over hibernating WebSockets, 50 nodes, trails. ALL nodes are public (Maps).
- Map: `map-view.tsx` draws nodes (circle per group, heading arrow, trails, labels), panel `map-nodes-panel.tsx`
  ("Devices" in the UI: node = code name, device = user-facing name). `/devices/` lists them.
- No commands, no per-node auth, no parent/child, no camera or rover kind. Plan doc (PLAN.md) is on the Mac only.

## Ideas worth borrowing (research 2026-12-03)
- Home Assistant: a device names the hub it connects through (`via_device`) -> our `parent` (rover -> Jetson,
  camera -> rover). A device's readings are separate values (battery, GPS fix, mode).
- ThingsBoard: devices on a map; slow attributes apart from fast telemetry.
- MAVLink: each vehicle is a system (`sysid`, unique on the link; every SITL / vehicle needs its own
  `SYSID_THISMAV`), its parts are components (`compid`: autopilot, camera, gimbal). Type from HEARTBEAT `MAV_TYPE`.
  QGroundControl: every vehicle on the map with its id, one "active" vehicle, the rest faded.
- n8n (most popular "new Node-RED"): workflows of nodes started by a trigger, data passed along wires. Later, as a
  Qwik flow editor ("battery low -> message me -> return home"); not now. Node-RED 5 / FlowFuse: not used.
- Not copied: ROS's meaning of "node" (a process), rule chains, digital-twin policies.

## Status
Steps 1-3 DONE 2026-12-03 (bridge `b9e396b`, dashboard `c8f72a2`), tested with the one simulated rover + its
camera + the Jetson. Open: the Devices panel puts a vehicle's commands below the fold on short screens (1024x768);
the Jetson has no position of its own (`host.at` in devices.yaml); a second simulated vehicle (step 4) to prove
"many" on the map.

## Live data (2026-12-03, owner: "do we need all this every second ... the Worker")
Polling (2 requests / s per open tab) would have been ~7,200 Worker requests an hour once online (free plan: 100,000 a
day). Now ONE WebSocket per open page (`/rover/live` -> Worker, Access + Origin checked -> tunnel -> bridge
`/api/live`): one Worker request per connection; the bridge sends only changes (timestamps ignored, jitter rounded:
heading 1°, position ~0.1 m), the Jetson's health every 10 s, an alert above `ROVER_TEMP_WARN_C` (75 °C), a protocol
ping every 15 s (no pong for 35 s = the page is gone). Measured: parked ~2.5 KB / 20 s; driving ~3 KB/s. Later, for
several viewers or the public map: a Durable Object hub as apps/web's `NodeHub` (hibernation; incoming 20:1 billing).

## The plan
1. **Same shape as apps/web.** The rover side speaks `NodesMessage` / `MapNode`, extended (in the copy here, then in
   a shared `packages/nodes` on the Mac) with: kinds `rover`, `camera`, `host` (the Jetson); `parent?: id`;
   status members `vehicle {armed, mode, gps_fix, sats, home, geofence_m}`, `camera {facing_deg, sees}`,
   `host {cpu_pct, gpu_pct, temp_c}`; `capabilities?: ("hold" | "rtl" | "goto" | "drive" | "video")[]`.
2. **Bridge**: `GET /api/nodes` builds every node from `devices.yaml` (vehicles by `sysid`, cameras, the Jetson) +
   live MAVLink; per-vehicle state `/api/state/<id>`; commands take a target id. One bridge, many vehicles.
3. **Dashboard**: the map draws all nodes (rover dot + heading + trail, camera pins with view cones, the Jetson);
   clicking one selects it; the Rover companion becomes "Device" for the selected node; Drive / commands act on the
   selected vehicle. Private: these never go to apps/web's public hub.
4. **Shared later (Mac)**: `packages/nodes` (types, schema, kinds) and `packages/maps` (the node layers) so apps/web
   and apps/jetson draw nodes the same way; then a second simulated rover (sysid 2) to prove "many".
5. **Flows later**: a Qwik node-graph editor in packages/ui, n8n-style triggers -> actions, run on the Jetson.
