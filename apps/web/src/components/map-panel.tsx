import { $, component$, useContext, useSignal, useTask$ } from "@qwik.dev/core";
import {
  Button,
  Card,
  ColorPicker,
  Files,
  Icon,
  IconButton,
  List,
  Menu,
  Search,
  Switch,
  ToggleGroup,
  useSnackbar,
} from "@seanperez/ui";
import type { IconName, LayoutCompanion } from "@seanperez/ui";
import { LOCATE_TEXT, locateOnce } from "./locate";
import { NODE_KINDS, nodeStop } from "./map-nodes";
import type { MapNode } from "./map-nodes";
import { NodesPanel } from "./map-nodes-panel";
import { formatDistance, formatDuration, serviceError } from "./map-services";
import type { MapPlace } from "./map-services";
import { resultLabel, showPlace, usePlaceSearch } from "./map-search";
import {
  mapsCompanionContextId,
  mapsContextId,
  mapsSupportContextId,
} from "./map-state";
import type { MapStyle } from "./map-state";
import {
  STYLE_GROUPS,
  applyOverrides,
  readOverrides,
  themeOverrides,
} from "./map-style-groups";
import type { StyleGroupId, StyleSpecification } from "./map-style-groups";
import type { TravelMode } from "./map-url";

/**
 * The Maps app's side panels (owner, 2026-11-24: "a playground sort of thing for the map"):
 * Search, Directions and Style, each its OWN companion (a companion-rail button that switches the
 * supporting pane's content; below 600px the compact sheet's companion tabs). Owner, 2026-11-24:
 * "you can add more rail items to change the sub pane so you dont need to jam everything in one
 * pane" (a first build had them as tabs in one "Map" panel). Library components through their
 * props only (no `class=` on them).
 *
 * The map search stays in its panel (owner, 2026-11-24): the top app bar's search is to be the
 * site-wide one. e-store's maps app puts its search in an overlay app bar instead.
 */

/** The Maps companions, in the companion rail's order (plain data, `LayoutCompanion`). */
export const MAPS_COMPANIONS = [
  // "Search" (owner, 2026-11-24; was "Places"), with the map-search icon: the app bar's
  // `search` is kept for the site-wide search.
  { id: "search", label: "Search", icon: "map_search" },
  { id: "directions", label: "Directions", icon: "directions" },
  { id: "style", label: "Style", icon: "palette" },
  // Nodes (owner, 2026-11-24): devices on the map, LoRa / Wi-Fi / GPS trackers / drones.
  { id: "nodes", label: "Devices", icon: "sensors" },
] as const satisfies readonly LayoutCompanion[];

export type MapsCompanionId = (typeof MAPS_COMPANIONS)[number]["id"];

/** Whether a companion id is one of the Maps panels. */
export const isMapsCompanion = (
  id: string | null | undefined,
): id is MapsCompanionId => MAPS_COMPANIONS.some((c) => c.id === id);

const STYLES: { value: MapStyle; label: string }[] = [
  { value: "site", label: "Follow site" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const MODES: { value: TravelMode; label: string; icon: IconName }[] = [
  { value: "car", label: "Drive", icon: "directions_car" },
  { value: "bike", label: "Bike", icon: "directions_bike" },
  { value: "foot", label: "Walk", icon: "directions_walk" },
];

/**
 * The Search companion (owner, 2026-11-24: "put search as the thing instead of places there";
 * it was "Places"). The map's own search: our library `Search`, docked, results under it, then
 * the chosen place's card (Clear, Directions). It stays in the Maps app's panel: the top app
 * bar's search is to be the SITE's search (owner, 2026-11-24, designed separately). Its icon is
 * `map_search`, so it is not mistaken for that one.
 */
const SearchPanel = component$(() => {
  const state = useContext(mapsContextId);
  const companion = useContext(mapsCompanionContextId);
  // Kept in MapsState across companion switches (forms audit 2026-11-24, decision 2).
  const { query, results, status } = usePlaceSearch(true);

  const directionsTo = $(() => {
    const place = state.place;
    if (!place) return;
    state.to = { label: place.name, lngLat: place.lngLat };
    companion.value = "directions";
  });
  const clear = $(() => {
    state.place = null;
    state.query = "";
  });

  return (
    // Spacing between the panel's parts (placement only; no library component is restyled).
    <div class="grid gap-4">
      <Search.Root layout="docked" bind:query={query} aria-label="Map search">
        <Search.Bar size="compact" placeholder="Search the map" />
        <Search.View placeholder="Search the map" resultsLabel="Places">
          {results.value.map((place) => (
            <Search.Item
              key={place.id}
              label={resultLabel(place)}
              icon="location_on"
              onClick$={() => showPlace(state, place)}
            />
          ))}
        </Search.View>
      </Search.Root>
      <p role="status" class="text-body-small text-on-surface-variant">
        {status.value}
      </p>
      {state.place && (
        <Card.Root variant="filled">
          <Card.Header>
            <Card.Title>{state.place.name}</Card.Title>
            {state.place.detail && (
              <Card.Description>{state.place.detail}</Card.Description>
            )}
          </Card.Header>
          <Card.Footer>
            <Button look="text" label="Clear" onClick$={clear} />
            <Button
              look="filled"
              label="Directions"
              leadingIcon="directions"
              onClick$={directionsTo}
            />
          </Card.Footer>
        </Card.Root>
      )}
      <ServicesNotice />
    </div>
  );
});

/**
 * What leaves the browser in Maps (Maps audit 2026-12-02, all three reviewers): shown under
 * Search and Directions alike, and it names what a stop sends.
 */
const ServicesNotice = component$(() => (
  <p class="text-body-small text-on-surface-variant">
    Search, routes and the map come from free public services: Photon by komoot
    (what you type and the map's rough area), FOSSGIS's OSRM servers (your
    stops' exact points, including your location or a device's position) and
    OpenFreeMap (the map tiles you view). They are used under their fair-use
    terms.
  </p>
));

const DirectionsTab = component$(() => {
  const state = useContext(mapsContextId);
  const support = useContext(mapsSupportContextId);
  const { showSnackbar$, closeSnackbar$ } = useSnackbar();
  const { query, results, status } = usePlaceSearch();
  const locateStatus = useSignal("");
  // ToggleGroup's `value` is a seed, read once: the map view applies a link's `?mode=` after
  // this panel rendered, so the group binds a signal that follows the store (2026-12-02).
  const mode = useSignal(state.mode);
  useTask$(({ track }) => {
    mode.value = track(() => state.mode);
  });

  // "Choose on map" (Maps audit 2026-12-02, all three reviewers): below 600px the panel
  // fills the page over the map, so a pick closes it and says what to do in a snackbar
  // (with Cancel). The map view ends the pick (`MapView`): this panel unmounts with the sheet.
  const togglePick = $(async (which: "from" | "to", label: string) => {
    if (state.pick === which) {
      state.pick = null;
      return;
    }
    state.pick = which;
    if (!matchMedia("(max-width: 599.98px)").matches) return;
    state.pickReopen = support.value;
    support.value = false;
    if (state.pickHint !== null) void closeSnackbar$(state.pickHint);
    state.pickHint = await showSnackbar$({
      message: `Tap the map to set the ${label.toLowerCase()}`,
      action: "Cancel",
      duration: 0,
      onAction$: $(() => {
        state.pick = null;
      }),
    });
  });

  // Start from my location (owner, 2026-11-24: "use the geo location api"): one position, only
  // on this press (`locate.ts`). Named "Your location" (Google Maps' wording) without a reverse
  // lookup: the stop needs the point, not its name, and that saves a Photon request.
  const fromHere = $(async () => {
    locateStatus.value = LOCATE_TEXT.locating;
    try {
      const lngLat = await locateOnce();
      // Kept out of the address bar (owner, 2026-12-02): a copied link never shares it.
      state.from = { label: "Your location", lngLat, private: true };
      locateStatus.value = "";
    } catch (error) {
      locateStatus.value =
        error instanceof Error ? error.message : LOCATE_TEXT.unavailable;
    }
  });

  // A search result or a device fills the empty stop (start first), else replaces the
  // destination.
  const addStop = $((place: MapPlace) => {
    const stop = { label: place.name, lngLat: place.lngLat };
    if (!state.from) state.from = stop;
    else state.to = stop;
  });
  const addDevice = $((node: MapNode) => {
    const stop = nodeStop(node);
    if (!state.from) state.from = stop;
    else state.to = stop;
  });
  // The devices that match the stop search (name or kind), all of them before typing.
  const devices = (q: string) => {
    const needle = q.trim().toLowerCase();
    return state.nodes.filter(
      (n) =>
        !needle ||
        n.name.toLowerCase().includes(needle) ||
        NODE_KINDS[n.kind].label.toLowerCase().includes(needle),
    );
  };
  const swap = $(() => {
    const from = state.from;
    state.from = state.to;
    state.to = from;
  });

  const stops = [
    { which: "from", label: "Start", icon: "trip_origin" },
    { which: "to", label: "Destination", icon: "location_on" },
  ] as const;

  return (
    // Spacing between the panel's parts (placement only; no library component is restyled).
    <div class="grid gap-4">
      <ToggleGroup.Root
        bind:value={mode}
        onValueChange$={(value) => (state.mode = value as TravelMode)}
        aria-label="Travel mode"
      >
        {MODES.map((m) => (
          <ToggleGroup.Item
            key={m.value}
            value={m.value}
            icon={m.icon}
            label={m.label}
          />
        ))}
      </ToggleGroup.Root>
      <List.Root aria-label="Stops">
        {stops.map((s) => (
          <List.Item
            key={s.which}
            overline={s.label}
            headline={state[s.which]?.label ?? "Not set"}
            startIcon={s.icon}
            // One icon and a menu (owner, 2026-12-02, Maps audit: three icons cut the stop's
            // name at 320px). M3 multi-action rows: the supplementary actions trail.
            end={
              <>
                <IconButton
                  icon="pin_drop"
                  label={
                    state.pick === s.which
                      ? "Click the map to place it"
                      : `Choose ${s.label.toLowerCase()} on the map`
                  }
                  onClick$={() => togglePick(s.which, s.label)}
                />
                <Menu.Root>
                  <Menu.Trigger
                    look="icon"
                    aria-label={`More options for ${s.label.toLowerCase()}`}
                  >
                    <Icon name="more_vert" />
                  </Menu.Trigger>
                  <Menu.Content align="end">
                    {s.which === "from" && (
                      <Menu.Item onClick$={fromHere}>
                        Use your location
                      </Menu.Item>
                    )}
                    <Menu.Item
                      disabled={!state[s.which]}
                      onClick$={() => (state[s.which] = null)}
                    >
                      {`Clear ${s.label.toLowerCase()}`}
                    </Menu.Item>
                  </Menu.Content>
                </Menu.Root>
              </>
            }
          />
        ))}
      </List.Root>
      <Button
        look="text"
        label="Swap start and destination"
        leadingIcon="swap_vert"
        disabled={!state.from && !state.to}
        onClick$={swap}
      />
      {/* Devices first (owner, 2026-12-02: a device can be a stop), listed on focus before
          typing (`showOnEmpty`), then the places Photon finds. */}
      <Search.Root
        layout="docked"
        bind:query={query}
        showOnEmpty
        aria-label="Stops search"
      >
        <Search.Bar size="compact" placeholder="Place or device" />
        <Search.View
          placeholder="Place or device"
          resultsLabel="Stops"
        >
          {devices(query.value).length > 0 && (
            <Search.Group label="Devices">
              {devices(query.value).map((n) => (
                <Search.Item
                  key={`node-${n.id}`}
                  label={n.name}
                  supportingText={`${NODE_KINDS[n.kind].label} · ${n.program.label}`}
                  icon={NODE_KINDS[n.kind].icon}
                  onClick$={() => addDevice(n)}
                />
              ))}
            </Search.Group>
          )}
          {results.value.length > 0 && (
            <Search.Group label="Places">
              {results.value.map((place) => (
                <Search.Item
                  key={place.id}
                  label={resultLabel(place)}
                  icon="location_on"
                  onClick$={() => addStop(place)}
                />
              ))}
            </Search.Group>
          )}
        </Search.View>
      </Search.Root>
      {/* One live line (Maps audit 2026-12-02): "No places found." only when no device matches
          either, and a loaded route is announced, not a blank line. */}
      <p role="status" class="text-body-small text-on-surface-variant">
        {state.pick
          ? "Click the map to set the stop."
          : locateStatus.value
            ? locateStatus.value
            : state.routeStatus === "loading"
              ? "Finding a route…"
              : state.routeStatus === "error"
                ? state.routeError
                : status.value === "No places found." &&
                    devices(query.value).length > 0
                  ? ""
                  : status.value ||
                    (state.route
                      ? `Route found: ${formatDuration(state.route.durationS)}, ${formatDistance(state.route.distanceM)}`
                      : "")}
      </p>
      {state.route && (
        <Card.Root variant="filled">
          <Card.Header>
            <Card.Title>
              {formatDuration(state.route.durationS)} ·{" "}
              {formatDistance(state.route.distanceM)}
            </Card.Title>
            <Card.Description>
              {MODES.find((m) => m.value === state.route?.mode)?.label}
            </Card.Description>
          </Card.Header>
          {/* A list goes edge to edge (card.md: `full`), so its rows' own 16dp inset is the only
              one (2026-12-11: the default 16dp padding inset them twice). */}
          <Card.Content variant="full">
            <List.Root aria-label="Steps" padding="none">
              {state.route.steps.map((step, i) => (
                <List.Item
                  key={i}
                  headline={step.text}
                  headlineLines="auto"
                  trailingSupportingText={
                    step.distanceM > 0
                      ? formatDistance(step.distanceM)
                      : undefined
                  }
                />
              ))}
            </List.Root>
          </Card.Content>
        </Card.Root>
      )}
      <ServicesNotice />
    </div>
  );
});

/** A file download from text (an object URL, revoked after the click). */
const download = (name: string, text: string) => {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const StyleTab = component$(() => {
  const state = useContext(mapsContextId);
  const importError = useSignal("");
  // As the travel mode above: the group follows the store, not its first value.
  const style = useSignal(state.style);
  useTask$(({ track }) => {
    style.value = track(() => state.style);
  });

  const setColor = $((id: StyleGroupId, color: string) => {
    state.overrides = {
      ...state.overrides,
      [id]: { ...state.overrides[id], color },
    };
  });
  const setShown = $((id: StyleGroupId, shown: boolean) => {
    const next = { ...state.overrides[id] };
    if (shown) delete next.hidden;
    else next.hidden = true;
    state.overrides = { ...state.overrides, [id]: next };
  });
  const fromTheme = $(() => {
    const css = getComputedStyle(document.documentElement);
    state.overrides = themeOverrides((name) => css.getPropertyValue(name));
  });
  const reset = $(() => {
    state.overrides = {};
    state.resetSeq++;
  });
  const exportOverrides = $(() =>
    download("map-overrides.json", JSON.stringify(state.overrides, null, 2)),
  );
  // The base style as loaded with the overrides written in: a style Maputnik opens as it is.
  const exportStyle = $(async () => {
    const dark =
      state.style === "dark" ||
      (state.style === "site" &&
        document.documentElement.classList.contains("dark"));
    const name = dark ? "dark" : "positron";
    // Offline or a failed response: a message, not an unhandled rejection (Maps audit
    // 2026-12-02, all three reviewers).
    try {
      const response = await fetch(
        `https://tiles.openfreemap.org/styles/${name}`,
      );
      if (!response.ok)
        throw new Error(`The map style could not be loaded (${response.status}).`);
      const style = (await response.json()) as StyleSpecification;
      download(
        `map-style-${name}.json`,
        JSON.stringify(applyOverrides(style, state.overrides), null, 2),
      );
      importError.value = "";
    } catch (error) {
      importError.value = serviceError(error, "Export failed.");
    }
  });
  const importOverrides = $(async (_: Event, input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      state.overrides = readOverrides(JSON.parse(await file.text()));
      importError.value = "";
    } catch {
      importError.value = "That file is not overrides JSON.";
    }
  });

  return (
    // Spacing between the panel's parts (placement only; no library component is restyled).
    <div class="grid gap-4">
      <Card.Root variant="filled">
        <Card.Header>
          <Card.Title id="map-style-title">Base map</Card.Title>
          <Card.Description>
            The map's own theme. Follow site uses the site's light or dark mode.
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <ToggleGroup.Root
            bind:value={style}
            onValueChange$={(value) => (state.style = value as MapStyle)}
            aria-labelledby="map-style-title"
          >
            {STYLES.map((option) => (
              <ToggleGroup.Item
                key={option.value}
                value={option.value}
                label={option.label}
              />
            ))}
          </ToggleGroup.Root>
        </Card.Content>
      </Card.Root>
      <List.Root aria-label="Map features">
        {STYLE_GROUPS.map((group) => {
          const override = state.overrides[group.id];
          const color =
            override?.color ?? state.baseColors[group.id] ?? "#808080";
          return (
            <List.Item
              key={group.id}
              headline={group.label}
              supportingText={override?.color ? "Custom color" : "Map's color"}
              start={
                <ColorPicker.Swatch
                  size="sm"
                  label={`${group.label} color`}
                  value={color}
                  onChange$={(hex) => setColor(group.id, hex)}
                />
              }
              end={
                <Switch
                  aria-label={`Show ${group.label}`}
                  checked={!override?.hidden}
                  onChange$={(_, el) => setShown(group.id, el.checked)}
                />
              }
            />
          );
        })}
      </List.Root>
      {/* Action rows (placement only): buttons side by side, wrapping in a narrow pane. */}
      <div class="flex flex-wrap gap-2">
        <Button
          look="tonal"
          label="From theme"
          leadingIcon="palette"
          onClick$={fromTheme}
        />
        <Button
          look="text"
          label="Reset"
          leadingIcon="restart_alt"
          onClick$={reset}
        />
      </div>
      <div class="flex flex-wrap gap-2">
        <Button
          look="outlined"
          label="Export overrides"
          leadingIcon="download"
          onClick$={exportOverrides}
        />
        <Button
          look="outlined"
          label="Export full style"
          leadingIcon="download"
          onClick$={exportStyle}
        />
      </div>
      <Files.Root
        name="map-overrides"
        label="Import overrides"
        accept="application/json,.json"
        supportingText="A map-overrides.json from Export overrides"
        error={importError.value || undefined}
        onChange$={importOverrides}
      >
        <Files.Label />
        <Files.Dropzone>
          <Files.Input />
          <Files.Preview />
        </Files.Dropzone>
        <Files.SupportingText />
      </Files.Root>
      <p class="text-body-small text-on-surface-variant">
        Changes stay in this browser. Export full style opens in Maputnik
        (maplibre.org/maputnik).
      </p>
    </div>
  );
});

/** The open Maps panel's content (`which`: the active companion's id). */
export const MapPanel = component$<{ which: MapsCompanionId }>(({ which }) => (
  <>
    {which === "search" && <SearchPanel />}
    {which === "directions" && <DirectionsTab />}
    {which === "style" && <StyleTab />}
    {which === "nodes" && <NodesPanel />}
  </>
));
