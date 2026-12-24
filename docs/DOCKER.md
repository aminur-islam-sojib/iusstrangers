# Docker

The default Compose setup starts Redis and PostgreSQL:

```sh
docker compose up -d
```

The realtime server image is named `iusstranger`; the web image is
`iusstranger-web`. Build and start both with the `app` profile:

```sh
cp .env.example .env
# Set SESSION_COOKIE_SECRET to a unique random value in .env.
docker compose --profile app up --build -d
```

Open the landing page at `http://localhost:3000`; the server health endpoint
is at `http://localhost:4000/health`. The landing page and health endpoint are
only a runnable scaffold; matchmaking and chat are not implemented.

The server connects to the Compose `redis` and `postgres` services. The
application profile is opt-in so the existing infrastructure-only command
continues to work. PostgreSQL is published on host port `5433` by default to
avoid conflicts with a local PostgreSQL service, and Redis is published on
host port `6380` to avoid conflicts with a local Redis service. Set
`POSTGRES_PORT` or `REDIS_PORT` in `.env` to change those host ports.

