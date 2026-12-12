import { filterContentForUser } from "../lib/catalog.js";
import { escapeHtml } from "../lib/html.js";

export async function onRequestGet(context) {
  const user = context.data.user;
  const { posts, albums } = filterContentForUser(user);

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>访客专属空间 · saixie.me</title>
  <link rel="icon" href="data:," />
  <link rel="stylesheet" href="/assets/css/main.css?v=20261212b" />
</head>
<body class="bg-base text-primary min-h-dvh">
  <canvas id="cinema-canvas" data-cinema-mode="ambient" aria-hidden="true"></canvas>
  <div class="cinema-film-grain" aria-hidden="true"></div>

  <header class="nav-bar scrolled">
    <div class="container flex items-center justify-between">
      <a href="/" class="brand">SAI XIE <span class="badge ml-2">${escapeHtml(user.role.toUpperCase())}</span></a>
      <nav class="flex items-center gap-4 text-sm">
        <a href="/" class="nav-link">返回首页</a>
        <a href="/blog.html" class="nav-link">博客</a>
        <a href="/gallery.html" class="nav-link">照片墙</a>
        ${user.role === "owner" ? '<a href="/me" class="nav-link">/me 后台</a>' : ""}
        <button id="logout-btn" class="btn-ghost" type="button">退出登录</button>
      </nav>
    </div>
  </header>

  <main class="container page-layer space-y-10" style="padding-top: 6rem; padding-bottom: 4rem;">
    <section class="section-head">
      <div>
        <p class="eyebrow">AUTHORIZED GUEST SPACE</p>
        <h1 class="text-3xl font-semibold mt-1">欢迎，${escapeHtml(user.name)}</h1>
        <p class="text-sm text-muted mt-2">以下内容根据站长在权限表中为您配置的可见范围实时渲染。点击文章可打开沉浸式阅读器。</p>
      </div>
    </section>

    <section class="space-y-4">
      <h2 class="text-xl font-medium">您可见的博客文章（${posts.length}）</h2>
      <div class="grid-cards">
        ${posts
          .map(
            (p) => `
          <article class="card card-spotlight card-interactive p-6" data-slug="${escapeHtml(p.slug)}" tabindex="0" role="button">
            <div class="flex items-center justify-between text-xs text-muted mb-3">
              <span>${escapeHtml(p.tag)} · ${escapeHtml(p.date)}</span>
              <span class="badge">${p.visibility === "private" ? "已解锁私密" : "公开"}</span>
            </div>
            <h3 class="text-base font-medium mb-2">${escapeHtml(p.title)}</h3>
            <p class="text-sm text-muted">${escapeHtml(p.summary)}</p>
          </article>
        `
          )
          .join("")}
      </div>
    </section>

    <section class="space-y-4">
      <h2 class="text-xl font-medium">您可见的照片墙（${albums.length}）</h2>
      <div class="grid-cards">
        ${albums
          .map(
            (a) => `
          <article class="card p-6">
            <div class="flex items-center justify-between text-xs text-muted mb-3">
              <span>${escapeHtml(a.date)} · ${escapeHtml(a.location || "")}</span>
              <span class="badge">${a.visibility === "private" ? "已解锁私密" : "公开"}</span>
            </div>
            <h3 class="text-base font-medium mb-2">${escapeHtml(a.title)}</h3>
            <p class="text-sm text-muted">${escapeHtml(a.description)}</p>
          </article>
        `
          )
          .join("")}
      </div>
    </section>
  </main>

  <div id="reader-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div class="card modal-panel">
      <div class="reading-progress-track"><div id="reading-progress-bar" class="reading-progress-bar"></div></div>
      <div class="modal-header">
        <span id="modal-meta" class="text-xs text-muted"></span>
        <button id="modal-close" class="btn-ghost text-xs" type="button">关闭 (ESC)</button>
      </div>
      <div id="modal-scroll" class="modal-body-scroll">
        <h2 id="modal-title" class="text-2xl font-semibold tracking-tight mb-6"></h2>
        <div id="modal-body" class="prose"></div>
      </div>
    </div>
  </div>

  <script src="/assets/js/app.js?v=20261212b" defer></script>
  <script type="module" src="/assets/js/cinema-3d.js?v=20261212b"></script>
  <script>
    document.getElementById("logout-btn").addEventListener("click", async () => {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      window.location.href = "/";
    });
  </script>
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
