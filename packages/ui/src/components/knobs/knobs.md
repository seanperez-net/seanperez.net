# Knobs

The playground's demo frame, in the style of the Material Web catalog: the component under test
in the preview, a panel of controls ("knobs") that change its props live. Playground only: not
exported from the library's `index.ts`.

## Use

```tsx
const knobs = useKnobs({
  look: knob.select(["filled", "tonal"] as const, "filled"),
  disabled: knob.boolean(false),
});

<Knobs knobs={knobs} component="Button">
  <Button
    look={knobs.values.look}
    disabled={knobs.values.disabled}
    label="Button"
  />
</Knobs>;
```

## API

| Export         | What                                                                                                |
| -------------- | --------------------------------------------------------------------------------------------------- |
| `knob.text`    | `(value, label?)`: a text field                                                                     |
| `knob.boolean` | `(value, label?)`: a checkbox                                                                       |
| `knob.number`  | `(value, { min, max, step }?, label?)`: a number field                                              |
| `knob.select`  | `(options, value, label?)`: a select; the value is typed as one of `options`                        |
| `knob.color`   | `(value, label?)`: a color input                                                                    |
| `useKnobs`     | `(defs)` → `{ defs, values }`: `values` is a reactive store; read `knobs.values.<name>` in the demo |
| `Knobs`        | The frame. Props: `knobs`, `title` (panel heading, default "Knobs"), `component` (below)            |
| `knobsSnippet` | `(component, defs, values)` → `<Button look="tonal" />`: the props changed from the knobs' defaults |

### `component`: live code (2026-12-09)

Opt-in. With a component name, the frame shows a line of code under the demo: the component with
every knob that differs from its default as a prop (booleans bare or `={false}`, numbers in
braces, the rest quoted), updated as the knobs change. Use it only where the knobs ARE the
component's props one to one: a knob that picks what to render (Button's `element`) or maps to
something else would make the snippet wrong. On: Separator. Every demo's full source is in the
playground's Code tab either way.

## Layout

The frame is an outlined `Card`. The knobs sit beside the demo from the frame's `@2xl` container
width (42rem), under it below that; the panel scrolls inside the frame when there are many knobs.
The snippet row (when on) sits under both, across the frame's width.

## Proof

PROOFED 2026-12-09: `knobsSnippet` unit test (`markdown/markdown.spec.ts`); the Separator demo's
snippet checked in Chromium.
