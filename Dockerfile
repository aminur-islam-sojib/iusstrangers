FROM node:22-alpine

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY apps/server/package.json apps/server/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --filter @stranger-chat/server... --frozen-lockfile

COPY . .

RUN pnpm --filter @stranger-chat/shared build \
    && pnpm --filter @stranger-chat/server build \
    && chown -R node:node /app

ENV NODE_ENV=production
EXPOSE 4000
USER node

CMD ["pnpm", "--filter", "@stranger-chat/server", "start"]
