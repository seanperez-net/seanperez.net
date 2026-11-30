import { component$ } from "@qwik.dev/core";
import type { DocumentHead } from "@qwik.dev/router";
import { Layout, List } from "@seanperez/ui";
import { LAB_DEMOS } from "../demos/demos";

/** The index: every demo as a single-action link row (rule B3), from `LAB_DEMOS`. */
export default component$(() => {
  return (
    <>
      <Layout.PaneHeader title="Demos" titleId="lab-demos-title" />
      <List.Root aria-labelledby="lab-demos-title">
        {LAB_DEMOS.map((demo) => (
          <List.Item
            key={demo.href}
            href={demo.href}
            startIcon={demo.icon}
            headline={demo.label}
            supportingText={demo.summary}
          />
        ))}
      </List.Root>
    </>
  );
});

export const head: DocumentHead = {
  title: "@seanperez/lab",
  meta: [{ name: "robots", content: "noindex" }],
};
