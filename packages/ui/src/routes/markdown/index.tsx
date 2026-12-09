import { component$ } from "@qwik.dev/core";
import type { DocumentHead } from "@qwik.dev/router";
import { Layout, Markdown } from "../../index";
import { Knobs, knob, useKnobs } from "../../components/knobs";

/** Every kind of block the docs use, plus the two things the renderer must refuse. */
const SAMPLE = [
  "# Heading",
  "",
  "Body text with **bold**, `code`, a [link](https://m3.material.io/) and ~~strikethrough~~.",
  "",
  "| Prop | Type | Default |",
  "| --- | --- | --- |",
  "| `look` | `filled`, `tonal` | `filled` |",
  "",
  "- [x] a done task",
  "- [ ] a task to do",
  "",
  "> A note.",
  "",
  "<script>alert('shown as text, never run')</script>",
  "",
  "[a javascript: link is dropped](javascript:alert(1))",
].join("\n");

export default component$(() => {
  const knobs = useKnobs({
    source: knob.text(SAMPLE, "source (markdown)"),
  });

  return (
    <>
      <Layout.PaneHeader title="Markdown" />
      <Knobs knobs={knobs}>
        <Markdown source={knobs.values.source} class="w-full max-w-2xl" />
      </Knobs>
    </>
  );
});

export const head: DocumentHead = { title: "Markdown: @seanperez/ui" };
