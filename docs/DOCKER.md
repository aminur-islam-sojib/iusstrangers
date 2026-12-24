# Docker

Start the web app, realtime server, Redis, and PostgreSQL:

```sh
cp .env.example .env
docker compose up --build -d
```

Open the landing page at `http://localhost:3000`; the server health endpoint
is at `http://localhost:4000/health`. The realtime server image is named
`iusstranger`; the web image is `iusstranger-web`.

The server connects to the Compose `redis` and `postgres` services. PostgreSQL
is published on host port `5433` by default to
avoid conflicts with a local PostgreSQL service, and Redis is published on
host port `6380` to avoid conflicts with a local Redis service. Set
`POSTGRES_PORT` or `REDIS_PORT` in `.env` to change those host ports.

For production, use `docker-compose.prod.yml` and replace all example secrets
with unique values before starting the stack.

