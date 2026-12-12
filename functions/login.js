import { escapeHtml, safeJsonForScript, sanitizeNextPath } from "./lib/html.js";

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const nextUrl = sanitizeNextPath(url.searchParams.get("next"), "/");
  const user = context.data.user || { authenticated: false, role: "public" };

  // If already logged in and not switching accounts, redirect safely
  if (user.authenticated && url.searchParams.get("switch") !== "1") {
    if (user.role === "owner") {
      return Response.redirect(new URL(nextUrl === "/" ? "/me" : nextUrl, url.origin), 302);
    }
    if (user.role === "friend" && !nextUrl.startsWith("/me")) {
      const dest = nextUrl !== "/" ? nextUrl : (user.permissions?.guestSpace ? "/guest" : "/");
      return Response.redirect(new URL(dest, url.origin), 302);
    }
  }

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>身份验证 · saixie.me</title>
  <link rel="stylesheet" href="/assets/css/main.css" />
</head>
<body class="bg-base text-primary min-h-dvh flex items-center justify-center p-6">
  <main class="card w-full max-w-md p-8">
    <div class="flex items-center justify-between mb-6">
      <a href="/" class="text-sm nav-link">← 返回首页</a>
      <span class="badge">ACCESS GATE</span>
    </div>
    <h1 class="text-2xl font-semibold tracking-tight mb-2">身份验证</h1>
    <p class="text-sm text-muted mb-6">根据您的身份解锁对应可见的博客、照片墙或管理后台。</p>

    ${user.authenticated ? `<p class="text-xs text-muted mb-4">当前已登录为 ${escapeHtml(user.name)}（${escapeHtml(user.role)}），可下方切换身份。</p>` : ""}

    <div class="tab-group mb-6" role="tablist">
      <button id="tab-friend" class="tab-btn active" type="button">朋友登录</button>
      <button id="tab-owner" class="tab-btn" type="button">本人登录</button>
    </div>

    <form id="friend-form" class="space-y-4">
      <div>
        <label class="label" for="friend-email">授权邮箱</label>
        <input id="friend-email" type="email" required autocomplete="email" placeholder="friend@example.com" class="input" />
      </div>
      <div>
        <label class="label" for="friend-code">专属访问口令</label>
        <input id="friend-code" type="password" required autocomplete="current-password" placeholder="输入站长分配的口令" class="input" />
      </div>
      <button type="submit" class="btn-primary w-full">验证并进入</button>
    </form>

    <form id="owner-form" class="space-y-4 hidden">
      <div>
        <label class="label" for="owner-key">本人密钥 (OWNER_ACCESS_KEY)</label>
        <input id="owner-key" type="password" required autocomplete="current-password" placeholder="sx-..." class="input" />
      </div>
      <button type="submit" class="btn-primary w-full">进入 /me 权限后台</button>
    </form>

    <p id="error-msg" class="text-sm text-danger mt-4 hidden" role="alert"></p>
  </main>

  <script>
    const nextUrl = ${safeJsonForScript(nextUrl)};
    const tabFriend = document.getElementById("tab-friend");
    const tabOwner = document.getElementById("tab-owner");
    const friendForm = document.getElementById("friend-form");
    const ownerForm = document.getElementById("owner-form");
    const errorMsg = document.getElementById("error-msg");

    function switchTab(mode) {
      errorMsg.classList.add("hidden");
      if (mode === "owner") {
        tabOwner.classList.add("active");
        tabFriend.classList.remove("active");
        ownerForm.classList.remove("hidden");
        friendForm.classList.add("hidden");
      } else {
        tabFriend.classList.add("active");
        tabOwner.classList.remove("active");
        friendForm.classList.remove("hidden");
        ownerForm.classList.add("hidden");
      }
    }

    tabFriend.addEventListener("click", () => switchTab("friend"));
    tabOwner.addEventListener("click", () => switchTab("owner"));

    if (nextUrl === "/me" || nextUrl.startsWith("/me/")) switchTab("owner");

    async function submitLogin(payload) {
      errorMsg.classList.add("hidden");
      try {
        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          errorMsg.textContent = data.error || "验证失败";
          errorMsg.classList.remove("hidden");
          return;
        }
        const safeTarget = (nextUrl && nextUrl !== "/" && !(data.role === "friend" && (nextUrl === "/me" || nextUrl.startsWith("/me/"))))
          ? nextUrl
          : (data.redirect || "/");
        window.location.href = safeTarget;
      } catch {
        errorMsg.textContent = "网络请求失败，请重试";
        errorMsg.classList.remove("hidden");
      }
    }

    friendForm.addEventListener("submit", (e) => {
      e.preventDefault();
      submitLogin({
        mode: "friend",
        email: document.getElementById("friend-email").value,
        code: document.getElementById("friend-code").value,
      });
    });

    ownerForm.addEventListener("submit", (e) => {
      e.preventDefault();
      submitLogin({
        mode: "owner",
        accessKey: document.getElementById("owner-key").value,
      });
    });
  </script>
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
