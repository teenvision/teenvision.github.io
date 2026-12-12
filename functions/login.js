import { renderGatePage } from "./lib/gate.js";
import { sanitizeNextPath } from "./lib/html.js";

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const nextUrl = sanitizeNextPath(url.searchParams.get("next"), "/");
  const user = context.data.user || { authenticated: false, role: "public" };

  if (user.authenticated && url.searchParams.get("switch") !== "1") {
    if (user.role === "owner") {
      return Response.redirect(new URL(nextUrl === "/" ? "/me" : nextUrl, url.origin), 302);
    }
    if (user.role === "friend" && !nextUrl.startsWith("/me")) {
      const dest = nextUrl !== "/" ? nextUrl : "/";
      return Response.redirect(new URL(dest, url.origin), 302);
    }
  }

  return new Response(renderGatePage(nextUrl, user), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
