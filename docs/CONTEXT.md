# Stranger Chat — Project Context & Rules

This file is the single source of truth for the architecture, stack, and non-negotiable product rules. Paste it into new coding sessions alongside `EVENTS.md` and `PROGRESS.md`.

## Product Vision
A fast, calm, anonymous 1-on-1 random text chat web app inspired by `twostrangers.bd`—stripped back to the core loop:
**Land -> Tap Start -> Chat -> Double-tap Next -> Meet someone new.**

## Non-Negotiable Rules (v1)
1. **No login, no accounts, no profiles, no permissions.**
2. **Strictly 1-on-1 rooms:** Only 2 active sessions per room at any time.
3. **Text-only in v1:** No image uploads, voice notes, or WebRTC video.
4. **Ephemeral chats:** Messages live only in browser state + a tiny Redis ring buffer (~30–50 messages) while the room is active. Delete immediately when both users leave. Snapshot to PostgreSQL **only** when a user reports the chat.
5. **Double-tap `Next` button:** Prevent accidental skips on mobile screens (`Next` -> `Confirm?` within 3 seconds).
6. **Mobile-first viewport:** Use CSS `dvh` (dynamic viewport height) so mobile keyboards (including Facebook/Messenger in-app browsers) never cover the input box.
7. **Server-enforced safety:** Rate limits, length limits, phone/link redaction, XSS escaping, crisis helpline triggers (999, Kaan Pete Roi `+880 9612-119911`, 109, 1098), and Turnstile bot checks happen server-side before queueing or emitting messages.

## Locked Tech Stack
- **Monorepo:** `pnpm` workspaces (`apps/web`, `apps/server`, `packages/shared`)
- **Shared Contract:** TypeScript + Zod (`packages/shared/src/events.ts`)
- **Realtime Server:** Node.js + TypeScript + Socket.IO (`@socket.io/redis-adapter`)
- **Matchmaking & State:** Redis 7 (atomic Lua scripts for queue/room pairing + Pub/Sub)
- **Database:** PostgreSQL 16 (only reports, bans, appeals, and aggregate metrics)
- **Frontend:** Next.js (App Router) + React + Tailwind CSS (PWA-ready)
- **Hosting Strategy:**
  - `apps/web` -> Vercel or Cloudflare Pages
  - `apps/server` + Redis -> Persistent Docker container (Hetzner / DigitalOcean / Railway) behind Cloudflare
  - **Never** run Socket.IO on serverless API routes.

## Redis Key Layout
| Key | Type | TTL | Purpose |
| :--- | :--- | :--- | :--- |
| `queue:waiting` | List | None | FIFO waiting queue of `sessionId` values |
| `session:<id>` | Hash | 2h (refreshed) | `{ state, roomId, socketId, serverId, connectedAt }` |
| `room:<id>` | Hash | 6h | `{ userA, userB, createdAt }` |
| `room:<id>:buffer` | List | 6h | Ring buffer of last 50 sanitized messages (for report snapshots only) |
| `recent:<id>` | Set | 5m | Recently skipped partners so `Next` does not instantly re-match |
| `blocked:<id>` | Set | 24h | Blocked partners for the session |
| `rl:msg:<id>` | Counter | 5s | Sliding message rate limit |
| `presence:online:leases` | Sorted set | 60s key TTL; heartbeat timestamp scores expire after timeout | Active online `sessionId` count |

## Session State Machine
`IDLE` -> `QUEUED` -> `CHATTING` -> (`IDLE` | `QUEUED`)

## How We Work With AI
1. Build **one module or file per turn**.
2. Never change `packages/shared/src/events.ts` silently—update `docs/EVENTS.md` first when an event changes.
3. Update `docs/PROGRESS.md` at the end of every working milestone.
4. Paste exact terminal errors and modified snippets when debugging.
