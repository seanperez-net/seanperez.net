/**
 * The playground's Code and Docs tabs: each component's own doc
 * (`components/<name>/<name>.md`) and its demo page's source, read at build time with Vite's
 * `import.meta.glob` and rendered on the server (the markdown and the parser never reach the
 * browser). This package's files only: docs of other apps and packages do not belong in the UI
 * library (owner, 2026-12-09). Playground only: not part of the published library.
 */
import { renderMarkdown } from "../components/markdown";

const componentDocs = import.meta.glob<string>("../components/*/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

const demoSources = import.meta.glob<string>("../routes/*/index.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** A playground page's component doc as HTML, or `null` if the component has none. */
export function componentDocHtml(name: string): string | null {
  const text = componentDocs[`../components/${name}/${name}.md`];
  return text === undefined ? null : renderMarkdown(text);
}

/** A playground page's demo source as an escaped code block, or `null` if there is none. */
export function demoSourceHtml(name: string): string | null {
  const source = demoSources[`../routes/${name}/index.tsx`];
  if (source === undefined) return null;
  // A fence longer than any backtick run in the source, so the source can't end it.
  const longest = Math.max(
    2,
    ...[...source.matchAll(/`+/g)].map((m) => m[0].length),
  );
  const fence = "`".repeat(longest + 1);
  return renderMarkdown(`${fence}tsx\n${source}\n${fence}\n`);
}
