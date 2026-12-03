import {
  component$,
  useComputed$,
  noSerialize,
  useSignal,
  useTask$,
  useVisibleTask$,
  type NoSerialize,
  type ReadonlySignal,
  type Signal,
} from "@qwik.dev/core";
import { isBrowser } from "@qwik.dev/core/build";
import type { NodesMessage } from "../rover/nodes";
import { useRover } from "../rover/rover-context";
import type { GeoJSONSource } from "maplibre-gl";
import { Map as MapLibreMap, ScaleControl, setWorkerUrl } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import maplibreCss from "maplibre-gl/dist/maplibre-gl.css?inline";

/**
 * The rover's PRIVATE map (2026-12-02, owner: "private map"): the robot, its trail, home and the
 * bridge's geofence, on OpenFreeMap like apps/web's Maps (`components/map-view.tsx`: the same
 * styles, the self-hosted worker, the inline stylesheet, light / dark from the `dark` class).
 * Not the public Maps NODES layer: nothing here reaches apps/web. A slim copy rather than an
 * import because the Maps app lives inside apps/web, not in a package; move both onto a
 * `packages/maps` when a third map appears.
 *
 * `target` is the point a click picks for "Go to" (only while `pickable`); the page sends it.
 */

export interface RoverMapData {
  lat: number | null;
  lon: number | null;
  home: { lat: number; lon: number } | null;
  geofence_m: number;
  /** [lon, lat, speed] */
  track: [number, number, number][];
}

const STYLE_LIGHT = "https://tiles.openfreemap.org/styles/positron";
const STYLE_DARK = "https://tiles.openfreemap.org/styles/dark";

type Lnglat = [number, number];
type GeoJsonData = Extract<
  Parameters<GeoJSONSource["setData"]>[0],
  { type: "FeatureCollection" }
>;

const styleUrl = () =>
  document.documentElement.classList.contains("dark")
    ? STYLE_DARK
    : STYLE_LIGHT;

/** A theme token's current value (the UI library's `--color-*`, light or dark). */
const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
  "#415f91";

const points = (list: (Lnglat | null)[]): GeoJsonData => ({
  type: "FeatureCollection",
  features: list
    .filter((p): p is Lnglat => p !== null)
    .map((coordinates) => ({
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates },
    })),
});

/** The geofence: a 64-sided circle of `radius` metres around home. */
function circle(center: Lnglat, radius: number): GeoJsonData {
  const [lon, lat] = center;
  const dLat = (radius / 6371000) * (180 / Math.PI);
  const dLon = dLat / Math.cos((lat * Math.PI) / 180);
  const ring: Lnglat[] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    ring.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: [ring] },
      },
    ],
  };
}

function sync(
  map: MapLibreMap,
  data: RoverMapData | null,
  target: Lnglat | null,
) {
  const set = (id: string, value: GeoJsonData) =>
    (map.getSource(id) as GeoJSONSource | undefined)?.setData(value);
  const home: Lnglat | null = data?.home
    ? [data.home.lon, data.home.lat]
    : null;
  const robot: Lnglat | null =
    data?.lat != null && data.lon != null ? [data.lon, data.lat] : null;
  set("rover-fence", home ? circle(home, data!.geofence_m) : points([]));
  set("rover-track", {
    type: "FeatureCollection",
    features:
      data && data.track.length > 1
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: {
                type: "LineString",
                coordinates: data.track.map(([lon, lat]) => [lon, lat]),
              },
            },
          ]
        : [],
  });
  set("rover-home", points([home]));
  set("rover-target", points([target]));
  set("rover-robot", points([robot]));
}

/** A camera's view: a 60° wedge `len` metres long from `at`, facing `deg` (0 = north, clockwise). */
function wedge(at: Lnglat, deg: number, len = 12): Lnglat[] {
  const [lon, lat] = at;
  const k = Math.cos((lat * Math.PI) / 180);
  const pt = (a: number): Lnglat => {
    const r = (a * Math.PI) / 180;
    const d = (len / 6371000) * (180 / Math.PI);
    return [lon + (d * Math.sin(r)) / k, lat + d * Math.cos(r)];
  };
  const ring: Lnglat[] = [at];
  for (let a = deg - 30; a <= deg + 30; a += 10) ring.push(pt(a));
  ring.push(at);
  return ring;
}

/**
 * Every OTHER device (docs/devices-as-nodes.md): dots by kind with names, cameras as view cones (a
 * camera riding on a vehicle is only its cone: the vehicle's dot is already there), other vehicles'
 * trails. The followed vehicle is the big `rover-robot` dot with its own track.
 */
function syncNodes(
  map: MapLibreMap,
  msg: NodesMessage | null,
  followed: string | null,
  selected: string | null,
) {
  const set = (id: string, value: GeoJsonData) =>
    (map.getSource(id) as GeoJSONSource | undefined)?.setData(value);
  const list = msg?.nodes ?? [];
  const vehicles = new Set(
    list.filter((n) => n.status.type === "vehicle").map((n) => n.id),
  );
  set("nodes", {
    type: "FeatureCollection",
    features: list
      .filter(
        (n) =>
          n.lngLat &&
          n.id !== followed &&
          !(n.kind === "camera" && n.parent && vehicles.has(n.parent)),
      )
      .map((n) => ({
        type: "Feature",
        properties: {
          id: n.id,
          name: n.name,
          kind: n.kind,
          online: n.online,
          selected: n.id === selected,
        },
        geometry: { type: "Point", coordinates: n.lngLat! },
      })),
  });
  set("nodes-cones", {
    type: "FeatureCollection",
    features: list
      .filter((n) => n.kind === "camera" && n.lngLat && n.heading != null)
      .map((n) => ({
        type: "Feature",
        properties: { id: n.id, selected: n.id === selected },
        geometry: {
          type: "Polygon",
          coordinates: [wedge(n.lngLat!, n.heading!)],
        },
      })),
  });
  set("nodes-trails", {
    type: "FeatureCollection",
    features: Object.entries(msg?.trails ?? {})
      .filter(([id, t]) => id !== followed && t.length > 1)
      .map(([id, t]) => ({
        type: "Feature",
        properties: { id },
        geometry: { type: "LineString", coordinates: t },
      })),
  });
}

/** Layers for every other device, under the followed vehicle's own layers. */
function addNodeLayers(map: MapLibreMap) {
  for (const id of ["nodes", "nodes-cones", "nodes-trails"]) {
    if (!map.getSource(id))
      map.addSource(id, { type: "geojson", data: points([]) });
  }
  const primary = token("--color-primary");
  const secondary = token("--color-secondary");
  const tertiary = token("--color-tertiary");
  const outline = token("--color-outline");
  const surface = token("--color-surface");
  const onSurface = token("--color-on-surface");
  map.addLayer({
    id: "nodes-trails",
    type: "line",
    source: "nodes-trails",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": secondary, "line-width": 2, "line-opacity": 0.6 },
  });
  map.addLayer({
    id: "nodes-cones",
    type: "fill",
    source: "nodes-cones",
    paint: {
      "fill-color": tertiary,
      "fill-opacity": ["case", ["get", "selected"], 0.35, 0.18],
      "fill-outline-color": tertiary,
    },
  });
  map.addLayer({
    id: "nodes-dot",
    type: "circle",
    source: "nodes",
    paint: {
      "circle-radius": ["case", ["get", "selected"], 8, 6],
      "circle-color": [
        "case",
        ["!", ["get", "online"]],
        outline,
        [
          "match",
          ["get", "kind"],
          ["rover", "drone", "boat"],
          secondary,
          "camera",
          tertiary,
          outline,
        ],
      ],
      // QGroundControl: the picked device solid, the others faded.
      "circle-opacity": ["case", ["get", "selected"], 1, 0.55],
      "circle-stroke-opacity": ["case", ["get", "selected"], 1, 0.55],
      "circle-stroke-color": ["case", ["get", "selected"], primary, surface],
      "circle-stroke-width": ["case", ["get", "selected"], 3, 2],
    },
  });
  map.addLayer({
    id: "nodes-label",
    type: "symbol",
    source: "nodes",
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 12,
      "text-offset": [0, 1.3],
      "text-anchor": "top",
    },
    paint: {
      "text-color": onSurface,
      "text-halo-color": surface,
      "text-halo-width": 1.5,
    },
  });
}

/** Our sources and layers, added after every style load (a light / dark switch reloads it). */
function addLayers(map: MapLibreMap) {
  const empty = points([]);
  for (const id of [
    "rover-fence",
    "rover-track",
    "rover-home",
    "rover-target",
    "rover-robot",
  ]) {
    if (!map.getSource(id)) map.addSource(id, { type: "geojson", data: empty });
  }
  const primary = token("--color-primary");
  const surface = token("--color-surface");
  const outline = token("--color-outline");
  const tertiary = token("--color-tertiary");
  map.addLayer({
    id: "rover-fence-fill",
    type: "fill",
    source: "rover-fence",
    paint: { "fill-color": primary, "fill-opacity": 0.06 },
  });
  map.addLayer({
    id: "rover-fence-line",
    type: "line",
    source: "rover-fence",
    paint: {
      "line-color": outline,
      "line-width": 1.5,
      "line-dasharray": [3, 2],
    },
  });
  map.addLayer({
    id: "rover-track",
    type: "line",
    source: "rover-track",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": primary, "line-width": 2.5, "line-opacity": 0.8 },
  });
  map.addLayer({
    id: "rover-home",
    type: "circle",
    source: "rover-home",
    paint: {
      "circle-radius": 5,
      "circle-color": outline,
      "circle-stroke-color": surface,
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "rover-target",
    type: "circle",
    source: "rover-target",
    paint: {
      "circle-radius": 7,
      "circle-color": surface,
      "circle-stroke-color": tertiary,
      "circle-stroke-width": 3,
    },
  });
  map.addLayer({
    id: "rover-robot",
    type: "circle",
    source: "rover-robot",
    paint: {
      "circle-radius": 8,
      "circle-color": primary,
      "circle-stroke-color": surface,
      "circle-stroke-width": 2,
    },
  });
}

const styledDocuments = new WeakSet<Document>();

export const RoverMap = component$<{
  data: ReadonlySignal<RoverMapData | null>;
  target: Signal<Lnglat | null>;
  pickable: ReadonlySignal<boolean>;
  /** Draw every other device and let a click pick one (the live map); off for a log's track. */
  devices?: boolean;
}>(({ data, target, pickable, devices = false }) => {
  const { nodes, selected, vehicle, feed } = useRover();
  const followed = useComputed$(() =>
    feed.value.kind === "ok" ? feed.value.state.id : null,
  );
  const mount = useSignal<HTMLElement>();
  const mapRef = useSignal<NoSerialize<MapLibreMap>>();

  // VISIBLE-TASK AUDIT 2026-12-02: KEEP — MapLibre needs the element and WebGL, browser only, gated on view (as map-view.tsx)
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ cleanup }) => {
    const container = mount.value;
    if (!container) return;
    setWorkerUrl(maplibreWorkerUrl);
    const doc = container.ownerDocument;
    if (!styledDocuments.has(doc)) {
      styledDocuments.add(doc);
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(maplibreCss);
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
    }
    const home = data.value?.home;
    let current = styleUrl();
    const map = new MapLibreMap({
      container,
      style: current,
      center: home ? [home.lon, home.lat] : [0, 20],
      zoom: home ? 18 : 1,
      // The style credits OpenFreeMap / OpenMapTiles / OpenStreetMap itself (licence requirement).
      attributionControl: {},
    });
    map.addControl(new ScaleControl({}), "bottom-right");
    map.on("style.load", () => {
      if (devices) addNodeLayers(map);
      addLayers(map);
      sync(map, data.value, target.value);
      if (devices) syncNodes(map, nodes.value, followed.value, selected.value);
    });
    const pickLayers = ["nodes-dot", "nodes-cones", "rover-robot"];
    map.on("click", (e) => {
      if (pickable.value) {
        target.value = [e.lngLat.lng, e.lngLat.lat];
        return;
      }
      if (!devices) return;
      // A device under the click: select it; a vehicle also becomes the followed one.
      const hit = map.queryRenderedFeatures(e.point, { layers: pickLayers })[0];
      if (!hit) return;
      const id =
        hit.layer.id === "rover-robot"
          ? followed.value
          : (hit.properties.id as string);
      if (!id) return;
      selected.value = id;
      const node = nodes.value?.nodes.find((n) => n.id === id);
      if (node?.status.type === "vehicle") vehicle.value = id;
    });
    if (devices)
      for (const layer of pickLayers) {
        map.on("mouseenter", layer, () => {
          if (!pickable.value) map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layer, () => {
          map.getCanvas().style.cursor = "";
        });
      }
    // Light / dark: the UI library's theme toggles the `dark` class on <html>.
    const observer = new MutationObserver(() => {
      const next = styleUrl();
      if (next === current) return;
      current = next;
      map.setStyle(next);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    // MapLibre sizes its canvas when made; the card settles after that (fonts, the status row),
    // so follow the container's size (else a strip of the container shows beside the canvas).
    const resize = new ResizeObserver(() => map.resize());
    resize.observe(container);
    mapRef.value = noSerialize(map);
    cleanup(() => {
      resize.disconnect();
      observer.disconnect();
      map.remove();
    });
  });

  // New data or a new target: redraw; the first time home is known, centre on it.
  const centred = useSignal(false);
  useTask$(({ track }) => {
    const d = track(() => data.value);
    const t = track(() => target.value);
    const map = track(() => mapRef.value);
    if (!isBrowser || !map) return;
    if (!centred.value && d?.home) {
      centred.value = true;
      map.jumpTo({ center: [d.home.lon, d.home.lat], zoom: 18 });
    }
    // Our sources exist once a style has loaded (`style.load` adds them and syncs then).
    if (map.getSource("rover-robot")) sync(map, d, t);
  });

  // Every other device, on each poll / selection.
  useTask$(({ track }) => {
    const msg = track(() => nodes.value);
    const f = track(() => followed.value);
    const sel = track(() => selected.value);
    const map = track(() => mapRef.value);
    if (!isBrowser || !map || !devices || !map.getSource("nodes")) return;
    syncNodes(map, msg, f, sel);
  });

  // Two elements: MapLibre owns `mount` (it adds its own classes and children, so Qwik must never
  // re-render that element: a reactive `class` there wiped `maplibregl-map` and the canvas lost
  // its positioned parent); the wrapper carries what changes (the crosshair while picking).
  return (
    <div
      class={["size-full", pickable.value ? "cursor-crosshair" : ""]}
      role="region"
      aria-label={
        devices
          ? "Map: every device; the followed vehicle with its trail, home and geofence"
          : "Map: a track"
      }
    >
      <div ref={mount} class="bg-surface-container size-full" />
    </div>
  );
});
