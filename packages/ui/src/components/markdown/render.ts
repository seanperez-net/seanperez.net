import { micromark } from "micromark";
import { gfm, gfmHtml } from "micromark-extension-gfm";

/**
 * Markdown to HTML: CommonMark + GitHub Flavored Markdown (tables, task lists, strikethrough,
 * autolinks, footnotes), via micromark 4 + micromark-extension-gfm 3.
 *
 * Safe by default, and kept that way (micromark README "Security", read 2026-12-09; the same
 * choice as packages/server `renderMarkdown`): raw HTML in the markdown is written out as text,
 * and link / image URLs with a dangerous protocol (`javascript:` etc.) are dropped. GFM's tag
 * filter is on too. Docs are written by us, but pages render them on origins that carry an
 * Access session, so the two options stay off: do not flip them.
 */
export function renderMarkdown(markdown: string): string {
  return micromark(markdown, {
    allowDangerousHtml: false,
    allowDangerousProtocol: false,
    extensions: [gfm()],
    htmlExtensions: [gfmHtml()],
  });
}

/** The first `# Heading` of a markdown file, else `undefined`. */
export function markdownTitle(markdown: string): string | undefined {
  const match = /^#\s+(.+?)\s*#*\s*$/m.exec(markdown);
  return match?.[1];
}

/**
 * Type for rendered markdown (plain HTML elements, as micromark writes them; there is no M3
 * "prose" component). Material 3 type scale and color tokens only: title / headline headings,
 * body text, mono code, primary links, outline-variant rules; GFM tables scroll sideways in
 * their own box instead of widening the page.
 */
export const MARKDOWN_CLASS = [
  "grid min-w-0 content-start gap-4 text-body-large text-on-surface",
  "[&_h1]:text-headline-medium [&_h2]:text-headline-small [&_h3]:text-title-large",
  "[&_h4]:text-title-medium [&_h2,&_h3]:mt-4",
  "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_a]:break-words",
  "[&_ul]:list-disc [&_ol]:list-decimal [&_ul,&_ol]:ps-6",
  "[&_li:has(>input)]:list-none [&_li>input]:me-2",
  "[&_blockquote]:border-s-4 [&_blockquote]:border-outline-variant [&_blockquote]:ps-4",
  "[&_code]:font-mono [&_code]:text-body-medium",
  "[&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-surface-container [&_pre]:p-4",
  "[&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:border-collapse",
  "[&_table]:text-body-medium",
  "[&_th,&_td]:border [&_th,&_td]:border-outline-variant [&_th,&_td]:px-3 [&_th,&_td]:py-2",
  "[&_th,&_td]:align-top [&_th]:bg-surface-container [&_th]:text-start [&_th]:text-title-small",
  "[&_img]:max-w-full [&_hr]:border-outline-variant",
].join(" ");
