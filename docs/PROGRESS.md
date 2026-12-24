# Stranger Chat — Progress Checklist

Update this file after every completed module or phase.

## Current Phase
**Phase 1 — Realtime backend (in progress)**

## Checklist

### Phase 0: Foundation & Contract
- [x] `docs/CONTEXT.md`
- [x] `docs/EVENTS.md`
- [x] `docs/PROGRESS.md`
- [x] Monorepo root (`package.json`, `pnpm-workspace.yaml`, `docker-compose.yml`, `.env.example`)
- [x] `packages/shared/src/events.ts` (Zod schemas & Socket.IO types)

### Phase 1: Realtime Backend (`apps/server`)
- [ ] `apps/server/src/config.ts` (env validation with Zod)
- [ ] `apps/server/src/redis.ts` (ioredis client + pub/sub clients)
- [ ] `apps/server/src/lua/match.lua` (atomic queue + room + cooldown matchmaker)
- [ ] `apps/server/src/matchmaker.ts` (match/leave/next/cleanup wrapper)
- [ ] `apps/server/src/moderation.ts` (rate limit, phone/link masking, crisis keywords)
- [ ] `apps/server/src/index.ts` (Express/HTTP healthcheck + Socket.IO server + heartbeat reaper)
- [x] Minimal Express health endpoint at `/health` for the runnable scaffold

### Phase 2: Mobile-First Web UI (`apps/web`)
- [x] Minimal Next.js landing page for the runnable scaffold; chat UI remains unimplemented
- [ ] Next.js + Tailwind scaffold (`dvh` layout, dark/light theme)
- [ ] Landing screen (18+ & rules gate, live online count, **Start chatting**)
- [ ] Waiting screen (animated pulse, cancel button, icebreaker tip)
- [ ] Active chat screen (message list, typing indicator, input bar, **double-tap Next**)
- [ ] Disconnected state (`partner_left` banner + instant **Next**)
- [ ] Report / Block modal + crisis helpline card
- [ ] PWA manifest & service worker

### Phase 3: Safety, Persistence & Admin
- [ ] PostgreSQL schema (reports, bans, appeals, aggregate stats)
- [ ] Cloudflare Turnstile verification in `join_queue`
- [ ] Signed `HttpOnly` session cookie handshake
- [ ] Progressive ban & appeal flow

### Phase 4: Hardening & Launch
- [ ] Load test script (`k6` or `artillery` simulating 5k–10k sockets hitting `Next`)
- [ ] Production `Dockerfile` + reverse proxy notes
- [ ] Deploy frontend (Vercel/Cloudflare Pages) & server (VPS + Cloudflare)

## Next Step
Write `apps/server/src/config.ts`, `apps/server/src/redis.ts`, and `apps/server/src/lua/match.lua`.
