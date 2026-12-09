import { component$ } from "@qwik.dev/core";
import type { PropsOf } from "@qwik.dev/core";
import { cn } from "../../utils/cn";
import { MARKDOWN_CLASS, renderMarkdown } from "./render";

export type MarkdownProps = Omit<
  PropsOf<"article">,
  "children" | "dangerouslySetInnerHTML"
> & {
  /** The markdown text (CommonMark + GFM). Raw HTML in it is shown as text, never run. */
  source?: string;
  /**
   * Already-rendered HTML, e.g. from `renderMarkdown` in a `routeLoader$`, so the browser
   * never loads the parser. Wins over `source`. Pass only `renderMarkdown`'s output.
   */
  html?: string;
};

/**
 * A markdown document styled with Material 3 type: docs, READMEs, notes. Renders safely
 * (see `renderMarkdown`). Rendered on the server like any Qwik component; give it `html`
 * from a loader to keep the parser out of the client bundle.
 */
export const Markdown = component$<MarkdownProps>(
  ({ source = "", html, class: className, ...rest }) => {
    return (
      <article
        {...rest}
        class={cn(MARKDOWN_CLASS, className as string | undefined)}
        dangerouslySetInnerHTML={html ?? renderMarkdown(source)}
      />
    );
  },
);
