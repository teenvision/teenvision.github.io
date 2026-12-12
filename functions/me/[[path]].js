import { BLOG_POSTS, PHOTO_ALBUMS } from "../lib/catalog.js";
import { escapeHtml } from "../lib/html.js";

export async function onRequestGet(context) {
  const user = context.data.user;
  const privatePosts = BLOG_POSTS.filter((p) => p.visibility === "private");
  const privateAlbums = PHOTO_ALBUMS.filter((a) => a.visibility === "private");

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>/me 权限控制面板 · saixie.me</title>
  <link rel="icon" href="data:," />
  <link rel="stylesheet" href="/assets/css/main.css?v=20261212b" />
</head>
<body class="bg-base text-primary min-h-dvh">
  <canvas id="cinema-canvas" data-cinema-mode="ambient" aria-hidden="true"></canvas>
  <div class="cinema-film-grain" aria-hidden="true"></div>

  <header class="nav-bar scrolled">
    <div class="container flex items-center justify-between">
      <a href="/" class="brand">SAI XIE <span class="badge ml-2">OWNER</span></a>
      <nav class="flex items-center gap-4 text-sm">
        <a href="/" class="nav-link">公开首页</a>
        <a href="/guest" class="nav-link">访客视角预览</a>
        <button id="logout-btn" class="btn-ghost" type="button">退出登录</button>
      </nav>
    </div>
  </header>

  <main class="container page-layer space-y-8" style="padding-top: 6rem; padding-bottom: 4rem;">
    <section class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="eyebrow">PRIVATE CONTROL CENTER</p>
        <h1 class="text-3xl font-semibold mt-1">权限开关管理后台</h1>
        <p class="text-sm text-muted mt-2">当前身份：${escapeHtml(user.email)}（拥有全部公开与私密内容的无条件访问权）</p>
      </div>
      <div id="kv-status" class="badge">正在检查 PERMS_KV...</div>
    </section>

    <section class="grid-two">
      <div class="card p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-medium">新增 / 编辑朋友权限</h2>
          <button id="reset-form-btn" class="btn-ghost text-xs" type="button">清空表单</button>
        </div>
        <form id="perm-form" class="space-y-4">
          <div class="grid-two-tight">
            <div>
              <label class="label" for="f-email">朋友邮箱</label>
              <input id="f-email" type="email" required placeholder="friend@qq.com" class="input" />
            </div>
            <div>
              <label class="label" for="f-name">备注昵称</label>
              <input id="f-name" type="text" maxlength="60" placeholder="例如：室友小王" class="input" />
            </div>
          </div>
          <div>
            <label class="label" for="f-code">专属访问口令（留空则保留原口令或自动生成 12 位安全口令）</label>
            <input id="f-code" type="text" maxlength="64" placeholder="自动生成 12 位加密随机口令" class="input" />
          </div>

          <div class="divider"></div>
          <p class="text-xs text-muted uppercase tracking-wider">板块级权限开关</p>
          <div class="space-y-2 text-sm">
            <label class="check-row"><input id="p-guest" type="checkbox" checked /> 允许访问 /guest 访客专属页</label>
            <label class="check-row"><input id="p-blog" type="checkbox" /> 解锁全部「私密博客」</label>
            <label class="check-row"><input id="p-photos" type="checkbox" /> 解锁全部「私密照片墙」</label>
          </div>

          <div class="divider"></div>
          <p class="text-xs text-muted uppercase tracking-wider">单篇 / 单组精细放行（按需勾选）</p>
          <div class="space-y-2 text-sm">
            ${privatePosts
              .map(
                (p) =>
                  `<label class="check-row"><input class="p-post" type="checkbox" value="${escapeHtml(p.slug)}" /> 博客：${escapeHtml(p.title)}</label>`
              )
              .join("")}
            ${privateAlbums
              .map(
                (a) =>
                  `<label class="check-row"><input class="p-album" type="checkbox" value="${escapeHtml(a.id)}" /> 相册：${escapeHtml(a.title)}</label>`
              )
              .join("")}
          </div>

          <button type="submit" class="btn-primary w-full mt-2">保存权限（实时写入 KV）</button>
          <p id="form-msg" class="text-sm text-muted"></p>
        </form>
      </div>

      <div class="card p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-medium">已授权朋友列表</h2>
          <button id="refresh-btn" class="btn-ghost text-xs" type="button">刷新</button>
        </div>
        <div id="users-list" class="space-y-3 text-sm text-muted">加载中...</div>
      </div>
    </section>
  </main>

  <script>
    const kvStatus = document.getElementById("kv-status");
    const usersList = document.getElementById("users-list");
    const formMsg = document.getElementById("form-msg");
    let currentUsers = {};

    function esc(v) {
      return String(v ?? "").replace(/[&<>"']/g, (ch) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      }[ch]));
    }

    function fillForm(email, u) {
      document.getElementById("f-email").value = email;
      document.getElementById("f-name").value = u.name || "";
      document.getElementById("f-code").value = "";
      document.getElementById("p-guest").checked = Boolean(u.permissions?.guestSpace);
      document.getElementById("p-blog").checked = Boolean(u.permissions?.privateBlog);
      document.getElementById("p-photos").checked = Boolean(u.permissions?.privatePhotos);
      const allowedPosts = new Set(u.permissions?.allowedPosts || []);
      const allowedAlbums = new Set(u.permissions?.allowedAlbums || []);
      document.querySelectorAll(".p-post").forEach((el) => { el.checked = allowedPosts.has(el.value); });
      document.querySelectorAll(".p-album").forEach((el) => { el.checked = allowedAlbums.has(el.value); });
      formMsg.textContent = "已载入 " + email + " 的当前配置，修改后点击保存即可更新。";
    }

    function resetForm() {
      document.getElementById("perm-form").reset();
      document.getElementById("p-guest").checked = true;
      formMsg.textContent = "";
    }

    async function loadPerms() {
      const res = await fetch("/api/perms");
      const data = await res.json();
      kvStatus.textContent = data.kvBound ? "PERMS_KV 已连接" : "未绑定 PERMS_KV（请在 Cloudflare 绑定）";
      currentUsers = data.users || {};
      renderUsers(currentUsers);
    }

    function renderUsers(users) {
      const entries = Object.entries(users);
      if (entries.length === 0) {
        usersList.innerHTML = '<p class="text-muted">暂未添加授权朋友，可在左侧表单新增。</p>';
        return;
      }
      usersList.innerHTML = entries.map(([email, u]) => {
        const badges = [];
        if (u.enabled === false) badges.push("已停用");
        if (u.permissions?.guestSpace) badges.push("访客页");
        if (u.permissions?.privateBlog) badges.push("全部私密博客");
        if (u.permissions?.privatePhotos) badges.push("全部私密照片");
        if (u.permissions?.allowedPosts?.length) badges.push("单篇博客×" + u.permissions.allowedPosts.length);
        if (u.permissions?.allowedAlbums?.length) badges.push("单组相册×" + u.permissions.allowedAlbums.length);
        return \`
          <div class="user-item">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="font-medium text-primary">\${esc(u.name || email)} <span class="text-xs text-muted">(\${esc(email)})</span></div>
                <div class="text-xs text-muted mt-1">口令：<code class="code-inline">\${esc(u.code)}</code></div>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <button class="btn-ghost text-xs" type="button" data-copy="\${esc(email)}">复制口令</button>
                <button class="btn-ghost text-xs" type="button" data-edit="\${esc(email)}">编辑</button>
                <button class="btn-ghost text-xs" type="button" data-toggle="\${esc(email)}">\${u.enabled === false ? "恢复" : "停用"}</button>
                <button class="btn-danger text-xs" type="button" data-del="\${esc(email)}">移除</button>
              </div>
            </div>
            <div class="flex flex-wrap gap-1.5 mt-3">
              \${badges.map(b => '<span class="badge">' + esc(b) + '</span>').join("")}
            </div>
          </div>
        \`;
      }).join("");

      usersList.querySelectorAll("[data-copy]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const email = btn.getAttribute("data-copy");
          const u = currentUsers[email];
          if (!u) return;
          const text = "入口：https://saixie.me/login\\n邮箱：" + email + "\\n口令：" + u.code;
          await navigator.clipboard?.writeText(text);
          btn.textContent = "已复制";
          setTimeout(() => { btn.textContent = "复制口令"; }, 1500);
        });
      });

      usersList.querySelectorAll("[data-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const email = btn.getAttribute("data-edit");
          if (currentUsers[email]) fillForm(email, currentUsers[email]);
        });
      });

      usersList.querySelectorAll("[data-toggle]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const email = btn.getAttribute("data-toggle");
          await fetch("/api/perms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle", email }),
          });
          loadPerms();
        });
      });

      usersList.querySelectorAll("[data-del]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const email = btn.getAttribute("data-del");
          if (!confirm("确认移除 " + email + " 的全部访问权限吗？")) return;
          await fetch("/api/perms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete", email }),
          });
          loadPerms();
        });
      });
    }

    document.getElementById("perm-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      formMsg.textContent = "正在保存...";
      const allowedPosts = [...document.querySelectorAll(".p-post:checked")].map((el) => el.value);
      const allowedAlbums = [...document.querySelectorAll(".p-album:checked")].map((el) => el.value);
      const res = await fetch("/api/perms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert",
          email: document.getElementById("f-email").value,
          name: document.getElementById("f-name").value,
          code: document.getElementById("f-code").value,
          permissions: {
            guestSpace: document.getElementById("p-guest").checked,
            privateBlog: document.getElementById("p-blog").checked,
            privatePhotos: document.getElementById("p-photos").checked,
            allowedPosts,
            allowedAlbums,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        formMsg.textContent = "保存失败：" + (data.error || "未知错误");
        return;
      }
      formMsg.textContent = "已实时写入 Cloudflare KV！";
      currentUsers = data.users || {};
      renderUsers(currentUsers);
    });

    document.getElementById("reset-form-btn").addEventListener("click", resetForm);
    document.getElementById("refresh-btn").addEventListener("click", loadPerms);
    document.getElementById("logout-btn").addEventListener("click", async () => {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      window.location.href = "/";
    });

    loadPerms();
  </script>
  <script type="module" src="/assets/js/cinema-3d.js?v=20261212b"></script>
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
