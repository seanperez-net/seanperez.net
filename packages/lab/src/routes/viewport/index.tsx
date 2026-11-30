import { component$ } from "@qwik.dev/core";
import type { DocumentHead } from "@qwik.dev/router";
import { Layout } from "@seanperez/ui";
import { ViewportReadings } from "../../demos/viewport-readings";

export default component$(() => {
  return (
    <>
      <Layout.PaneHeader title="Viewport" />
      <ViewportReadings />
    </>
  );
});

export const head: DocumentHead = {
  title: "Viewport",
  meta: [{ name: "robots", content: "noindex" }],
};
