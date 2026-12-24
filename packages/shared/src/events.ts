import { z } from "zod";

// ---------------------------------------------------------------------------
// Shared Constants
// ---------------------------------------------------------------------------
export const CHAT_CONSTANTS = {
  MAX_MESSAGE_LENGTH: 800,
  MIN_MESSAGE_LENGTH: 1,
  ROOM_BUFFER_LIMIT: 50,
  PARTNER_COOLDOWN_SECONDS: 300, // 5 minutes before rematching same stranger
  BLOCK_TTL_SECONDS: 86_400, // 24 hours
  SESSION_TTL_SECONDS: 7_200, // 2 hours (refreshed on activity)
  HEARTBEAT_INTERVAL_MS: 15_000,
  HEARTBEAT_TIMEOUT_MS: 35_000,
  DOUBLE_TAP_NEXT_WINDOW_MS: 3_000,
  RATE_LIMIT_MAX_MESSAGES: 3,
  RATE_LIMIT_WINDOW_MS: 3_000,
} as const;

// ---------------------------------------------------------------------------
// Enums & Primitives
// ---------------------------------------------------------------------------
export const SessionStateSchema = z.enum(["IDLE", "QUEUED", "CHATTING"]);
export type SessionState = z.infer<typeof SessionStateSchema>;

export const LocaleSchema = z.enum(["en", "bn"]);
export type Locale = z.infer<typeof LocaleSchema>;

export const ReportReasonSchema = z.enum([
  "spam",
  "bot",
  "harassment",
  "under_18",
  "danger",
]);
export type ReportReason = z.infer<typeof ReportReasonSchema>;

export const LeaveReasonSchema = z.enum([
  "left",
  "next",
  "disconnected",
  "reported",
]);
export type LeaveReason = z.infer<typeof LeaveReasonSchema>;

export const SafetyNoticeKindSchema = z.enum([
  "crisis_helpline",
  "pii_warning",
  "rate_limit",
  "ban",
]);
export type SafetyNoticeKind = z.infer<typeof SafetyNoticeKindSchema>;

// ---------------------------------------------------------------------------
// Client -> Server Payloads (Zod validated on server)
// ---------------------------------------------------------------------------
export const JoinQueuePayloadSchema = z.object({
  turnstileToken: z.string().min(1).max(4096).optional(),
  locale: LocaleSchema.optional().default("en"),
});
export type JoinQueuePayload = z.infer<typeof JoinQueuePayloadSchema>;

export const SendMessagePayloadSchema = z.object({
  clientMsgId: z.string().min(1).max(64),
  text: z
    .string()
    .trim()
    .min(CHAT_CONSTANTS.MIN_MESSAGE_LENGTH)
    .max(CHAT_CONSTANTS.MAX_MESSAGE_LENGTH),
});
export type SendMessagePayload = z.infer<typeof SendMessagePayloadSchema>;

export const ReportUserPayloadSchema = z.object({
  reason: ReportReasonSchema,
  note: z.string().trim().max(500).optional(),
});
export type ReportUserPayload = z.infer<typeof ReportUserPayloadSchema>;

// ---------------------------------------------------------------------------
// Server -> Client Payloads
// ---------------------------------------------------------------------------
export interface SessionReadyPayload {
  sessionId: string;
  state: SessionState;
  onlineCount: number;
}

export interface QueuedPayload {
  position?: number;
  estimatedWaitMs?: number;
}

export interface MatchedPayload {
  roomId: string;
  startedAt: string; // ISO-8601 timestamp
}

export interface MessageReceivedPayload {
  id: string;
  clientMsgId?: string;
  sender: "me" | "stranger";
  text: string;
  createdAt: string; // ISO-8601 timestamp
  redacted?: boolean;
}

export interface MessageBlockedPayload {
  clientMsgId: string;
  reason: string;
}

export interface PartnerTypingPayload {
  isTyping: boolean;
}

export interface PartnerLeftPayload {
  roomId: string;
  reason: LeaveReason;
}

export interface OnlineCountPayload {
  count: number;
}

export interface SafetyNoticePayload {
  kind: SafetyNoticeKind;
  message: string;
  banId?: string;
  expiresAt?: string;
}

export interface ServerErrorPayload {
  code: string;
  message: string;
}

// ---------------------------------------------------------------------------
// Socket.IO Typed Event Maps
// ---------------------------------------------------------------------------
export interface ClientToServerEvents {
  join_queue: (payload: JoinQueuePayload) => void;
  leave_queue: () => void;
  send_message: (payload: SendMessagePayload) => void;
  typing_start: () => void;
  typing_stop: () => void;
  next_stranger: () => void;
  report_user: (
    payload: ReportUserPayload,
    acknowledge?: (result: { ok: boolean }) => void
  ) => void;
  block_user: () => void;
  heartbeat: () => void;
}

export interface ServerToClientEvents {
  session_ready: (payload: SessionReadyPayload) => void;
  queued: (payload: QueuedPayload) => void;
  matched: (payload: MatchedPayload) => void;
  message_received: (payload: MessageReceivedPayload) => void;
  message_blocked: (payload: MessageBlockedPayload) => void;
  partner_typing: (payload: PartnerTypingPayload) => void;
  partner_left: (payload: PartnerLeftPayload) => void;
  online_count: (payload: OnlineCountPayload) => void;
  safety_notice: (payload: SafetyNoticePayload) => void;
  error: (payload: ServerErrorPayload) => void;
}
