import fs from "node:fs";
import { Redis, type RedisOptions } from "ioredis";
import { env } from "./config.js";

export type MatchLuaResult =
  | ["ALREADY_CHATTING", string]
  | ["MATCHED", string, string, string]
  | ["QUEUED", number];

declare module "ioredis" {
  interface RedisCommander<Context> {
    tryMatch(
      queueKey: string,
      callerId: string,
      roomId: string,
      nowIso: string,
      sessionTtlSeconds: number,
      roomTtlSeconds: number,
      maxScan: number
    ): Promise<MatchLuaResult>;
  }
}

const MATCH_LUA = fs.readFileSync(
  new URL("./lua/match.lua", import.meta.url),
  "utf8"
);

function createBaseOptions(): RedisOptions {
  return {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    retryStrategy(times) {
      return Math.min(times * 100, 3_000);
    },
  };
}

export const redis = new Redis(env.REDIS_URL, createBaseOptions());
export const pubClient = new Redis(env.REDIS_URL, createBaseOptions());
export const subClient = pubClient.duplicate();

// Register atomic matchmaking script once on the primary command client
redis.defineCommand("tryMatch", {
  numberOfKeys: 1,
  lua: MATCH_LUA,
});

for (const [label, client] of [
  ["redis", redis],
  ["pub", pubClient],
  ["sub", subClient],
] as const) {
  client.on("error", (err: Error) => {
    console.error(`[redis:${label}] error:`, err.message);
  });
}

export async function closeRedis(): Promise<void> {
  await Promise.allSettled([
    redis.quit(),
    pubClient.quit(),
    subClient.quit(),
  ]);
}
