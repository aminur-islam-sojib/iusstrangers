import crypto from "node:crypto";
import http from "node:http";
import cors from "cors";
import express from "express";
import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { z } from "zod";
import {
  CHAT_CONSTANTS,
  JoinQueuePayloadSchema,
  ReportUserPayloadSchema,
  SendMessagePayloadSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from "@stranger-chat/shared";
import { env } from "./config.js";
import {
  closeDatabase,
  createAppeal,
  getActiveBan,
  hashIdentifier,
  initDatabase,
  saveReportSnapshot,
} from "./db.js";
import {
  addBlock,
  appendRoomMessage,
  attemptMatch,
  cleanupSession,
  getOnlineCount,
  getSessionInfo,
  leaveQueue,
  registerSession,
  teardownRoom,
  touchHeartbeat,
} from "./matchmaker.js";
import { moderateMessage, verifyTurnstileToken } from "./moderation.js";
import { closeRedis, pubClient, redis, subClient } from "./redis.js";

interface SocketData {
  sessionId: string;
  ipHash: string | null;
  lastHeartbeatAt: number;
  lastTypingEmitAt: number;
}

const AppealBodySchema = z.object({
  banCode: z.string().trim().min(4).max(32),
  message: z.string().trim().min(10).max(1_000),
});
const SESSION_COOKIE_NAME = "stranger_session";

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: "64kb" }));

app.get("/health", async (_req, res) => {
  try {
    await redis.ping();
    const onlineCount = await getOnlineCount();
    res.json({ ok: true, serverId: env.SERVER_ID, onlineCount });
  } catch (err) {
    res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : "Redis unavailable",
    });
  }
});

app.get("/api/session", (req, res) => {
  const token = readCookie(req.headers.cookie, SESSION_COOKIE_NAME);
  if (!verifySignedSessionId(token)) {
    const sessionId = crypto.randomUUID();
    const secure = env.NODE_ENV === "production";
    const cookie = [
      `${SESSION_COOKIE_NAME}=${signSessionId(sessionId)}`,
      "Path=/",
      `Max-Age=${CHAT_CONSTANTS.SESSION_TTL_SECONDS}`,
      "HttpOnly",
      `SameSite=${secure ? "None" : "Lax"}`,
      ...(secure ? ["Secure"] : []),
    ].join("; ");
    res.append("Set-Cookie", cookie);
  }

  res.set("Cache-Control", "no-store").status(204).end();
});

app.post("/api/appeals", async (req, res) => {
  const parsed = AppealBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      message: "Provide a valid Ban ID and a message (10–1,000 characters).",
    });
    return;
  }

  try {
    const result = await createAppeal(parsed.data.banCode, parsed.data.message);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, message: result.message });
      return;
    }
    res.status(201).json({ ok: true, appealId: result.appealId });
  } catch (err) {
    console.error("[api/appeals] error:", err);
    res.status(500).json({
      ok: false,
      message: "Could not submit appeal right now. Please try again later.",
    });
  }
});

const server = http.createServer(app);

const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>(server, {
  cors: {
    origin: env.CORS_ORIGIN,
    credentials: true,
  },
  transports: ["websocket", "polling"],
  maxHttpBufferSize: 16 * 1024,
  pingInterval: 15_000,
  pingTimeout: 20_000,
});

io.adapter(createAdapter(pubClient, subClient));

function signSessionId(sessionId: string): string {
  const sig = crypto
    .createHmac("sha256", env.SESSION_COOKIE_SECRET)
    .update(sessionId)
    .digest("base64url");
  return `${sessionId}.${sig}`;
}

function verifySignedSessionId(raw: string | undefined): string | null {
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const [id, sig] = parts;
  if (!id || !sig) return null;

  const expected = crypto
    .createHmac("sha256", env.SESSION_COOKIE_SECRET)
    .update(id)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  return crypto.timingSafeEqual(sigBuf, expBuf) ? id : null;
}

function readCookie(
  header: string | undefined,
  name: string
): string | undefined {
  const prefix = `${name}=`;
  const cookie = header
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return cookie?.slice(prefix.length);
}

const sessionRoom = (sessionId: string) => `s:${sessionId}`;

async function emitMatchToPair(
  callerId: string,
  partnerId: string,
  roomId: string,
  startedAt: string
): Promise<void> {
  io.to(sessionRoom(callerId)).emit("matched", { roomId, startedAt });
  io.to(sessionRoom(partnerId)).emit("matched", { roomId, startedAt });
}

io.use((socket, next) => {
  const token = readCookie(
    socket.handshake.headers.cookie,
    SESSION_COOKIE_NAME
  );
  const verifiedId = verifySignedSessionId(token);
  if (!verifiedId) {
    next(new Error("Missing or invalid anonymous session cookie."));
    return;
  }

  const sessionId = verifiedId;
  const remoteIp =
    (socket.handshake.headers["cf-connecting-ip"] as string | undefined) ??
    socket.handshake.address ??
    "";

  socket.data.sessionId = sessionId;
  socket.data.ipHash = remoteIp ? hashIdentifier(remoteIp) : null;
  socket.data.lastHeartbeatAt = Date.now();
  socket.data.lastTypingEmitAt = 0;

  next();
});

io.on("connection", async (socket) => {
  const sessionId = socket.data.sessionId;
  await socket.join(sessionRoom(sessionId));

  try {
    const state = await registerSession(sessionId, socket.id);
    const onlineCount = await getOnlineCount();

    socket.emit("session_ready", {
      sessionId,
      state,
      onlineCount,
    });
  } catch (err) {
    console.error("[socket] registerSession failed:", err);
    socket.emit("error", {
      code: "INIT_FAILED",
      message: "Could not start chat session. Please refresh.",
    });
    socket.disconnect(true);
    return;
  }

  socket.on("heartbeat", async () => {
    socket.data.lastHeartbeatAt = Date.now();
    await touchHeartbeat(sessionId).catch(() => {});
  });

  socket.on("join_queue", async (rawPayload) => {
    const parsed = JoinQueuePayloadSchema.safeParse(rawPayload ?? {});
    if (!parsed.success) {
      socket.emit("error", {
        code: "INVALID_PAYLOAD",
        message: "Invalid queue request.",
      });
      return;
    }

    let activeBan: Awaited<ReturnType<typeof getActiveBan>>;
    try {
      activeBan = await getActiveBan(sessionId, socket.data.ipHash);
    } catch (err) {
      console.error("[join_queue] ban check failed:", err);
      socket.emit("error", {
        code: "SAFETY_CHECK_FAILED",
        message: "Safety checks are temporarily unavailable. Please try again.",
      });
      return;
    }

    if (activeBan) {
      socket.emit("safety_notice", {
        kind: "ban",
        banId: activeBan.banCode,
        expiresAt: activeBan.expiresAt ?? undefined,
        message: `You cannot chat right now (${activeBan.reason}). Ban ID: ${activeBan.banCode}.`,
      });
      socket.emit("error", {
        code: "BANNED",
        message: "This device is currently banned from chatting.",
      });
      return;
    }

    const remoteIp =
      (socket.handshake.headers["cf-connecting-ip"] as string | undefined) ??
      socket.handshake.address;

    const botOk = await verifyTurnstileToken(
      parsed.data.turnstileToken,
      remoteIp
    );
    if (!botOk) {
      socket.emit("error", {
        code: "BOT_CHECK_FAILED",
        message: "Please complete the quick human check before chatting.",
      });
      return;
    }

    try {
      const result = await attemptMatch(sessionId);
      if (result.status === "MATCHED") {
        await emitMatchToPair(
          sessionId,
          result.partnerId,
          result.roomId,
          result.startedAt
        );
      } else if (result.status === "QUEUED") {
        socket.emit("queued", { position: result.position });
      }
    } catch (err) {
      console.error("[join_queue] error:", err);
      socket.emit("error", {
        code: "MATCH_ERROR",
        message: "Could not find a match right now. Please try again.",
      });
    }
  });

  socket.on("leave_queue", async () => {
    await leaveQueue(sessionId).catch(() => {});
  });

  socket.on("send_message", async (rawPayload) => {
    const parsed = SendMessagePayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      socket.emit("error", {
        code: "INVALID_MESSAGE",
        message: "Message must be between 1 and 800 characters.",
      });
      return;
    }

    const { clientMsgId, text } = parsed.data;
    const { state, roomId } = await getSessionInfo(sessionId);

    if (state !== "CHATTING" || !roomId) {
      socket.emit("message_blocked", {
        clientMsgId,
        reason: "You are not currently connected to a stranger.",
      });
      return;
    }

    const mod = await moderateMessage(sessionId, text);
    if (mod.safetyNotice) {
      socket.emit("safety_notice", mod.safetyNotice);
    }
    if (!mod.allowed) {
      socket.emit("message_blocked", {
        clientMsgId,
        reason: mod.blockReason ?? "Message could not be sent.",
      });
      return;
    }

    const [userA, userB] = await redis.hmget(
      `room:${roomId}`,
      "userA",
      "userB"
    );
    const partnerId =
      userA === sessionId ? userB : userB === sessionId ? userA : null;

    if (!partnerId) {
      socket.emit("message_blocked", {
        clientMsgId,
        reason: "Your chat partner has left.",
      });
      return;
    }

    const msgId = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    await appendRoomMessage(roomId, {
      id: msgId,
      senderId: sessionId,
      text: mod.sanitizedText,
      createdAt,
    });

    socket.emit("message_received", {
      id: msgId,
      clientMsgId,
      sender: "me",
      text: mod.sanitizedText,
      createdAt,
      redacted: mod.redacted,
    });

    io.to(sessionRoom(partnerId)).emit("message_received", {
      id: msgId,
      sender: "stranger",
      text: mod.sanitizedText,
      createdAt,
      redacted: mod.redacted,
    });
  });

  socket.on("typing_start", async () => {
    const now = Date.now();
    if (now - socket.data.lastTypingEmitAt < 800) return;
    socket.data.lastTypingEmitAt = now;

    const { state, roomId } = await getSessionInfo(sessionId);
    if (state !== "CHATTING" || !roomId) return;

    const [userA, userB] = await redis.hmget(
      `room:${roomId}`,
      "userA",
      "userB"
    );
    const partnerId =
      userA === sessionId ? userB : userB === sessionId ? userA : null;

    if (partnerId) {
      io.to(sessionRoom(partnerId)).emit("partner_typing", { isTyping: true });
    }
  });

  socket.on("typing_stop", async () => {
    const { state, roomId } = await getSessionInfo(sessionId);
    if (state !== "CHATTING" || !roomId) return;

    const [userA, userB] = await redis.hmget(
      `room:${roomId}`,
      "userA",
      "userB"
    );
    const partnerId =
      userA === sessionId ? userB : userB === sessionId ? userA : null;

    if (partnerId) {
      io.to(sessionRoom(partnerId)).emit("partner_typing", { isTyping: false });
    }
  });

  socket.on("next_stranger", async () => {
    try {
      const { roomId } = await getSessionInfo(sessionId);
      if (roomId) {
        const { partnerId } = await teardownRoom(roomId, sessionId);
        if (partnerId) {
          io.to(sessionRoom(partnerId)).emit("partner_left", {
            roomId,
            reason: "next",
          });
        }
      } else {
        await leaveQueue(sessionId);
      }

      const activeBan = await getActiveBan(sessionId, socket.data.ipHash);
      if (activeBan) {
        socket.emit("safety_notice", {
          kind: "ban",
          banId: activeBan.banCode,
          expiresAt: activeBan.expiresAt ?? undefined,
          message: `You cannot chat right now (${activeBan.reason}). Ban ID: ${activeBan.banCode}.`,
        });
        return;
      }

      const result = await attemptMatch(sessionId);
      if (result.status === "MATCHED") {
        await emitMatchToPair(
          sessionId,
          result.partnerId,
          result.roomId,
          result.startedAt
        );
      } else if (result.status === "QUEUED") {
        socket.emit("queued", { position: result.position });
      }
    } catch (err) {
      console.error("[next_stranger] error:", err);
      socket.emit("error", {
        code: "NEXT_FAILED",
        message: "Could not switch right now. Please try again.",
      });
    }
  });

  socket.on("block_user", async () => {
    const { roomId } = await getSessionInfo(sessionId);
    if (!roomId) return;

    const { partnerId } = await teardownRoom(roomId, sessionId);
    if (partnerId) {
      await addBlock(sessionId, partnerId);
      io.to(sessionRoom(partnerId)).emit("partner_left", {
        roomId,
        reason: "left",
      });
    }
  });

  socket.on("report_user", async (rawPayload, acknowledge) => {
    const parsed = ReportUserPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      acknowledge?.({ ok: false });
      socket.emit("error", {
        code: "INVALID_REPORT",
        message: "Please select a valid report reason.",
      });
      return;
    }

    try {
      const { roomId } = await getSessionInfo(sessionId);
      if (!roomId) {
        acknowledge?.({ ok: false });
        return;
      }

      const { partnerId, buffer } = await teardownRoom(roomId, sessionId, {
        snapshotBuffer: true,
      });

      if (partnerId) {
        await addBlock(sessionId, partnerId);
        io.to(sessionRoom(partnerId)).emit("partner_left", {
          roomId,
          reason: "reported",
        });
      }

      const reportedSocketId = partnerId
        ? (await getSessionInfo(partnerId)).socketId
        : "";
      const reportedIpHash = reportedSocketId
        ? io.sockets.sockets.get(reportedSocketId)?.data.ipHash ?? null
        : null;
      const reportId = await saveReportSnapshot({
        roomId,
        reporterSessionId: sessionId,
        reportedSessionId: partnerId,
        reportedIpHash,
        reason: parsed.data.reason,
        note: parsed.data.note,
        transcript: buffer,
      });

      if (!reportId) {
        acknowledge?.({ ok: false });
        socket.emit("error", {
          code: "REPORT_SAVE_FAILED",
          message: "The chat ended, but the report could not be saved.",
        });
        return;
      }

      acknowledge?.({ ok: true });
    } catch (err) {
      console.error("[report_user] error:", err);
      acknowledge?.({ ok: false });
      socket.emit("error", {
        code: "REPORT_FAILED",
        message: "The chat ended, but the report could not be completed.",
      });
    }
  });

  socket.on("disconnect", async () => {
    try {
      const { roomId, partnerId } = await cleanupSession(sessionId);
      if (roomId && partnerId) {
        io.to(sessionRoom(partnerId)).emit("partner_left", {
          roomId,
          reason: "disconnected",
        });
      }
    } catch (err) {
      console.error("[disconnect] cleanup failed:", err);
    }
  });
});

const onlineBroadcastTimer = setInterval(async () => {
  try {
    const count = await getOnlineCount();
    io.emit("online_count", { count });
  } catch {
    // Non-fatal
  }
}, 5_000);

const reaperTimer = setInterval(() => {
  const cutoff = Date.now() - CHAT_CONSTANTS.HEARTBEAT_TIMEOUT_MS;
  for (const [, socket] of io.sockets.sockets) {
    if (socket.data.lastHeartbeatAt < cutoff) {
      socket.disconnect(true);
    }
  }
}, CHAT_CONSTANTS.HEARTBEAT_INTERVAL_MS);

async function start(): Promise<void> {
  await initDatabase();
  server.listen(env.PORT, () => {
    console.log(
      `[server:${env.SERVER_ID}] listening on http://localhost:${env.PORT}`
    );
  });
}

void start();

async function shutdown(signal: string): Promise<void> {
  console.log(`[server] received ${signal}, shutting down...`);
  clearInterval(onlineBroadcastTimer);
  clearInterval(reaperTimer);
  io.close();
  server.close();
  await Promise.allSettled([closeRedis(), closeDatabase()]);
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
