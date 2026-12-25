/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Ø§Ù„Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export const API_URL = import.meta.env.VITE_API_URL || "";
export const DISCORD_INVITE =
  import.meta.env.VITE_DISCORD_INVITE || "https://discord.gg/adfCDEkSp";

export const SOCIALS = [
  { name: "Discord", url: DISCORD_INVITE },
  { name: "YouTube", url: import.meta.env.VITE_YOUTUBE_URL || "" },
  { name: "X", url: import.meta.env.VITE_X_URL || "" },
  { name: "Instagram", url: import.meta.env.VITE_INSTAGRAM_URL || "" },
].filter((item) => item.url);

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Ø·Ù„Ø¨Ø§Øª Ø§Ù„Ø®Ø§Ø¯Ù… â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export async function api(path, { method = "GET", body } = {}) {
  try {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      credentials: "include",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok && data?.success !== false, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: { message: "Network error" } };
  }
}

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ ØªÙ†Ø³ÙŠÙ‚ â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export const money = (value) => Number(value || 0).toFixed(2);

export function formatDate(value, lang, withTime = true) {
  if (!value) return "â€”";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(lang === "ar" ? "ar" : "en", {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
  });
}

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Ø­Ø§Ù„Ø§Øª Ø§Ù„Ø·Ù„Ø¨ â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export const STATUS_KEYS = ["pending", "processing", "completed", "rejected"];
export const STATUS_LABELS = {
  pending: ["Pending", "Ù‚ÙŠØ¯ Ø§Ù„Ø§Ù†ØªØ¸Ø§Ø±"],
  processing: ["Processing", "Ù‚ÙŠØ¯ Ø§Ù„ØªÙ†ÙÙŠØ°"],
  completed: ["Completed", "Ù…ÙƒØªÙ…Ù„"],
  rejected: ["Rejected", "Ù…Ø±ÙÙˆØ¶"],
};

export function statusKey(raw) {
  const s = String(raw || "").toLowerCase();
  if (["completed", "complete", "paid", "confirmed", "delivered", "done"].includes(s)) return "completed";
  if (["processing", "in_progress", "review"].includes(s)) return "processing";
  if (["rejected", "cancelled", "canceled", "failed", "refunded", "declined"].includes(s)) return "rejected";
  return "pending";
}

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Ø§Ù„ØµÙˆØ± â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export const FALLBACK_IMAGE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#1E1F24"/><text x="200" y="165" text-anchor="middle" fill="#C8CBD0" font-family="sans-serif" font-size="44" font-weight="800">VLS</text></svg>'
  );

export const DEFAULT_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="#1E1F24"/><circle cx="48" cy="37" r="15" fill="#C8CBD0"/><path d="M18 90c0-17 13-29 30-29s30 12 30 29z" fill="#C8CBD0"/></svg>'
  );

export const hideBrokenImage = (event) => {
  event.currentTarget.onerror = null;
  event.currentTarget.src = FALLBACK_IMAGE;
};
export const hideBrokenAvatar = (event) => {
  event.currentTarget.onerror = null;
  event.currentTarget.src = DEFAULT_AVATAR;
};

const FOCUS = ["18% 50%", "78% 18%", "62% 90%", "40% 30%"];
export const imgSrc = (product) => {
  const raw = product?.image ? String(product.image).replace(/^\/public\//, "/") : "";
  return raw && raw !== "/logo.png" ? raw : "/banner.jpg";
};
export const imgFocus = (product) =>
  imgSrc(product).endsWith("banner.jpg")
    ? FOCUS[Number(product?.id || 0) % FOCUS.length]
    : "center";

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Ø§Ù„ØªÙˆØ¬ÙŠÙ‡ (hash routing) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const PAGES = ["product", "orders", "account", "wishlist", "admin", "security"];
export function parseRoute(hash = window.location.hash) {
  if (!hash.startsWith("#/")) return { name: "home" };
  const [name, param] = hash.slice(2).split("/").map((part) => decodeURIComponent(part || ""));
  return PAGES.includes(name) ? { name, param: param || null } : { name: "home" };
}

