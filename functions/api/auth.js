import {
  clearSessionCookie,
  createSessionCookie,
  getPermissionsStore,
  timingSafeEqual,
} from "../lib/auth.js";

const MAX_FAILED_ATTEMPTS = 10;
const RATE_WINDOW_SECONDS = 600; // 10 minutes

async function checkRateLimit(request, env, scope) {
  if (!env.PERMS_KV) return { limited: false, key: null, count: 0 };
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = `ratelimit:v1:${scope}:${ip}`;
  const raw = await env.PERMS_KV.get(key);
  const count = raw ? parseInt(raw, 10) || 0 : 0;
  return { limited: count >= MAX_FAILED_ATTEMPTS, key, count };
}

async function recordFailedAttempt(env, rl) {
  if (!env.PERMS_KV || !rl.key) return;
  await env.PERMS_KV.put(rl.key, String(rl.count + 1), {
    expirationTtl: RATE_WINDOW_SECONDS,
  });
}

async function clearFailedAttempts(env, rl) {
  if (!env.PERMS_KV || !rl.key || rl.count === 0) return;
  await env.PERMS_KV.delete(rl.key);
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const isSecure = new URL(request.url).protocol === "https:";

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "请求体不是合法 JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const action = body.action || "login";

  if (action === "logout") {
    return new Response(JSON.stringify({ ok: true }), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Set-Cookie": clearSessionCookie(isSecure),
      },
    });
  }

  const mode = body.mode === "owner" ? "owner" : body.mode === "friend" ? "friend" : null;
  if (!mode) {
    return new Response(JSON.stringify({ error: "不支持的登录模式" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const rl = await checkRateLimit(request, env, mode);
  if (rl.limited) {
    return new Response(JSON.stringify({ error: "失败次数过多，请 10 分钟后再试" }), {
      status: 429,
      headers: { "Content-Type": "application/json; charset=utf-8", "Retry-After": String(RATE_WINDOW_SECONDS) },
    });
  }

  // Mode A: Owner login via OWNER_ACCESS_KEY
  if (mode === "owner") {
    const key = String(body.accessKey || "").trim();
    if (!env.OWNER_ACCESS_KEY) {
      return new Response(JSON.stringify({ error: "服务端未配置 OWNER_ACCESS_KEY" }), {
        status: 500,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    const ok = Boolean(key) && (await timingSafeEqual(key, env.OWNER_ACCESS_KEY));
    if (!ok) {
      await recordFailedAttempt(env, rl);
      return new Response(JSON.stringify({ error: "本人密钥错误" }), {
        status: 401,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }

    try {
      const cookie = await createSessionCookie(
        { role: "owner", email: (env.OWNER_EMAIL || "teenvision.xie@gmail.com").trim().toLowerCase() },
        env,
        isSecure
      );
      await clearFailedAttempts(env, rl);
      const redirect = body.preferMe ? "/me" : "/";
      return new Response(JSON.stringify({ ok: true, role: "owner", redirect }), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Set-Cookie": cookie,
        },
      });
    } catch {
      return new Response(JSON.stringify({ error: "服务端 SESSION_SECRET 配置异常" }), {
        status: 500,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
  }

  // Mode B: Friend login via Email + Access Code
  const email = String(body.email || "").trim().toLowerCase();
  const code = String(body.code || "").trim();
  if (!email || !code) {
    return new Response(JSON.stringify({ error: "请输入邮箱和专属口令" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const { users } = await getPermissionsStore(env);
  const friend = users[email];
  const validFriend =
    Boolean(friend) &&
    friend.enabled !== false &&
    Boolean(friend.code) &&
    (await timingSafeEqual(code, String(friend.code)));

  if (!validFriend) {
    await recordFailedAttempt(env, rl);
    return new Response(JSON.stringify({ error: "邮箱未授权、已停用或口令无效" }), {
      status: 401,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  try {
    const cookie = await createSessionCookie({ role: "friend", email }, env, isSecure);
    await clearFailedAttempts(env, rl);
    const redirect = "/";
    return new Response(JSON.stringify({ ok: true, role: "friend", redirect }), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Set-Cookie": cookie,
      },
    });
  } catch {
    return new Response(JSON.stringify({ error: "服务端 SESSION_SECRET 配置异常" }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
}
