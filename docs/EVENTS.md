# Stranger Chat — WebSocket Event Contract

All Socket.IO event names and payload shapes live in `packages/shared/src/events.ts`. Treat this file as the frozen API contract between `apps/web` and `apps/server`.

## Connection Auth Handshake
- Browser obtains/reuses an `HttpOnly`, signed anonymous `sessionId` cookie (never trusted from client JSON).
- Client passes the optional Cloudflare Turnstile token in `join_queue` before entering matchmaking.

## Client -> Server Events
| Event | Payload | Behavior |
| :--- | :--- | :--- |
| `join_queue` | `{ turnstileToken?: string; locale?: "en" \| "bn" }` | Validates bot check (if enabled), transitions `IDLE -> QUEUED`, runs atomic Redis matcher. |
| `leave_queue` | *(none)* | Removes session from `queue:waiting`, transitions `QUEUED -> IDLE`. |
| `send_message` | `{ clientMsgId: string; text: string }` | Validates rate limit + length + moderation pipeline, stores sanitized copy in room buffer, relays to partner. |
| `typing_start` | *(none)* | Notifies active room partner that user is typing (throttled server-side). |
| `typing_stop` | *(none)* | Clears typing indicator for active room partner. |
| `next_stranger` | *(none)* | Atomically closes current room, emits `partner_left` to partner, adds both to `recent:` cooldown, re-queues caller. |
| `report_user` | `{ reason: ReportReason; note?: string }`, acknowledgment `{ ok: boolean }` | Snapshots `room:<id>:buffer` to PostgreSQL, blocks partner for session, and ends the room. The caller re-queues only after an `{ ok: true }` acknowledgment. |
| `block_user` | *(none)* | Adds partner to `blocked:` set, ends room, emits `partner_left` to partner. |
| `heartbeat` | *(none)* | Refreshes session liveness TTL (sent every 15s; missing 2 pings cleans up dead sockets). |

## Server -> Client Events
| Event | Payload | Behavior |
| :--- | :--- | :--- |
| `session_ready` | `{ sessionId: string; state: SessionState; onlineCount: number }` | Emitted immediately after socket handshake succeeds. |
| `queued` | `{ position?: number; estimatedWaitMs?: number }` | Confirms user is waiting in `queue:waiting`. |
| `matched` | `{ roomId: string; startedAt: string }` | Pair formed; both clients transition UI to active chat. |
| `message_received` | `{ id: string; clientMsgId?: string; sender: "me" \| "stranger"; text: string; createdAt: string; redacted?: boolean }` | Delivers sanitized message to both participants. |
| `message_blocked` | `{ clientMsgId: string; reason: string }` | Explains why a message was blocked before delivery (rate limit, banned content, crisis alert). |
| `partner_typing` | `{ isTyping: boolean }` | Updates typing indicator in active chat. |
| `partner_left` | `{ roomId: string; reason: "left" \| "next" \| "disconnected" \| "reported" }` | Freezes chat input and surfaces quick `Next` action. |
| `online_count` | `{ count: number }` | Broadcasts throttled live online count (every 5–10s). |
| `safety_notice` | `{ kind: "crisis_helpline" \| "pii_warning" \| "rate_limit" \| "ban"; message: string; banId?: string; expiresAt?: string }` | Triggers inline safety card (e.g., 999 / Kaan Pete Roi) or ban details. |
| `error` | `{ code: string; message: string }` | Structured recoverable error for UI display. |

## Report Reasons (`ReportReason`)
- `spam` — Spam, ads, or scams
- `bot` — Suspected bot or AI
- `harassment` — Abuse, threats, hate, or sexual content
- `under_18` — Suspected underage user
- `danger` — Someone may be in immediate danger
