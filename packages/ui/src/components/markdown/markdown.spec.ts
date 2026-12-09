/**
 * renderMarkdown: GFM on (the component docs are tables), and the two safety defaults held
 * (raw HTML as text, dangerous link protocols dropped).
 */
import { describe, expect, it } from "vitest";
import { knobsSnippet } from "../knobs";
import { markdownTitle, renderMarkdown } from "./render";

describe("renderMarkdown", () => {
  it("renders GFM tables, task lists and strikethrough", () => {
    const html = renderMarkdown(
      "| a | b |\n| - | - |\n| 1 | 2 |\n\n- [x] done\n\n~~old~~",
    );
    expect(html).toContain("<table>");
    expect(html).toContain("<td>1</td>");
    expect(html).toContain('<input type="checkbox" disabled="" checked="" />');
    expect(html).toContain("<del>old</del>");
  });

  it("shows raw HTML as text instead of running it", () => {
    const html = renderMarkdown(
      "<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>",
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("drops javascript: links but keeps http links", () => {
    const html = renderMarkdown(
      "[bad](javascript:alert(1)) [good](https://example.com)",
    );
    expect(html).not.toContain("javascript:");
    expect(html).toContain('href="https://example.com"');
  });
});

describe("markdownTitle", () => {
  it("is the first level-1 heading", () => {
    expect(markdownTitle("intro\n\n# Button\n\n## API")).toBe("Button");
    expect(markdownTitle("## Only a subheading")).toBeUndefined();
  });
});

describe("knobsSnippet", () => {
  it("lists only the props changed from the knobs' defaults", () => {
    const defs = {
      look: { type: "select", value: "filled", options: ["filled", "tonal"] },
      disabled: { type: "boolean", value: false },
      size: { type: "number", value: 2 },
      label: { type: "text", value: "Button" },
    } as const;
    expect(
      knobsSnippet("Button", defs, {
        look: "filled",
        disabled: false,
        size: 2,
        label: "Button",
      }),
    ).toBe("<Button />");
    expect(
      knobsSnippet("Button", defs, {
        look: "tonal",
        disabled: true,
        size: 3,
        label: 'Say "hi"',
      }),
    ).toBe('<Button look="tonal" disabled size={3} label="Say \\"hi\\"" />');
  });
});
