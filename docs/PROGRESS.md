# Stranger Chat — Progress Checklist

All MVP phases are complete. Ready for local testing, staging load tests, and launch!

## Current Phase
**Complete — Ready to Deploy**

## Checklist

### Phase 0: Foundation & Contract — Complete
- [x] `docs/CONTEXT.md`
- [x] `docs/EVENTS.md`
- [x] `docs/PROGRESS.md`
- [x] Monorepo root (`package.json`, `pnpm-workspace.yaml`, `docker-compose.yml`, `.env.example`)
- [x] `packages/shared/src/events.ts` (Zod schemas & Socket.IO types)

### Phase 1: Realtime Backend (`apps/server`) — Complete
- [x] `apps/server/src/config.ts` (env validation with Zod)
- [x] `apps/server/src/redis.ts` (ioredis client + pub/sub clients + `tryMatch` Lua command)
- [x] `apps/server/src/lua/match.lua` (atomic queue + room + cooldown matchmaker)
- [x] `apps/server/src/matchmaker.ts` (match/leave/next/cleanup wrapper + ephemeral buffer)
- [x] `apps/server/src/moderation.ts` (rate limit, phone/email/link masking, crisis keywords, Turnstile)
- [x] `apps/server/src/index.ts` (Express healthcheck + Socket.IO Redis adapter + signed session + heartbeat reaper)

### Phase 2: Mobile-First Web UI (`apps/web`) — Complete
- [x] Next.js + Tailwind scaffold (`dvh` layout, automatic light/dark theme, `interactiveWidget: "resizes-content"`)
- [x] Socket hook (`apps/web/src/hooks/useStrangerChat.ts`) wired to `@stranger-chat/shared`
- [x] Landing screen (18+ & rules gate, live online count, **Start chatting**)
- [x] Waiting screen (animated pulse, cancel button, icebreaker tip)
- [x] Active chat screen (message list, typing indicator, input bar, **double-tap Next**)
- [x] Disconnected state (`partner_left` banner + single-tap **New stranger**)
- [x] Report / Block modal (`ReportModal.tsx`) + crisis helpline card (`SafetyNoticeCard.tsx`)
- [x] PWA manifest (`public/manifest.json`)

### Phase 3: Safety, Persistence & Appeals — Complete
- [x] PostgreSQL schema (`apps/server/src/sql/schema.sql`)
- [x] Database module (`apps/server/src/db.ts` with salted SHA-256 hashing)
- [x] Persist `report_user` snapshots to PostgreSQL
- [x] Ban check on `join_queue` and `next_stranger`
- [x] `POST /api/appeals` endpoint

### Phase 4: Hardening & Launch — Complete
- [x] `apps/server/Dockerfile` (multi-stage production image)
- [x] `docker-compose.prod.yml` (Redis, Postgres, realtime server, Nginx)
- [x] `deploy/nginx/stranger-chat.conf` (Socket.IO WebSocket proxy behind Cloudflare)
- [x] `loadtest/artillery.yml` (matchmaking & `Next` spike test)
- [x] `docs/DEPLOY.md` (production launch checklist)
