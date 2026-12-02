import type { RequestHandler } from "@qwik.dev/router";
import { requireAdmin } from "@seanperez/server/feed/access.server";
import { iceServers } from "../../../rover/camera.server";

/** `GET /cameras/ice/`: ICE servers for one viewer (`camera.server.ts`). Never cached. */
export const onGet: RequestHandler = async (ev) => {
  await requireAdmin(ev);
  ev.cacheControl({ noStore: true });
  ev.json(200, { iceServers: await iceServers(ev) });
};
