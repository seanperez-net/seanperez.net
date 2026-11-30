import { component$ } from "@qwik.dev/core";
import type { DocumentHead } from "@qwik.dev/router";
import { Button } from "@seanperez/ui";
import { TapZone } from "../../demos/tap-zone";

/** Tap zone on the `bare` layout (`routes/layout-bare.tsx`): the page itself scrolls. */
export default component$(() => {
  return (
    <div class="grid gap-4">
      <Button
        class="justify-self-start"
        type="link"
        href="/"
        look="text"
        leadingIcon="arrow_back"
        label="All demos"
      />
      <h1 class="text-headline-small">Tap zone</h1>
      <TapZone />
      {/* Room to scroll: the browser minimizes its bar only when the document scrolls. */}
      <div aria-hidden="true" class="h-[200lvh]" />
    </div>
  );
});

export const head: DocumentHead = {
  title: "Tap zone test",
  meta: [{ name: "robots", content: "noindex" }],
};
