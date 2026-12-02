import {
  component$,
  noSerialize,
  useSignal,
  useTask$,
  useVisibleTask$,
  type NoSerialize,
  type ReadonlySignal,
  type Signal,
} from "@qwik.dev/core";
import { isBrowser } from "@qwik.dev/core/build";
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
}>(({ data, target, pickable }) => {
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
      addLayers(map);
      sync(map, data.value, target.value);
    });
    map.on("click", (e) => {
      if (pickable.value) target.value = [e.lngLat.lng, e.lngLat.lat];
    });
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

  // Two elements: MapLibre owns `mount` (it adds its own classes and children, so Qwik must never
  // re-render that element: a reactive `class` there wiped `maplibregl-map` and the canvas lost
  // its positioned parent); the wrapper carries what changes (the crosshair while picking).
  return (
    <div
      class={["size-full", pickable.value ? "cursor-crosshair" : ""]}
      role="region"
      aria-label="Rover map: the robot, its trail, home and the geofence"
    >
      <div ref={mount} class="bg-surface-container size-full" />
    </div>
  );
});
