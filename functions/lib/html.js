// Safe HTML & redirect sanitization helpers for Pages Functions

const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function safeJsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function sanitizeNextPath(rawNext, fallback = "/") {
  if (typeof rawNext !== "string") return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  if (/[\r\n\x00-\x1f]/.test(trimmed)) {
    return fallback;
  }
  try {
    const testUrl = new URL(trimmed, "https://saixie.me");
    if (testUrl.origin !== "https://saixie.me") return fallback;
    return testUrl.pathname + testUrl.search + testUrl.hash;
  } catch {
    return fallback;
  }
}
