export function getTelegramWebApp() {
  if (typeof window === "undefined") return null;
  return window.Telegram?.WebApp ?? null;
}

export function isTelegramWebApp() {
  const tg = getTelegramWebApp();
  if (!tg) return false;
  return Boolean(
    tg.initData ||
      tg.initDataUnsafe?.user ||
      tg.initDataUnsafe?.start_param ||
      (tg.platform && tg.platform !== "unknown"),
  );
}

export function initTelegram() {
  if (!isTelegramWebApp()) return null;
  const tg = getTelegramWebApp();
  try {
    tg.ready?.();
  } catch {}
  try {
    tg.expand?.();
  } catch {}
  try {
    tg.setHeaderColor?.("#02040a");
  } catch {}
  try {
    tg.setBackgroundColor?.("#02040a");
  } catch {}
  try {
    tg.disableVerticalSwipes?.();
  } catch {}
  return tg;
}

function parseRoomCode(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/^room[_-]?/i, "");
  return /^\d{4}$/.test(cleaned) ? cleaned : "";
}

export function getInitialRoomCode() {
  if (typeof window === "undefined") return "";
  const tg = getTelegramWebApp();
  const fromTelegram = parseRoomCode(tg?.initDataUnsafe?.start_param);
  if (fromTelegram) return fromTelegram;
  return parseRoomCode(new URLSearchParams(window.location.search).get("room"));
}

export function getRoomInviteUrl(code) {
  if (!code || typeof window === "undefined") return "";
  return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
}

export async function copyText(text, fallbackInput) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (fallbackInput?.select) {
      fallbackInput.select();
      return Boolean(document.execCommand?.("copy"));
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = Boolean(document.execCommand?.("copy"));
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
}

export async function invitePartner(code, fallbackInput) {
  const url = getRoomInviteUrl(code);
  const text = `Join me on Co-Stargaze (room ${code}) to explore the night sky together!`;

  if (isTelegramWebApp()) {
    const tg = getTelegramWebApp();
    const shareUrl =
      "https://t.me/share/url?url=" +
      encodeURIComponent(url) +
      "&text=" +
      encodeURIComponent(text);
    if (typeof tg.openTelegramLink === "function") {
      try {
        tg.openTelegramLink(shareUrl);
        return "telegram";
      } catch {
        // Fall through to clipboard copy if openTelegramLink is unavailable.
      }
    }
    return (await copyText(url, fallbackInput)) ? "copied" : "failed";
  }

  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "Co-Stargaze", text, url });
      return "shared";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
      // Fall through to clipboard copy if native sharing fails.
    }
  }

  return (await copyText(url, fallbackInput)) ? "copied" : "failed";
}

export function openInBrowser(url = window.location.href) {
  const tg = getTelegramWebApp();
  if (isTelegramWebApp() && typeof tg.openLink === "function") {
    try {
      tg.openLink(url);
      return true;
    } catch {
      // Fall through to window.open.
    }
  }
  window.open(url, "_blank", "noopener,noreferrer");
  return false;
}
