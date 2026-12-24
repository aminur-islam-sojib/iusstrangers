import { CHAT_CONSTANTS } from "@stranger-chat/shared";
import { env } from "./config.js";
import { redis } from "./redis.js";

export interface ModerationResult {
  allowed: boolean;
  sanitizedText: string;
  redacted: boolean;
  blockReason?: string;
  safetyNotice?: {
    kind: "crisis_helpline" | "pii_warning" | "rate_limit";
    message: string;
  };
}

// Removes control chars (keeps newlines/tabs safe) and trims excess whitespace
export function sanitizeRawText(input: string): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n/g, "\n")
    .trim();
}

// Bangladesh & international phone numbers (handles spaces/dashes between digits)
const PHONE_REGEX =
  /(?:\+?880[-\s]?1[3-9]|01[3-9])(?:[-\s]?\d){8}\b|\+?\d{1,3}[-\s]?\(?\d{2,4}\)?[-\s]?\d{3,4}[-\s]?\d{3,4}\b/g;

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const URL_REGEX =
  /(?:https?:\/\/|www\.)\S+|\b(?:t\.me|wa\.me|fb\.com|facebook\.com|instagram\.com|ig\.me|discord\.gg|snapchat\.com|youtube\.com|youtu\.be)\/\S*/gi;

const CRISIS_REGEX =
  /\b(kill myself|want to die|end my life|suicide|suicidal|self[- ]?harm|morbo|morte chai|nijeke shesh|atmohatya)\b/i;

const CRISIS_HELPLINE_MESSAGE =
  "You are not alone. If you or someone else is in danger, call 999 (Bangladesh emergency). Free private emotional support: Kaan Pete Roi +880 9612-119911 (3 pm - 3 am). Women & children helpline: 109. Child helpline: 1098.";

export async function checkRateLimit(sessionId: string): Promise<boolean> {
  const key = `rl:msg:${sessionId}`;
  const windowSec = Math.ceil(CHAT_CONSTANTS.RATE_LIMIT_WINDOW_MS / 1_000);

  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, windowSec);
  }

  return count <= CHAT_CONSTANTS.RATE_LIMIT_MAX_MESSAGES;
}

export async function moderateMessage(
  sessionId: string,
  rawText: string
): Promise<ModerationResult> {
  const withinLimit = await checkRateLimit(sessionId);
  if (!withinLimit) {
    return {
      allowed: false,
      sanitizedText: "",
      redacted: false,
      blockReason: "You are sending messages too fast. Please wait a second.",
      safetyNotice: {
        kind: "rate_limit",
        message: "Slow down a bit—too many messages in a few seconds.",
      },
    };
  }

  const cleaned = sanitizeRawText(rawText);
  if (!cleaned) {
    return {
      allowed: false,
      sanitizedText: "",
      redacted: false,
      blockReason: "Message cannot be empty.",
    };
  }

  if (CRISIS_REGEX.test(cleaned)) {
    return {
      allowed: false,
      sanitizedText: "",
      redacted: false,
      blockReason: "Message paused to show support resources.",
      safetyNotice: {
        kind: "crisis_helpline",
        message: CRISIS_HELPLINE_MESSAGE,
      },
    };
  }

  let redacted = false;
  let output = cleaned;

  if (PHONE_REGEX.test(output)) {
    output = output.replace(PHONE_REGEX, "[phone hidden]");
    redacted = true;
  }
  PHONE_REGEX.lastIndex = 0;

  if (EMAIL_REGEX.test(output)) {
    output = output.replace(EMAIL_REGEX, "[email hidden]");
    redacted = true;
  }
  EMAIL_REGEX.lastIndex = 0;

  if (URL_REGEX.test(output)) {
    output = output.replace(URL_REGEX, "[link hidden]");
    redacted = true;
  }
  URL_REGEX.lastIndex = 0;

  return {
    allowed: true,
    sanitizedText: output,
    redacted,
    safetyNotice: redacted
      ? {
          kind: "pii_warning",
          message:
            "For your safety, phone numbers, emails, and links are hidden in stranger chats.",
        }
      : undefined,
  };
}

export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string | undefined
): Promise<boolean> {
  if (!env.REQUIRE_TURNSTILE) {
    return true;
  }

  if (!token || !env.TURNSTILE_SECRET_KEY) {
    return false;
  }

  try {
    const body = new URLSearchParams({
      secret: env.TURNSTILE_SECRET_KEY,
      response: token,
    });
    if (remoteIp) body.set("remoteip", remoteIp);

    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      }
    );

    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (err) {
    console.error("[turnstile] verification failed:", err);
    return false;
  }
}
