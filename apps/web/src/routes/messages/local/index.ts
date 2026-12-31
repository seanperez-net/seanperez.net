import type { RequestHandler } from "@qwik.dev/router";

/**
 * `/messages/local/` holds only the visitor's started conversations' pages (`[id]/`, New chat
 * 2026-12-30); the folder itself is Messages' Home list. Not permanent: the list's place may change.
 */
export const onGet: RequestHandler = ({ redirect }) => {
  throw redirect(302, "/messages/");
};
