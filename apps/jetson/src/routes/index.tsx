import type { RequestHandler } from "@qwik.dev/router";

/** The host's home is the rover for now (the only page). */
export const onGet: RequestHandler = (ev) => {
  throw ev.redirect(302, "/map/");
};
