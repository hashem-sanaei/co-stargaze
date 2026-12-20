const DEFAULT_WEBAPP_URL = "https://hashem-sanaei.github.io/co-stargaze/";

const GUIDE_TEXT = [
  "Welcome to Co-Stargaze!",
  "",
  "Explore the live night sky together with one friend:",
  "• Drag to pan, pinch or scroll to zoom, and tap any object to inspect it.",
  "• Tap Invite → Create Room and share the 4-digit code or link.",
  "• Once connected, tap Sync View or double-tap to send a shared meteor.",
  "• Try Draw to connect stars, Satellites for live orbits, Night Vision, and AR Mode.",
  "",
  'Tip: If camera or motion sensors are blocked in Telegram, tap "Open in Browser".',
  "",
  "Tap the button below to launch the sky:",
].join("\n");

function parseRoomCode(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/^room[_-]?/i, "");
  return /^\d{4}$/.test(cleaned) ? cleaned : "";
}

function buildWebAppUrl(baseUrl, roomCode) {
  const url = new URL(baseUrl || DEFAULT_WEBAPP_URL);
  if (roomCode) url.searchParams.set("room", roomCode);
  return url.toString();
}

function timingSafeEqual(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

async function telegramApi(token, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Telegram ${method} failed (${res.status}): ${body}`);
  }
  return res.json();
}

async function sendGuide(env, chatId, roomCode) {
  const webAppUrl = buildWebAppUrl(env.WEBAPP_URL, roomCode);
  await telegramApi(env.BOT_TOKEN, "sendMessage", {
    chat_id: chatId,
    text: GUIDE_TEXT,
    reply_markup: {
      inline_keyboard: [
        [{ text: "Open Co-Stargaze", web_app: { url: webAppUrl } }],
      ],
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("Co-Stargaze bot webhook is running.", { status: 200 });
    }

    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    if (!env.BOT_TOKEN || !env.WEBHOOK_SECRET) {
      return new Response("Missing required secrets", { status: 500 });
    }

    const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
    if (!timingSafeEqual(secret, env.WEBHOOK_SECRET)) {
      return new Response("Unauthorized", { status: 401 });
    }

    let update;
    try {
      update = await request.json();
    } catch {
      return new Response("Bad Request", { status: 400 });
    }

    const message = update?.message;
    if (!message || message.chat?.type !== "private") {
      return new Response("ok", { status: 200 });
    }

    const chatId = message.chat.id;
    const text = typeof message.text === "string" ? message.text.trim() : "";

    // Store chat_id in optional KV namespace so future announcements can reach subscribers.
    if (env.SUBSCRIBERS) {
      await env.SUBSCRIBERS.put(
        String(chatId),
        JSON.stringify({
          username: message.from?.username || null,
          firstName: message.from?.first_name || null,
          updatedAt: Date.now(),
        }),
      );
    }

    const match = text.match(/^\/(start|help)(?:@\w+)?(?:\s+(\S+))?/i);
    if (match) {
      const roomCode = match[1].toLowerCase() === "start" ? parseRoomCode(match[2] || "") : "";
      await sendGuide(env, chatId, roomCode);
    }

    return new Response("ok", { status: 200 });
  },
};
