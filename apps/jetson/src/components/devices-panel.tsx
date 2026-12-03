import { component$, useComputed$ } from "@qwik.dev/core";
import { Button, List } from "@seanperez/ui";
import { NODE_KINDS, nodeLine, type DeviceNode } from "../rover/nodes";
import { useRover } from "../rover/rover-context";
import { CameraPanel } from "./companion-panels";
import { RoverPanel } from "./rover-panel";

/**
 * The Devices companion (2026-12-03; was "Rover"): every device as a node (docs/devices-as-nodes.md)
 * in one list, ordered as they hang together (the Jetson, then each vehicle followed by the cameras
 * riding on it, then fixed cameras), and below it the picked device: a vehicle shows its status,
 * commands and messages (`RoverPanel`, which follows it), a camera its video, the Jetson its
 * health. Picking on the map does the same.
 */

function ordered(list: DeviceNode[]): DeviceNode[] {
  const out: DeviceNode[] = [];
  const seen = new Set<string>();
  const add = (n: DeviceNode) => {
    if (seen.has(n.id)) return;
    seen.add(n.id);
    out.push(n);
  };
  list.filter((n) => n.kind === "host").forEach(add);
  for (const v of list.filter((n) => n.status.type === "vehicle")) {
    add(v);
    list.filter((n) => n.parent === v.id).forEach(add);
  }
  list.forEach(add);
  return out;
}

export const DevicesPanel = component$(() => {
  const { nodes, selected, vehicle, feed } = useRover();
  const list = useComputed$(() => ordered(nodes.value?.nodes ?? []));
  // Nothing picked yet: the vehicle the feed follows (the first one).
  const current = useComputed$(
    () =>
      selected.value ?? (feed.value.kind === "ok" ? feed.value.state.id : null),
  );
  const node = useComputed$(
    () => list.value.find((n) => n.id === current.value) ?? null,
  );
  const parentName = (n: DeviceNode) =>
    n.parent && n.kind === "camera"
      ? list.value.find((p) => p.id === n.parent)?.name
      : undefined;

  return (
    <div class="grid content-start gap-4">
      {list.value.length > 0 && (
        <List.Root
          aria-label="Devices"
          interactive
          value={current.value ?? ""}
          onValueChange$={(id: string) => {
            selected.value = id;
            const n = nodes.value?.nodes.find((x) => x.id === id);
            if (n?.status.type === "vehicle") vehicle.value = id;
          }}
        >
          {list.value.map((n) => (
            <List.Item
              key={n.id}
              value={n.id}
              startIcon={NODE_KINDS[n.kind].icon}
              headline={n.name}
              supportingText={
                parentName(n)
                  ? `On ${parentName(n)} · ${nodeLine(n)}`
                  : nodeLine(n)
              }
            />
          ))}
        </List.Root>
      )}

      {node.value?.status.type === "camera" ? (
        <CameraPanel name={node.value.id} label={node.value.name} />
      ) : node.value?.status.type === "host" ? (
        <div class="grid gap-3">
          <List.Root aria-label={`${node.value.name} health`}>
            <List.Item
              startIcon="computer"
              headline={`CPU ${node.value.status.cpu_pct ?? "–"} % · GPU ${node.value.status.gpu_pct ?? "–"} %`}
              supportingText={node.value.status.power_mode ?? "Power mode"}
            />
            <List.Item
              startIcon="sensors"
              headline={
                node.value.status.temp_c != null
                  ? `${node.value.status.temp_c.toFixed(0)} °C`
                  : "–"
              }
              supportingText="Hottest sensor"
            />
          </List.Root>
          <Button
            type="link"
            look="tonal"
            label="Open System"
            leadingIcon="open_in_full"
            href="/system/"
          />
        </div>
      ) : (
        <RoverPanel />
      )}
    </div>
  );
});
