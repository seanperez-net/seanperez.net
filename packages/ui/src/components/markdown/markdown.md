# Markdown

A markdown document (docs, READMEs, notes) styled with Material 3 type. Added 2026-12-09 so any
app can show `.md` docs; the playground uses it for every component's Docs and Code tabs.

CommonMark + GitHub Flavored Markdown: tables, task lists, strikethrough, autolinks, footnotes
(micromark 4 + micromark-extension-gfm 3; the same parser as `packages/server`'s feed).

## API

| Export           | Type                                        | What                                                                                       |
| ---------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `Markdown`       | component                                   | An `<article>` with the markdown as HTML. Other props go to the article                    |
| `source`         | `string`                                    | The markdown text                                                                          |
| `html`           | `string`                                    | Already-rendered HTML from `renderMarkdown` (e.g. in a `routeLoader$`). Wins over `source` |
| `renderMarkdown` | `(markdown: string) => string`              | Markdown to safe HTML                                                                      |
| `markdownTitle`  | `(markdown: string) => string \| undefined` | The first `# Heading`                                                                      |
| `MARKDOWN_CLASS` | `string`                                    | The type classes, for HTML rendered elsewhere                                              |

Give `html` from a server loader on pages that show long docs: the browser then gets HTML only,
not the parser (the playground does this). `source` renders wherever the component renders
(on the server first; again in the browser only if `source` changes there).

## Security

Raw HTML in the markdown is shown as text, and links or images with a dangerous protocol
(`javascript:` …) are dropped: micromark's defaults (`allowDangerousHtml: false`,
`allowDangerousProtocol: false`, set explicitly), plus GFM's tag filter. Do not turn them on: the
apps that show docs carry a Cloudflare Access session. Pass `html` only from `renderMarkdown`.

## Look

M3 type scale and color tokens only (there is no M3 "prose" component): headings in headline /
title styles, body large text, `primary` underlined links, mono code on `surface-container`,
table cells with `outline-variant` borders and a `surface-container` header row. A wide table
scrolls sideways in its own box.

## Proof

PROOFED 2026-12-09: unit tests (`markdown.spec.ts`: GFM table, task list, raw HTML escaped,
`javascript:` dropped); playground /markdown/ and the Button / Separator Docs and Code tabs checked
in headless Chromium (Playwright): tables render, `<script>` shows as text, no `javascript:` link.
