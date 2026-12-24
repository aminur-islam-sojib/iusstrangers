# Stranger Chat — Progress Checklist

Update this file after every completed module or phase.

## Current Phase
**Phase 3 — Safety, Persistence & Admin (next)**

## Checklist

### Phase 0: Foundation & Contract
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

### Phase 3: Safety, Persistence & Admin
- [ ] PostgreSQL schema (reports, bans, appeals, aggregate stats)
- [ ] Persist `report_user` snapshots to PostgreSQL
- [ ] Progressive ban & appeal flow
- [ ] Cloudflare Turnstile widget wired into `join_queue`

### Phase 4: Hardening & Launch
- [ ] Load test script (`k6` or `artillery` simulating 5k–10k sockets hitting `Next`)
- [ ] Production `Dockerfile` + reverse proxy notes
- [ ] Deploy frontend (Vercel/Cloudflare Pages) & server (VPS + Cloudflare)

## Next Step
Build Phase 3: PostgreSQL schema + `apps/server/src/db.ts` + persisting `report_user` snapshots and ban checks.
