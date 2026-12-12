// Pure Web Crypto authentication library for Cloudflare Pages Functions
// Supports both:
//   1. HMAC-SHA256 signed HttpOnly session cookies (OWNER_ACCESS_KEY / Friend invite code + SESSION_SECRET)
//   2. Cloudflare Zero Trust Access RS256 JWT (Cf-Access-Jwt-Assertion, matched by kid with key-rotation refresh)

const COOKIE_NAME = "saixie_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// --- Base64URL helpers ---
function toBase64Url(bytes) {
  let binary = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str) {
  if (typeof str !== "string" || str.length % 4 === 1) {
    throw new Error("Invalid base64url length");
  }
  const padLen = (4 - (str.length % 4)) % 4;
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// Length-invariant constant-time string comparison via SHA-256 digest comparison
export async function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

// Cryptographically secure unambiguous invite code generator (12 chars)
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

export function generateSecureCode(length = 12) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

// --- Hostname whitelist check (blocks saixie-me.pages.dev backdoor) ---
export function isAllowedHost(request, env) {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();

  // Allow localhost ONLY when DEV_MODE=true in local .dev.vars
  if (env.DEV_MODE === "true" && (host === "localhost" || host === "127.0.0.1")) {
    return true;
  }

  const allowedRaw = env.ALLOWED_HOSTS || "saixie.me,www.saixie.me";
  const allowedList = allowedRaw
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  return allowedList.includes(host);
}

// --- HMAC-SHA256 Session Cookie ---
async function getHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function createSessionCookie(payload, env, isSecure = true) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 16) {
    throw new Error("SESSION_SECRET is missing or too short");
  }
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const body = toBase64Url(encoder.encode(JSON.stringify(fullPayload)));
  const key = await getHmacKey(env.SESSION_SECRET);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  const token = `${body}.${toBase64Url(sig)}`;

  const parts = [
    `${COOKIE_NAME}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookie(isSecure = true) {
  const parts = [
    `${COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) map[k] = v;
  }
  return map;
}

export async function verifySessionCookie(request, env) {
  if (!env.SESSION_SECRET) return null;
  const cookies = parseCookies(request.headers.get("Cookie"));
  const token = cookies[COOKIE_NAME];
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [body, sigB64] = parts;

  try {
    const key = await getHmacKey(env.SESSION_SECRET);
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify("HMAC", key, sigBytes, encoder.encode(body));
    if (!valid) return null;

    const payload = JSON.parse(decoder.decode(fromBase64Url(body)));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== "number" || payload.exp <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

// --- Cloudflare Access RS256 JWT verification (by kid + forced refresh on rotation) ---
let cachedCerts = { teamDomain: "", fetchedAt: 0, lastForceRefresh: 0, keys: [] };

async function getAccessJwks(teamDomain, forceRefresh = false) {
  const now = Date.now();
  const sameDomain = cachedCerts.teamDomain === teamDomain;
  const cacheFresh = sameDomain && cachedCerts.keys.length > 0 && now - cachedCerts.fetchedAt < 5 * 60 * 1000;

  if (!forceRefresh && cacheFresh) {
    return cachedCerts.keys;
  }
  // Cooldown forced refresh to 10s to prevent DoS via fake kid values
  if (forceRefresh && sameDomain && now - cachedCerts.lastForceRefresh < 10 * 1000) {
    return cachedCerts.keys;
  }

  const resp = await fetch(`${teamDomain}/cdn-cgi/access/certs`);
  if (!resp.ok) return sameDomain ? cachedCerts.keys : [];
  const data = await resp.json();
  cachedCerts = {
    teamDomain,
    fetchedAt: now,
    lastForceRefresh: forceRefresh ? now : cachedCerts.lastForceRefresh,
    keys: Array.isArray(data.keys) ? data.keys : [],
  };
  return cachedCerts.keys;
}

export async function verifyAccessJwt(request, env) {
  const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!jwt || !env.TEAM_DOMAIN || !env.POLICY_AUD) return null;

  const parts = jwt.split(".");
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(decoder.decode(fromBase64Url(parts[0])));
    const payload = JSON.parse(decoder.decode(fromBase64Url(parts[1])));
    const sigBytes = fromBase64Url(parts[2]);

    // Strictly verify RS256 algorithm and kid presence
    if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);
    const teamDomain = env.TEAM_DOMAIN.replace(/\/$/, "");
    const validAuds = env.POLICY_AUD.split(",").map((s) => s.trim()).filter(Boolean);

    if (payload.iss !== teamDomain) return null;
    const tokenAuds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!tokenAuds.some((a) => validAuds.includes(a))) return null;
    if (typeof payload.exp !== "number" || payload.exp <= now) return null;
    if (typeof payload.nbf === "number" && payload.nbf > now + 60) return null;

    let keys = await getAccessJwks(teamDomain, false);
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      // Handle 6-week Cloudflare Access key rotation without 5-minute outage
      keys = await getAccessJwks(teamDomain, true);
      jwk = keys.find((k) => k.kid === header.kid);
    }
    if (!jwk) return null;

    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const verified = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      sigBytes,
      encoder.encode(`${parts[0]}.${parts[1]}`)
    );
    if (!verified) return null;

    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (!email) return null;

    return {
      email,
      source: "cloudflare_access",
    };
  } catch {
    return null;
  }
}

// --- Unified Identity & KV Permissions Resolution ---
const PERMS_KV_KEY = "perms:v1:users";

export async function getPermissionsStore(env) {
  if (!env.PERMS_KV) return { users: {}, kvBound: false };
  const raw = await env.PERMS_KV.get(PERMS_KV_KEY, "json");
  return { users: raw && typeof raw === "object" ? raw : {}, kvBound: true };
}

export async function savePermissionsStore(env, users) {
  if (!env.PERMS_KV) {
    throw new Error("PERMS_KV binding is missing. Please bind PERMS_KV in Cloudflare Pages Settings.");
  }
  await env.PERMS_KV.put(PERMS_KV_KEY, JSON.stringify(users));
}

export async function resolveUser(request, env) {
  const ownerEmail = (env.OWNER_EMAIL || "teenvision.xie@gmail.com").trim().toLowerCase();

  try {
    // 1. Try Cloudflare Access JWT first
    const accessIdentity = await verifyAccessJwt(request, env);
    if (accessIdentity && accessIdentity.email) {
      if (accessIdentity.email === ownerEmail) {
        return {
          authenticated: true,
          role: "owner",
          email: ownerEmail,
          name: "Sai Xie (本人)",
          authSource: "cloudflare_access",
          permissions: { all: true, guestSpace: true, privateBlog: true, privatePhotos: true },
        };
      }
      const { users } = await getPermissionsStore(env);
      const friend = users[accessIdentity.email];
      if (friend && friend.enabled !== false) {
        return {
          authenticated: true,
          role: "friend",
          email: accessIdentity.email,
          name: friend.name || accessIdentity.email,
          authSource: "cloudflare_access",
          permissions: friend.permissions || {},
        };
      }
    }

    // 2. Try signed HttpOnly Session Cookie
    const session = await verifySessionCookie(request, env);
    if (session) {
      if (session.role === "owner") {
        return {
          authenticated: true,
          role: "owner",
          email: ownerEmail,
          name: "Sai Xie (本人)",
          authSource: "session_cookie",
          permissions: { all: true, guestSpace: true, privateBlog: true, privatePhotos: true },
        };
      }
      if (session.role === "friend" && typeof session.email === "string") {
        const email = session.email.trim().toLowerCase();
        const { users } = await getPermissionsStore(env);
        const friend = users[email];
        // Re-check KV on every request so disabling/revoking a friend takes effect immediately
        if (friend && friend.enabled !== false) {
          return {
            authenticated: true,
            role: "friend",
            email,
            name: friend.name || email,
            authSource: "session_cookie",
            permissions: friend.permissions || {},
          };
        }
      }
    }
  } catch {
    // Fail-closed: any unexpected auth/KV failure drops to public visitor
  }

  return {
    authenticated: false,
    role: "public",
    email: null,
    name: "访客",
    authSource: "none",
    permissions: {},
  };
}
