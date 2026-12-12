import { generateSecureCode, getPermissionsStore, savePermissionsStore } from "../lib/auth.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeStringArray(arr, maxItems = 100) {
  if (!Array.isArray(arr)) return [];
  return [...new Set(arr.filter((v) => typeof v === "string" && v.trim().length > 0).map((v) => v.trim().slice(0, 120)))].slice(0, maxItems);
}

// Owner-only API (enforced by _middleware.js)
export async function onRequestGet(context) {
  const store = await getPermissionsStore(context.env);
  return new Response(JSON.stringify(store), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "请求体不是合法 JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const { users, kvBound } = await getPermissionsStore(env);
  if (!kvBound) {
    return new Response(
      JSON.stringify({ error: "尚未在 Cloudflare Pages 绑定 PERMS_KV 命名空间" }),
      { status: 500, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  const action = String(body.action || "upsert");
  const email = String(body.email || "").trim().toLowerCase();
  const ownerEmail = (env.OWNER_EMAIL || "teenvision.xie@gmail.com").trim().toLowerCase();

  if (!EMAIL_RE.test(email) || email.length > 200) {
    return new Response(JSON.stringify({ error: "请输入有效的邮箱地址" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (email === ownerEmail) {
    return new Response(JSON.stringify({ error: "站长本人邮箱默认拥有最高权限，无需加入朋友列表" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (action === "delete") {
    delete users[email];
    await savePermissionsStore(env, users);
    return new Response(JSON.stringify({ ok: true, users }), {
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (action === "toggle") {
    if (!users[email]) {
      return new Response(JSON.stringify({ error: "该邮箱不在授权列表中" }), {
        status: 404,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    users[email].enabled = !users[email].enabled;
    users[email].updatedAt = new Date().toISOString();
    await savePermissionsStore(env, users);
    return new Response(JSON.stringify({ ok: true, users }), {
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const existing = users[email] || {};
  const rawName = String(body.name || existing.name || email.split("@")[0]).trim().slice(0, 60);
  const requestedCode = String(body.code || "").trim();
  if (requestedCode && (requestedCode.length < 6 || requestedCode.length > 64)) {
    return new Response(JSON.stringify({ error: "自定义口令长度需在 6–64 位之间" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const finalCode = requestedCode || existing.code || generateSecureCode(12);

  users[email] = {
    name: rawName,
    code: finalCode,
    enabled: body.enabled !== undefined ? Boolean(body.enabled) : existing.enabled !== undefined ? existing.enabled : true,
    permissions: {
      guestSpace: body.permissions?.guestSpace !== undefined ? Boolean(body.permissions.guestSpace) : true,
      privateBlog: Boolean(body.permissions?.privateBlog),
      privatePhotos: Boolean(body.permissions?.privatePhotos),
      allowedPosts: sanitizeStringArray(body.permissions?.allowedPosts),
      allowedAlbums: sanitizeStringArray(body.permissions?.allowedAlbums),
    },
    updatedAt: new Date().toISOString(),
  };

  await savePermissionsStore(env, users);
  return new Response(JSON.stringify({ ok: true, users }), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
