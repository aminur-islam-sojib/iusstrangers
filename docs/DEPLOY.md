# Stranger Chat — Production Deployment Checklist

## 1. Split Hosting Setup
- **Frontend (`apps/web`):** Deploy to Vercel or Cloudflare Pages.
  - Set `NEXT_PUBLIC_WS_URL=https://ws.yourdomain.com`
  - Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY=<your-site-key>`
- **Realtime Backend (`apps/server` + Redis + Postgres):** Deploy to a persistent Linux VPS (Hetzner / DigitalOcean / Linode) via Docker Compose. **Do not** deploy Socket.IO to serverless functions.

## 2. Generate Strong Secrets
On your VPS, copy `.env.example` to `.env` and fill in:
- `NODE_ENV=production`
- `CORS_ORIGIN=https://yourdomain.com`
- `POSTGRES_USER=stranger`
- `POSTGRES_PASSWORD=<openssl rand -hex 24>`
- `SESSION_COOKIE_SECRET=<openssl rand -hex 32>`
- `IP_HASH_SALT=<openssl rand -hex 24>`
- `REQUIRE_TURNSTILE=true`
- `TURNSTILE_SECRET_KEY=<your-secret-key>`

## 3. Cloudflare Configuration
1. Add DNS `A` record for `ws.yourdomain.com` pointing to your VPS IP (orange cloud **ON**).
2. Enable **Network -> WebSockets** in Cloudflare dashboard.
3. Set SSL/TLS mode to **Full** (or **Full Strict** with a Cloudflare Origin Certificate on Nginx port 443).
4. Add a WAF rate-limit rule on `/api/appeals` (e.g., 5 requests / minute per IP).

## 4. Tune Linux File Descriptors (for 10k+ concurrent sockets)
In `/etc/security/limits.conf`:
```text
* soft nofile 65536
* hard nofile 65536
```
In `/etc/sysctl.conf`, apply `net.core.somaxconn = 4096` and run `sudo sysctl -p`.

## 5. Boot & Verify
```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
curl -s http://127.0.0.1/health
```
To scale horizontally across multiple Node workers on one box (or multiple nodes sharing Redis):
```bash
docker compose -f docker-compose.prod.yml up -d --scale server=2
```

## 6. Load Test Before Launch
Against staging (with `REQUIRE_TURNSTILE=false`):
```bash
npx artillery@latest run loadtest/artillery.yml
```
Watch `docker stats` and `redis-cli LLEN queue:waiting` during the peak phase to confirm zero runaway memory or stuck queue growth.
