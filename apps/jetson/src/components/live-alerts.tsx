import { component$, useTask$ } from "@qwik.dev/core";
import { useSnackbar } from "@seanperez/ui";
import { useRover } from "../rover/rover-context";

/** The bridge's warnings (the Jetson running hot) as snackbars; renders nothing. */
export const LiveAlerts = component$(() => {
  const { alert } = useRover();
  const { showSnackbar$ } = useSnackbar();
  useTask$(async ({ track }) => {
    const a = track(() => alert.value);
    if (a) await showSnackbar$({ message: a.text });
  });
  return <></>;
});
