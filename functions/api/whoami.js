export async function onRequestGet(context) {
  const user = context.data.user || {
    authenticated: false,
    role: "public",
    name: "访客",
    permissions: {},
  };

  return new Response(
    JSON.stringify({
      authenticated: user.authenticated,
      role: user.role,
      name: user.name,
      email: user.authenticated ? user.email : null,
      permissions: user.permissions,
    }),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
    }
  );
}
