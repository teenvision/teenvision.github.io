import { isAllowedHost, resolveUser } from "./lib/auth.js";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cache-Control": "no-store, private, must-revalidate",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...SECURITY_HEADERS,
    },
  });
}

function isSameOriginMutation(request, url) {
  const origin = request.headers.get("Origin");
  if (!origin || origin !== url.origin) {
    return false;
  }
  const secFetchSite = request.headers.get("Sec-Fetch-Site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }
  return true;
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  // 1. Block saixie-me.pages.dev backdoor across ALL Functions routes (/me, /guest, /login, /api/*)
  if (!isAllowedHost(request, env)) {
    return jsonResponse(
      {
        error: "Forbidden",
        message: "Dynamic and protected routes are only accessible via official custom domain.",
      },
      403
    );
  }

  // 2. CSRF & Content-Type guard for all state-changing API requests
  const method = request.method.toUpperCase();
  if (path.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    if (!isSameOriginMutation(request, url)) {
      return jsonResponse({ error: "CSRF validation failed (Origin mismatch)" }, 403);
    }
    const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
    if (!contentType.startsWith("application/json")) {
      return jsonResponse({ error: "Content-Type must be application/json" }, 415);
    }
  }

  // 3. Resolve current user (owner / friend / public)
  const user = await resolveUser(request, env);
  context.data.user = user;

  // 4. Enforce strict owner-only access for /me and /api/perms
  if (path === "/me" || path.startsWith("/me/") || path === "/api/perms" || path.startsWith("/api/perms/")) {
    if (!user.authenticated) {
      if (path.startsWith("/api/")) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      return Response.redirect(new URL(`/login?next=${encodeURIComponent(path)}`, url.origin), 302);
    }
    if (user.role !== "owner") {
      if (path.startsWith("/api/")) {
        return jsonResponse({ error: "Forbidden: owner only" }, 403);
      }
      return new Response("403 Forbidden — 仅站点本人可访问此区域", {
        status: 403,
        headers: { "Content-Type": "text/plain; charset=utf-8", ...SECURITY_HEADERS },
      });
    }
  }

  // 5. Enforce authenticated + guestSpace permission on /guest
  if (path === "/guest" || path.startsWith("/guest/")) {
    if (!user.authenticated) {
      return Response.redirect(new URL(`/login?next=${encodeURIComponent(path)}`, url.origin), 302);
    }
    const canViewGuest = user.role === "owner" || Boolean(user.permissions?.guestSpace);
    if (!canViewGuest) {
      return new Response("403 Forbidden — 站长暂未为您开启 /guest 访客空间权限", {
        status: 403,
        headers: { "Content-Type": "text/plain; charset=utf-8", ...SECURITY_HEADERS },
      });
    }
  }

  // 6. Execute downstream handler & apply security headers (Pages _headers does NOT apply to Functions!)
  const response = await next();
  const newHeaders = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!newHeaders.has(k) || k === "Cache-Control") {
      newHeaders.set(k, v);
    }
  }
  newHeaders.set("X-User-Role", user.role);

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}
