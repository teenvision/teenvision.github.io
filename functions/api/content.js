import { filterContentForUser } from "../lib/catalog.js";

export async function onRequestGet(context) {
  const user = context.data.user || { authenticated: false, role: "public", permissions: {} };
  const filtered = filterContentForUser(user);

  return new Response(
    JSON.stringify({
      role: user.role,
      ...filtered,
    }),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
    }
  );
}
