import { component$ } from "@qwik.dev/core";
import { routeLoader$, type DocumentHead } from "@qwik.dev/router";
import { Layout, Markdown, renderMarkdown } from "@seanperez/ui";
import { formatDate } from "@seanperez/server/feed/format";
import { excerpt } from "@seanperez/server/feed/markdown.server";
import { getPublished } from "@seanperez/db/feed/posts.server";
import { seoHead } from "../../../seo";

/**
 * One published post, its markdown rendered here on the server by the library's `renderMarkdown`
 * (safe by default, `markdown.md` "Security"), shown by `Markdown html` (2026-12-11: was a
 * hand-built article with its own type classes). A draft, an unknown or a malformed slug is a 404.
 */
export const usePost = routeLoader$(async ({ platform, params, error }) => {
  const post = await getPublished(platform.env.DB, params.slug);
  if (!post) throw error(404, "Post not found");
  return {
    title: post.title,
    published: post.published_at,
    updated: post.updated_at,
    html: renderMarkdown(post.body_md),
    description: excerpt(post.body_md) || post.title,
  };
});

export default component$(() => {
  const post = usePost();
  return (
    <Layout.Pane role="primary">
      {/* The date is the header's subtitle (M3 app bar subtitle), the body the post alone. */}
      <Layout.PaneHeader
        title={post.value.title}
        subtitle={formatDate(post.value.published)}
      />
      <Layout.PaneContent>
        <Markdown html={post.value.html} />
      </Layout.PaneContent>
    </Layout.Pane>
  );
});

export const head: DocumentHead = ({ resolveValue, url }) => {
  const post = resolveValue(usePost);
  return seoHead({
    title: `${post.title} · Sean Perez`,
    description: post.description,
    url,
    type: "article",
  });
};
