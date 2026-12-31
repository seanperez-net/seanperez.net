/**
 * `List.Item actions` (NEW 2026-11-25): the row's controls render BESIDE its link, as a sibling in
 * the `<li>`, never inside the `<a>`. Rendered with `createDOM` (`@qwik.dev/core/testing`) inside
 * `QwikRouterMockProvider` (the row uses the router's `useNavigate` and `Link`), as the Qwik docs
 * show. Arrow keys, the per-row Tab stops and the hover / focus reveal are Playwright's.
 */
import { component$, useSignal } from "@qwik.dev/core";
import { createDOM } from "@qwik.dev/core/testing";
import { QwikRouterMockProvider } from "@qwik.dev/router";
import { describe, expect, it } from "vitest";
import { List } from "./list";

describe("List.Item actions", () => {
  it("renders the actions beside the link, not inside it", async () => {
    const { screen, render } = await createDOM();
    await render(
      <QwikRouterMockProvider>
        <List.Root rovingFocus aria-label="People">
          <List.Item
            href="/contacts/ada/"
            headline="Ada Lovelace"
            actions={
              <button type="button" aria-label="Edit Ada">
                Edit
              </button>
            }
          />
          <List.Item href="/contacts/alan/" headline="Alan Turing" />
        </List.Root>
      </QwikRouterMockProvider>,
    );

    const [withActions, plain] = Array.from(screen.querySelectorAll("li"));
    const link = withActions.querySelector("a")!;
    const actions = withActions.querySelector("[data-list-item-actions]")!;

    expect(link.getAttribute("href")).toBe("/contacts/ada/");
    expect(link.textContent).toContain("Ada Lovelace");
    expect(actions).toBeTruthy();
    // A sibling of the link in the <li>, and the control is not inside the <a>.
    expect(actions.parentElement).toBe(withActions);
    expect(link.contains(actions)).toBe(false);
    expect(actions.querySelector('button[aria-label="Edit Ada"]')).toBeTruthy();
    // The <li> becomes the two-column grid only when it has actions.
    expect(withActions.getAttribute("class")).toContain(
      "grid-cols-[minmax(0,1fr)_auto]",
    );
    // Qwik's emulated document answers `undefined`, not `null`, for no match.
    expect(plain.querySelector("[data-list-item-actions]")).toBeFalsy();
    expect(plain.getAttribute("class")).not.toContain(
      "grid-cols-[minmax(0,1fr)_auto]",
    );
    // In a rovingFocus list the <ul> is the Tab stop: the link leaves the tab order.
    expect(link.getAttribute("tabindex")).toBe("-1");
  });
});

/**
 * `List.Group` as a native disclosure (2026-11-25): `<details>` / `<summary>`, so a closed group
 * opens with JavaScript off and its rows are in the HTML; the open state is the `open`
 * attribute, never `hidden` on the rows.
 */
describe("List.Group", () => {
  it("renders details / summary with the start state as the open attribute", async () => {
    const { screen, render } = await createDOM();
    await render(
      <QwikRouterMockProvider>
        <List.Root aria-label="Résumé">
          <List.Group value="dev">
            <List.GroupHeader label="Experience" />
            <List.GroupContent>
              <List.Item headline="Developer" />
            </List.GroupContent>
          </List.Group>
          <List.Group value="food" open={false}>
            <List.GroupHeader label="Hospitality" />
            <List.GroupContent>
              <List.Item headline="Server" />
            </List.GroupContent>
          </List.Group>
        </List.Root>
      </QwikRouterMockProvider>,
    );
    const [open, closed] = Array.from(screen.querySelectorAll("details"));
    expect(open.hasAttribute("open")).toBe(true);
    expect(closed.hasAttribute("open")).toBe(false);
    for (const details of [open, closed]) {
      const summary = details.querySelector("summary")!;
      expect(summary.parentElement).toBe(details);
      expect(summary.getAttribute("role")).toBeNull();
      const rows = details.querySelector("[data-qds-list-group-content]")!;
      expect(rows.hasAttribute("hidden")).toBe(false);
      expect(summary.getAttribute("aria-controls")).toBe(rows.id);
    }
    // The closed group's rows are in the markup (readable without JavaScript, printable).
    expect(closed.textContent).toContain("Server");
    // Several may be open: no shared name.
    expect(open.hasAttribute("name")).toBe(false);
  });

  it("one open at a time shares a details name", async () => {
    const { screen, render } = await createDOM();
    await render(
      <QwikRouterMockProvider>
        <List.Root aria-label="Pick" multipleGroups={false}>
          <List.Group value="a">
            <List.GroupHeader label="A" />
            <List.GroupContent />
          </List.Group>
          <List.Group value="b" open={false}>
            <List.GroupHeader label="B" />
            <List.GroupContent />
          </List.Group>
        </List.Root>
      </QwikRouterMockProvider>,
    );
    const names = Array.from(screen.querySelectorAll("details")).map((d) =>
      d.getAttribute("name"),
    );
    expect(names[0]).toBeTruthy();
    expect(names[0]).toBe(names[1]);
  });
});

/**
 * `List.Item`'s row values are plain values in the component body (owner's Q12 exception,
 * 2026-12-29), no longer a `useComputed$`: a selection must still move `aria-selected` and
 * `data-selected` from the old row to the new one.
 */
describe("List.Item selection (plain row values)", () => {
  it("a click moves aria-selected and data-selected to the clicked option", async () => {
    const { screen, render, userEvent } = await createDOM();
    await render(
      <QwikRouterMockProvider>
        <List.Root interactive aria-label="Devices" value="a">
          <List.Item value="a" headline="Alpha" />
          <List.Item value="b" headline="Beta" />
        </List.Root>
      </QwikRouterMockProvider>,
    );
    const rows = () => Array.from(screen.querySelectorAll("li"));
    const [a, b] = rows();
    expect(a.getAttribute("role")).toBe("option");
    expect(a.getAttribute("aria-selected")).toBe("true");
    expect(b.getAttribute("aria-selected")).toBe("false");

    await userEvent(b, "click");

    const [a2, b2] = rows();
    expect(b2.getAttribute("aria-selected")).toBe("true");
    expect(b2.hasAttribute("data-selected")).toBe(true);
    expect(a2.getAttribute("aria-selected")).toBe("false");
    expect(a2.hasAttribute("data-selected")).toBe(false);
  });
});

/**
 * Page weight (2026-12-30): a row reads the list's ONE `mode` signal and attaches its click /
 * key handlers only when it does something. A static row keeps none; it still follows a later
 * mode change (it re-renders), and options in groups keep their roles.
 */
const Toggle = component$(() => {
  const interactive = useSignal(false);
  return (
    <QwikRouterMockProvider>
      <button type="button" id="make" onClick$={() => (interactive.value = true)}>
        make
      </button>
      <List.Root interactive={interactive.value} aria-label="Rows">
        <List.Item value="a" headline="Alpha" />
        <List.Item value="b" headline="Beta" />
        <List.Item headline="Static" />
      </List.Root>
    </QwikRouterMockProvider>
  );
});

describe("List.Item handlers and mode", () => {
  it("a static row has no row handlers; rows with a value do", async () => {
    const { screen, render } = await createDOM();
    await render(
      <QwikRouterMockProvider>
        <List.Root aria-label="Sections">
          <List.Item headline="Plain" />
          <List.Item value="v" headline="Valued" />
        </List.Root>
      </QwikRouterMockProvider>,
    );
    const [plain, valued] = Array.from(screen.querySelectorAll("li"));
    // Client-rendered handlers live on the element (`_qDispatch`, rc.6 `registerEventHandlers`).
    const handlers = (el: Element) =>
      Object.keys((el as unknown as { _qDispatch?: object })._qDispatch ?? {});
    expect(handlers(plain)).toEqual([]);
    expect(handlers(valued).some((n) => n.includes("click"))).toBe(true);
  });

  it("rows follow a later mode change: become options, then a click selects", async () => {
    const { screen, render, userEvent } = await createDOM();
    await render(<Toggle />);
    expect(screen.querySelector('[role="listbox"]')).toBeFalsy();
    expect(screen.querySelector("li")!.getAttribute("role")).toBeNull();
    await userEvent("#make", "click");
    const [a, b, plain] = Array.from(screen.querySelectorAll("li"));
    expect(a.getAttribute("role")).toBe("option");
    expect(plain.getAttribute("role")).toBe("option");
    expect(b.getAttribute("aria-selected")).toBe("false");
    await userEvent(b, "click");
    const [, b2] = Array.from(screen.querySelectorAll("li"));
    expect(b2.getAttribute("aria-selected")).toBe("true");
  });

  it("an interactive list with groups: each group's content is the listbox, rows are options", async () => {
    const { screen, render, userEvent } = await createDOM();
    await render(
      <QwikRouterMockProvider>
        <List.Root interactive aria-label="Grouped" value="x">
          <List.Group value="g1">
            <List.GroupHeader label="One" />
            <List.GroupContent>
              <List.Item value="x" headline="X" />
              <List.Item value="y" headline="Y" />
            </List.GroupContent>
          </List.Group>
        </List.Root>
      </QwikRouterMockProvider>,
    );
    expect(screen.querySelector("ul")!.getAttribute("role")).not.toBe("listbox");
    const options = () => Array.from(screen.querySelectorAll('[role="option"]'));
    expect(options().map((o) => o.getAttribute("aria-selected"))).toEqual(["true", "false"]);
    await userEvent(options()[1], "click");
    expect(options().map((o) => o.getAttribute("aria-selected"))).toEqual(["false", "true"]);
  });
});

/**
 * `List.Item` renders `Item`'s markup itself (`renderItem`, 2026-12-30): its children are the
 * row's own default slot and must land in `.item-default-slot`, for a link row and a plain row,
 * and stay there when a mode change turns the rows into options (the `<a>` goes away).
 */
const SlotToggle = component$(() => {
  const interactive = useSignal(false);
  return (
    <QwikRouterMockProvider>
      <button type="button" id="mode" onClick$={() => (interactive.value = true)}>
        mode
      </button>
      <List.Root interactive={interactive.value} aria-label="Slotted">
        <List.Item value="l" href="/l/" headline="Link row">
          <b class="kid">link kid</b>
        </List.Item>
        <List.Item value="p" headline="Plain row">
          <b class="kid">plain kid</b>
        </List.Item>
      </List.Root>
    </QwikRouterMockProvider>
  );
});

describe("List.Item children (renderItem)", () => {
  it("children land in the row's .item-default-slot, before and after a mode change", async () => {
    const { screen, render, userEvent } = await createDOM();
    await render(<SlotToggle />);
    const check = () => {
      const kids = Array.from(screen.querySelectorAll(".kid"));
      expect(kids.map((k) => k.textContent)).toEqual(["link kid", "plain kid"]);
      for (const kid of kids) {
        expect(kid.parentElement!.classList.contains("item-default-slot")).toBe(true);
      }
    };
    check();
    // A link row: the Item markup is inside the `<a>`.
    const [linkRow] = Array.from(screen.querySelectorAll("li"));
    expect(linkRow.querySelector("a .kid")).toBeTruthy();
    await userEvent("#mode", "click");
    check();
    // An option has no `<a>`: the markup moved out of it, the child kept.
    const [optionRow] = Array.from(screen.querySelectorAll("li"));
    expect(optionRow.getAttribute("role")).toBe("option");
    expect(optionRow.querySelector("a")).toBeFalsy();
    expect(optionRow.querySelector("[data-qds-item] .kid")).toBeTruthy();
  });
});
