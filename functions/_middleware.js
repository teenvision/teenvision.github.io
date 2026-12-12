import { isAllowedHost, resolveUser } from "./lib/auth.js";
import { renderGatePage } from "./lib/gate.js";
import { sanitizeNextPath } from "./lib/html.js";

const BASE_SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

const NO_STORE_SECURITY_HEADERS = {
  ...BASE_SECURITY_HEADERS,
  "Cache-Control": "no-store, private, must-revalidate",
  Vary: "Cookie",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...NO_STORE_SECURITY_HEADERS,
    },
  });
}

function redirectResponse(location) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      ...NO_STORE_SECURITY_HEADERS,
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

  // 1. Block saixie-me.pages.dev backdoor across ALL Functions routes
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

  // 4. Full-site access lock when unauthenticated
  if (!user.authenticated) {
    if (path === "/favicon.ico") {
      return new Response(null, { status: 204, headers: NO_STORE_SECURITY_HEADERS });
    }

    // Allow auth & session probe endpoints through
    if (path === "/api/auth" || path === "/api/whoami") {
      const res = await next();
      const hdrs = new Headers(res.headers);
      for (const [k, v] of Object.entries(NO_STORE_SECURITY_HEADERS)) {
        hdrs.set(k, v);
      }
      hdrs.set("X-User-Role", "public");
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: hdrs });
    }

    // Reject all other /api/* requests with 401
    if (path.startsWith("/api/")) {
      return jsonResponse({ error: "Unauthorized — 请先完成身份验证" }, 401);
    }

    // Reject all non-gate static assets & data files with 401
    const isPublicGateAsset = path.startsWith("/assets/gate/");
    const isProtectedAsset =
      (path.startsWith("/assets/") && !isPublicGateAsset) ||
      (/\.(js|mjs|css|webp|png|jpe?g|gif|svg|json|woff2?|pdf|map)$/i.test(path) && path !== "/robots.txt");

    if (isProtectedAsset) {
      return new Response("401 Unauthorized — 请先通过身份验证", {
        status: 401,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          ...NO_STORE_SECURITY_HEADERS,
        },
      });
    }

    // Serve the 3D Cinematic Private Gate directly on / and /login
    if (path === "/" || path === "/index.html" || path === "/login" || path === "/login/") {
      const nextUrl = sanitizeNextPath(url.searchParams.get("next"), "/");
      return new Response(renderGatePage(nextUrl, user), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          ...NO_STORE_SECURITY_HEADERS,
          "X-User-Role": "public",
        },
      });
    }

    // Redirect all other unauthenticated routes (/me, /guest, /blog.html, /gallery.html, etc.) to Gate
    const targetNext = sanitizeNextPath(path + url.search, "/");
    return redirectResponse(new URL(`/?next=${encodeURIComponent(targetNext)}`, url.origin).toString());
  }

  // 5. Enforce strict owner-only access for /me and /api/perms
  if (path === "/me" || path.startsWith("/me/") || path === "/api/perms" || path.startsWith("/api/perms/")) {
    if (user.role !== "owner") {
      if (path.startsWith("/api/")) {
        return jsonResponse({ error: "Forbidden: owner only" }, 403);
      }
      return new Response("403 Forbidden — 仅站点本人可访问此区域", {
        status: 403,
        headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE_SECURITY_HEADERS },
      });
    }
  }

  // 6. Enforce guestSpace permission on /guest
  if (path === "/guest" || path.startsWith("/guest/")) {
    const canViewGuest = user.role === "owner" || Boolean(user.permissions?.guestSpace);
    if (!canViewGuest) {
      return new Response("403 Forbidden — 站长暂未为您开启 /guest 访客空间权限", {
        status: 403,
        headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE_SECURITY_HEADERS },
      });
    }
  }

  // 7. Execute downstream handler & apply private/no-store headers (never public CDN cache for gated content!)
  const response = await next();
  const newHeaders = new Headers(response.headers);

  if (path.startsWith("/assets/") && !path.startsWith("/assets/gate/")) {
    for (const [k, v] of Object.entries(BASE_SECURITY_HEADERS)) {
      if (!newHeaders.has(k)) newHeaders.set(k, v);
    }
    newHeaders.set("Cache-Control", "private, max-age=600");
    newHeaders.set("Vary", "Cookie");
  } else {
    for (const [k, v] of Object.entries(NO_STORE_SECURITY_HEADERS)) {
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
