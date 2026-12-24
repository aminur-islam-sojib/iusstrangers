import crypto from "node:crypto";
import {
  CHAT_CONSTANTS,
  type SessionState,
} from "@stranger-chat/shared";
import { env } from "./config.js";
import { redis } from "./redis.js";

export const QUEUE_KEY = "queue:waiting";
export const PRESENCE_KEY = "presence:online:leases";
const PRESENCE_TTL_SECONDS = 60;
const ROOM_TTL_SECONDS = 21_600; // 6 hours
const MATCH_MAX_SCAN = 25;

export interface BufferedMessage {
  id: string;
  senderId: string;
  text: string;
  createdAt: string;
}

export type MatchAttemptResult =
  | { status: "MATCHED"; roomId: string; partnerId: string; startedAt: string }
  | { status: "QUEUED"; position: number }
  | { status: "ALREADY_CHATTING"; roomId: string };

export async function registerSession(
  sessionId: string,
  socketId: string
): Promise<SessionState> {
  const sessionKey = `session:${sessionId}`;
  const now = Date.now().toString();

  await redis
    .multi()
    .hset(sessionKey, {
      state: "IDLE",
      roomId: "",
      socketId,
      serverId: env.SERVER_ID,
      connectedAt: now,
      lastSeenAt: now,
    })
    .expire(sessionKey, CHAT_CONSTANTS.SESSION_TTL_SECONDS)
    .zadd(PRESENCE_KEY, Date.now(), sessionId)
    .expire(PRESENCE_KEY, PRESENCE_TTL_SECONDS)
    .exec();

  return "IDLE";
}

export async function touchHeartbeat(sessionId: string): Promise<void> {
  const sessionKey = `session:${sessionId}`;
  await redis
    .multi()
    .hset(sessionKey, "lastSeenAt", Date.now().toString())
    .expire(sessionKey, CHAT_CONSTANTS.SESSION_TTL_SECONDS)
    .zadd(PRESENCE_KEY, Date.now(), sessionId)
    .expire(PRESENCE_KEY, PRESENCE_TTL_SECONDS)
    .exec();
}

export async function getSessionInfo(sessionId: string): Promise<{
  state: SessionState;
  roomId: string;
  socketId: string;
}> {
  const data = await redis.hmget(
    `session:${sessionId}`,
    "state",
    "roomId",
    "socketId"
  );
  const rawState = data[0];
  const state: SessionState =
    rawState === "QUEUED" || rawState === "CHATTING" ? rawState : "IDLE";

  return {
    state,
    roomId: data[1] ?? "",
    socketId: data[2] ?? "",
  };
}

export async function getOnlineCount(): Promise<number> {
  const cutoff = Date.now() - CHAT_CONSTANTS.HEARTBEAT_TIMEOUT_MS;
  await redis.zremrangebyscore(PRESENCE_KEY, "-inf", cutoff);
  return redis.zcard(PRESENCE_KEY);
}

export async function attemptMatch(
  sessionId: string
): Promise<MatchAttemptResult> {
  const roomId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const res = await redis.tryMatch(
    QUEUE_KEY,
    sessionId,
    roomId,
    nowIso,
    CHAT_CONSTANTS.SESSION_TTL_SECONDS,
    ROOM_TTL_SECONDS,
    MATCH_MAX_SCAN
  );

  if (res[0] === "MATCHED") {
    return {
      status: "MATCHED",
      partnerId: res[1],
      roomId: res[2],
      startedAt: res[3],
    };
  }

  if (res[0] === "ALREADY_CHATTING") {
    return { status: "ALREADY_CHATTING", roomId: res[1] };
  }

  return { status: "QUEUED", position: Number(res[1]) };
}

export async function leaveQueue(sessionId: string): Promise<void> {
  const sessionKey = `session:${sessionId}`;
  await redis
    .multi()
    .lrem(QUEUE_KEY, 0, sessionId)
    .hset(sessionKey, "state", "IDLE", "roomId", "")
    .expire(sessionKey, CHAT_CONSTANTS.SESSION_TTL_SECONDS)
    .exec();
}

export async function addPartnerCooldown(
  sessionA: string,
  sessionB: string
): Promise<void> {
  const keyA = `recent:${sessionA}`;
  const keyB = `recent:${sessionB}`;
  await redis
    .multi()
    .sadd(keyA, sessionB)
    .expire(keyA, CHAT_CONSTANTS.PARTNER_COOLDOWN_SECONDS)
    .sadd(keyB, sessionA)
    .expire(keyB, CHAT_CONSTANTS.PARTNER_COOLDOWN_SECONDS)
    .exec();
}

export async function addBlock(
  blockerId: string,
  blockedId: string
): Promise<void> {
  const key = `blocked:${blockerId}`;
  await redis
    .multi()
    .sadd(key, blockedId)
    .expire(key, CHAT_CONSTANTS.BLOCK_TTL_SECONDS)
    .exec();
}

export async function getRoomPartner(
  roomId: string,
  sessionId: string
): Promise<string | null> {
  const [userA, userB] = await redis.hmget(`room:${roomId}`, "userA", "userB");
  if (!userA || !userB) return null;
  if (userA === sessionId) return userB;
  if (userB === sessionId) return userA;
  return null;
}

export async function appendRoomMessage(
  roomId: string,
  msg: BufferedMessage
): Promise<void> {
  const bufferKey = `room:${roomId}:buffer`;
  await redis
    .multi()
    .rpush(bufferKey, JSON.stringify(msg))
    .ltrim(bufferKey, -CHAT_CONSTANTS.ROOM_BUFFER_LIMIT, -1)
    .expire(bufferKey, ROOM_TTL_SECONDS)
    .exec();
}

export async function getRoomBuffer(roomId: string): Promise<BufferedMessage[]> {
  const raw = await redis.lrange(`room:${roomId}:buffer`, 0, -1);
  const parsed: BufferedMessage[] = [];
  for (const item of raw) {
    try {
      parsed.push(JSON.parse(item) as BufferedMessage);
    } catch {
      // Ignore malformed entries
    }
  }
  return parsed;
}

/**
 * Tears down an active room immediately and deletes its ephemeral buffer.
 * Both users are reset to IDLE (unless caller is immediately re-queued).
 */
export async function teardownRoom(
  roomId: string,
  callerId: string,
  options: { snapshotBuffer?: boolean } = {}
): Promise<{
  partnerId: string | null;
  buffer: BufferedMessage[];
}> {
  if (!roomId) {
    return { partnerId: null, buffer: [] };
  }

  const roomKey = `room:${roomId}`;
  const bufferKey = `room:${roomId}:buffer`;

  const [userA, userB] = await redis.hmget(roomKey, "userA", "userB");
  const partnerId =
    userA === callerId ? userB : userB === callerId ? userA : null;

  const buffer = options.snapshotBuffer ? await getRoomBuffer(roomId) : [];

  const tx = redis.multi();
  tx.del(roomKey, bufferKey);
  tx.hset(`session:${callerId}`, "state", "IDLE", "roomId", "");
  tx.expire(`session:${callerId}`, CHAT_CONSTANTS.SESSION_TTL_SECONDS);

  if (partnerId) {
    tx.hset(`session:${partnerId}`, "state", "IDLE", "roomId", "");
    tx.expire(`session:${partnerId}`, CHAT_CONSTANTS.SESSION_TTL_SECONDS);
  }

  await tx.exec();

  if (partnerId) {
    await addPartnerCooldown(callerId, partnerId);
  }

  return { partnerId, buffer };
}

export async function cleanupSession(sessionId: string): Promise<{
  roomId: string;
  partnerId: string | null;
}> {
  const { state, roomId } = await getSessionInfo(sessionId);
  let partnerId: string | null = null;

  if (state === "QUEUED") {
    await redis.lrem(QUEUE_KEY, 0, sessionId);
  }

  if (roomId) {
    const torn = await teardownRoom(roomId, sessionId);
    partnerId = torn.partnerId;
  }

  await redis
    .multi()
    .del(`session:${sessionId}`)
    .zrem(PRESENCE_KEY, sessionId)
    .exec();

  return { roomId, partnerId };
}
