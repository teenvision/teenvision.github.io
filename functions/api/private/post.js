import { BLOG_POSTS, canAccessPost } from "../../lib/catalog.js";

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const slug = (url.searchParams.get("slug") || "").trim();
  const user = context.data.user || { authenticated: false, role: "public", permissions: {} };

  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) {
    return new Response(JSON.stringify({ error: "文章不存在" }), {
      status: 404,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (!canAccessPost(user, post)) {
    const status = user.authenticated ? 403 : 401;
    return new Response(
      JSON.stringify({
        error: status === 401 ? "请先登录后查看此私密文章" : "您的账号暂未被授予此文章的阅读权限",
      }),
      {
        status,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      }
    );
  }

  return new Response(JSON.stringify({ post }), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
