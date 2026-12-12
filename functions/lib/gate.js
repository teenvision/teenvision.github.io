import { escapeHtml, safeJsonForScript, sanitizeNextPath } from "./html.js";

export function renderGatePage(rawNext = "/", user = null) {
  const nextUrl = sanitizeNextPath(rawNext, "/");
  const isAuthed = Boolean(user && user.authenticated);

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>私有空间 · saixie.me</title>
  <meta name="robots" content="noindex, nofollow" />
  <link rel="icon" href="data:," />
  <link rel="stylesheet" href="/assets/gate/gate.css?v=20261212b" />
</head>
<body>
  <canvas id="gate-canvas" aria-hidden="true"></canvas>
  <div class="gate-grain" aria-hidden="true"></div>
  <div class="gate-vignette" aria-hidden="true"></div>

  <div class="cinema-hud cinema-hud-top" aria-hidden="true">
    <span>SAIXIE.ME // PRIVATE ARCHIVE</span>
    <span>SCENE 00 · OBSIDIAN VAULT</span>
  </div>

  <main class="gate-shell">
    <section class="gate-card" aria-labelledby="gate-heading">
      <div class="gate-kicker">
        <span class="kicker-dot" aria-hidden="true"></span>
        <span>PRIVATE PERSONAL SPACE · ACCESS REQUIRED</span>
      </div>

      <h1 id="gate-heading" class="gate-title">这是个人私有网页</h1>

      <p class="gate-desc">
        本站点为私人空间，未验证访客无法查看任何内容。如果您是
        <a href="mailto:hi@saixie.me" class="mail-inline">hi@saixie.me</a>
        的朋友，请向该邮箱发送验证申请，确认后即可获取专属访问口令。
      </p>

      <div class="mail-actions">
        <a
          href="mailto:hi@saixie.me?subject=%E7%94%B3%E8%AF%B7%E8%AE%BF%E9%97%AE%20saixie.me&body=%E4%BD%A0%E5%A5%BD%EF%BC%8C%E6%88%91%E6%98%AF%E4%BD%A0%E7%9A%84%E6%9C%8B%E5%8F%8B%EF%BC%8C%E5%B8%8C%E6%9C%9B%E7%94%B3%E8%AF%B7%E8%AE%BF%E9%97%AE%20saixie.me%E3%80%82"
          class="btn-mail"
        >发送邮件至 hi@saixie.me</a>
        <button id="copy-mail-btn" type="button" class="btn-outline" data-email="hi@saixie.me">复制邮箱</button>
      </div>

      ${
        isAuthed
          ? `<div class="authed-banner">
               <span>当前已登录为 <strong>${escapeHtml(user.name)}</strong>（${escapeHtml(user.role)}）</span>
               <a href="/" class="banner-link">直接进入主页 →</a>
             </div>`
          : ""
      }

      <div class="gate-divider"></div>

      <div class="tab-group" role="tablist" aria-label="选择验证方式">
        <button id="tab-friend" class="tab-btn active" type="button" role="tab" aria-selected="true">朋友验证</button>
        <button id="tab-owner" class="tab-btn" type="button" role="tab" aria-selected="false">站长本人</button>
      </div>

      <form id="friend-form" class="gate-form">
        <div class="field">
          <label class="label" for="friend-email">授权邮箱</label>
          <input id="friend-email" type="email" required autocomplete="email" placeholder="friend@example.com" class="input" />
        </div>
        <div class="field">
          <label class="label" for="friend-code">专属访问口令</label>
          <input id="friend-code" type="password" required autocomplete="current-password" placeholder="输入站长回信提供的访问口令" class="input" />
        </div>
        <button id="friend-submit" type="submit" class="btn-submit">验证并解锁空间</button>
      </form>

      <form id="owner-form" class="gate-form hidden">
        <div class="field">
          <label class="label" for="owner-key">站长密钥 (OWNER_ACCESS_KEY)</label>
          <input id="owner-key" type="password" required autocomplete="current-password" placeholder="sx-..." class="input" />
        </div>
        <label class="check-line">
          <input id="owner-prefer-me" type="checkbox" />
          <span>登录后直达 /me 权限控制面板</span>
        </label>
        <button id="owner-submit" type="submit" class="btn-submit">解锁站长视角</button>
      </form>

      <p id="error-msg" class="gate-error hidden" role="alert"></p>
    </section>
  </main>

  <div class="cinema-hud cinema-hud-bottom" aria-hidden="true">
    <span>3D WEBGL · PROTECTED EDGE GATE</span>
    <span id="gate-webgl-status">THREE.JS VOLUMETRIC ENGINE</span>
  </div>

  <script type="module" src="/assets/gate/gate-3d.js?v=20261212b"></script>
  <script>
    const nextUrl = ${safeJsonForScript(nextUrl)};
    const tabFriend = document.getElementById("tab-friend");
    const tabOwner = document.getElementById("tab-owner");
    const friendForm = document.getElementById("friend-form");
    const ownerForm = document.getElementById("owner-form");
    const errorMsg = document.getElementById("error-msg");
    const copyMailBtn = document.getElementById("copy-mail-btn");
    const preferMeBox = document.getElementById("owner-prefer-me");

    if (copyMailBtn) {
      copyMailBtn.addEventListener("click", async () => {
        const email = copyMailBtn.getAttribute("data-email") || "hi@saixie.me";
        try {
          await navigator.clipboard?.writeText(email);
          copyMailBtn.textContent = "已复制 hi@saixie.me";
        } catch {
          copyMailBtn.textContent = "hi@saixie.me";
        }
        setTimeout(() => { copyMailBtn.textContent = "复制邮箱"; }, 1800);
      });
    }

    function switchTab(mode) {
      errorMsg.classList.add("hidden");
      if (mode === "owner") {
        tabOwner.classList.add("active");
        tabOwner.setAttribute("aria-selected", "true");
        tabFriend.classList.remove("active");
        tabFriend.setAttribute("aria-selected", "false");
        ownerForm.classList.remove("hidden");
        friendForm.classList.add("hidden");
      } else {
        tabFriend.classList.add("active");
        tabFriend.setAttribute("aria-selected", "true");
        tabOwner.classList.remove("active");
        tabOwner.setAttribute("aria-selected", "false");
        friendForm.classList.remove("hidden");
        ownerForm.classList.add("hidden");
      }
    }

    tabFriend.addEventListener("click", () => switchTab("friend"));
    tabOwner.addEventListener("click", () => switchTab("owner"));

    if (nextUrl === "/me" || nextUrl.startsWith("/me/")) {
      switchTab("owner");
      if (preferMeBox) preferMeBox.checked = true;
    }

    async function submitLogin(payload, btn) {
      errorMsg.classList.add("hidden");
      const origText = btn ? btn.textContent : "";
      if (btn) { btn.disabled = true; btn.textContent = "正在验证..."; }
      try {
        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          errorMsg.textContent = data.error || "验证失败，请检查邮箱或口令";
          errorMsg.classList.remove("hidden");
          if (btn) { btn.disabled = false; btn.textContent = origText; }
          return;
        }
        if (btn) btn.textContent = "空间解锁中...";
        if (typeof window.__GATE_WARP__ === "function") {
          await Promise.race([
            window.__GATE_WARP__(),
            new Promise((r) => setTimeout(r, 650)),
          ]);
        }
        const safeTarget =
          nextUrl &&
          nextUrl !== "/" &&
          !(data.role === "friend" && (nextUrl === "/me" || nextUrl.startsWith("/me/")))
            ? nextUrl
            : (data.redirect || "/");
        window.location.href = safeTarget;
      } catch {
        errorMsg.textContent = "网络请求失败，请重试";
        errorMsg.classList.remove("hidden");
        if (btn) { btn.disabled = false; btn.textContent = origText; }
      }
    }

    friendForm.addEventListener("submit", (e) => {
      e.preventDefault();
      submitLogin(
        {
          mode: "friend",
          email: document.getElementById("friend-email").value,
          code: document.getElementById("friend-code").value,
        },
        document.getElementById("friend-submit")
      );
    });

    ownerForm.addEventListener("submit", (e) => {
      e.preventDefault();
      submitLogin(
        {
          mode: "owner",
          accessKey: document.getElementById("owner-key").value,
          preferMe: Boolean(preferMeBox && preferMeBox.checked),
        },
        document.getElementById("owner-submit")
      );
    });
  </script>
</body>
</html>`;

  return html;
}
