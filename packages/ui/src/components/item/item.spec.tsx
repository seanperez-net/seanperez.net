/**
 * Item: the M3 padding per line count (lists specs, baseline diagrams, 2026-11-25) and the
 * per-part disabled colours of a button row. Heights are measured in Chrome (no layout here).
 */
import { describe, expect, it } from "vitest";
import { component$, useSignal } from "@qwik.dev/core";
import { createDOM } from "@qwik.dev/core/testing";
import { renderToString } from "@qwik.dev/core/server";
import { QwikRouterMockProvider } from "@qwik.dev/router";
import { List } from "../list/list";
import { Item, itemVariants } from "./item";

const classes = (props: Parameters<typeof itemVariants>[0]) =>
  itemVariants(props).split(/\s+/);

describe("itemVariants", () => {
  it("pads one- and two-line rows 8dp and three-line rows 12dp", () => {
    expect(classes({ lines: "one-line" })).toEqual(
      expect.arrayContaining(["py-2", "min-h-14"]),
    );
    expect(classes({ lines: "two-line" })).toEqual(
      expect.arrayContaining(["py-2", "min-h-18"]),
    );
    expect(classes({ lines: "three-line" })).toEqual(
      expect.arrayContaining(["py-3", "min-h-22"]),
    );
    expect(classes({ lines: "one-line" })).not.toContain("py-3");
  });

  it("keeps the compact density's own padding", () => {
    const c = classes({ lines: "two-line", density: "compact" });
    expect(c).toContain("py-1");
    expect(c).not.toContain("py-2");
  });

  it("dims a disabled button row per part, not as a whole", () => {
    const c = classes({ as: "button" });
    expect(c).toContain("disabled:**:[.item-headline]:text-on-surface/30");
    expect(c).toContain("disabled:*:[.item-start]:text-on-surface/38");
    expect(c).not.toContain("disabled:opacity-38");
  });
});

/**
 * `Item`'s markup is a plain function (`renderItem`, 2026-12-30) that `List.Item` calls itself.
 * Ported from the proof panel's probe (fable): children land in `.item-default-slot`, server and
 * client; `data-list-row` sits on the link row's `<a>` and on a plain row's item; the parts'
 * classes, `selected` and density follow a change (the `*Props.class` lists once did not).
 */
const Rows = component$(() => {
  const dense = useSignal(false);
  const cls = useSignal("c-a");
  const sel = useSignal(false);
  return (
    <QwikRouterMockProvider>
      <button
        id="change"
        onClick$={() => {
          dense.value = true;
          cls.value = "c-b";
          sel.value = true;
        }}
      />
      <List.Root
        aria-label="Rows"
        density={dense.value ? "compact" : "default"}
      >
        <List.Item
          id="plain"
          headline="H1"
          selected={sel.value}
          containerProps={{ class: cls.value }}
          startProps={{ class: cls.value }}
          startIcon="person"
          endProps={{ class: cls.value }}
          endIcon="star"
          textProps={{ class: cls.value }}
        >
          <b id="kid1">child one</b>
        </List.Item>
        <List.Item
          id="link"
          href="https://example.com/"
          rel="noopener external"
          headline="H2"
          defaultSlot={<u id="ds">ds</u>}
        >
          <b id="kid2">child two</b>
        </List.Item>
      </List.Root>
      <Item
        id="solo"
        headline={cls.value}
        selected={sel.value}
        containerProps={{ class: cls.value }}
      >
        <b id="kid3">child three</b>
      </Item>
    </QwikRouterMockProvider>
  );
});

describe("Item markup (renderItem)", () => {
  it("places children and data-list-row, and follows changes", async () => {
    const { screen, render, userEvent } = await createDOM();
    await render(<Rows />);
    const q = (s: string) => screen.querySelector(s) as Element | null;
    for (const id of ["kid1", "kid2", "kid3", "ds"]) {
      expect(
        q(`#${id}`)!.parentElement!.classList.contains("item-default-slot"),
        id,
      ).toBe(true);
    }
    expect(q("#plain [data-qds-item]")!.hasAttribute("data-list-row")).toBe(
      true,
    );
    expect(q("#link a")!.hasAttribute("data-list-row")).toBe(true);
    expect(q("#link [data-qds-item]")!.hasAttribute("data-list-row")).toBe(
      false,
    );
    // The external link's trailing icon.
    expect(q("#link .item-end")).toBeTruthy();

    await userEvent("#change", "click");
    for (const part of [
      ".item-container",
      ".item-start",
      ".item-end",
      ".item-text",
    ]) {
      expect(q(`#plain ${part}`)!.getAttribute("class"), part).toContain("c-b");
    }
    expect(q("#plain [data-qds-item]")!.hasAttribute("data-selected")).toBe(
      true,
    );
    expect(q("#plain [data-qds-item]")!.getAttribute("class")).toContain(
      "min-h-10",
    );
    expect(q("#solo .item-headline")!.textContent).toBe("c-b");
    expect(q("#solo .item-container")!.getAttribute("class")).toContain("c-b");
    expect(q("#solo")!.hasAttribute("data-selected")).toBe(true);
  });

  it("server render puts each child in its row's .item-default-slot", async () => {
    const { html } = await renderToString(<Rows />, {
      containerTagName: "div",
    });
    for (const id of ["kid1", "kid2", "kid3"]) {
      const at = html.indexOf(`id="${id}"`);
      expect(at, id).toBeGreaterThan(0);
      const before = html.slice(0, at);
      expect(before.lastIndexOf("item-default-slot"), id).toBeGreaterThan(
        before.lastIndexOf("item-text"),
      );
    }
  });
});
