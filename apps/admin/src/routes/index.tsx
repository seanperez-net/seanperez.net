import { component$ } from "@qwik.dev/core";
import { routeLoader$, type DocumentHead } from "@qwik.dev/router";
import { Layout, List } from "@seanperez/ui";
import { formatDate } from "@seanperez/server/feed/format";
import { listAll } from "@seanperez/db/feed/posts.server";

/** Every post, drafts too, last edited first. */
export const usePosts = routeLoader$(({ platform }) =>
  listAll(platform.env.DB),
);

/** The admin home: the posts, each row opening its editor. */
export default component$(() => {
  const posts = usePosts();
  return (
    <Layout.Pane role="primary">
      <Layout.PaneHeader title="Posts"

        // Only the page's own action: Messages and Profile are the rail's (owner 2026-11-24).
        actions={[
          {
            id: "new",
            look: "filled",
            icon: "add",
            label: "New post",
            href: "/new/",
          },
        ]}
      />
      <Layout.PaneContent gap="none">
        {posts.value.length === 0 ? (
          <p class="text-body-large text-on-surface-variant">
            No posts yet. Start with New post.
          </p>
        ) : (
          <List.Root aria-label="Posts">
            {posts.value.map((post) => (
              <List.Item
                key={post.id}
                href={`/${post.id}/`}
                headline={post.title}
                supportingText={
                  post.draft
                    ? `Draft · edited ${formatDate(post.updated_at)}`
                    : `Published ${formatDate(post.published_at)}`
                }
              />
            ))}
          </List.Root>
        )}
      </Layout.PaneContent>
    </Layout.Pane>
  );
});

export const head: DocumentHead = {
  title: "Posts · Admin",
  meta: [{ name: "robots", content: "noindex", key: "robots" }],
};
