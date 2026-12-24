import assert from "node:assert/strict";
import { test } from "node:test";
import { io } from "socket.io-client";

const serverUrl = process.env.TEST_SERVER_URL ?? "http://localhost:4000";
const webOrigin = process.env.TEST_WEB_ORIGIN ?? "http://localhost:3000";

function waitFor(socket, eventName) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`${eventName} timed out`));
    }, 8_000);

    const onEvent = (...args) => {
      cleanup();
      resolve(args);
    };
    const onError = (error) => {
      cleanup();
      reject(error);
    };
    const cleanup = () => {
      clearTimeout(timer);
      socket.off(eventName, onEvent);
      socket.off("connect_error", onError);
    };

    socket.once(eventName, onEvent);
    socket.once("connect_error", onError);
  });
}

async function connectAnonymous(t) {
  const response = await fetch(`${serverUrl}/api/session`, {
    headers: { origin: webOrigin },
  });
  assert.equal(response.status, 204);

  const setCookie = response.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0];
  assert.match(setCookie, /HttpOnly/i);
  assert.ok(cookie);

  const socket = io(serverUrl, {
    transports: ["websocket"],
    extraHeaders: { Cookie: cookie },
    autoConnect: false,
  });
  t.after(() => socket.disconnect());

  const sessionReady = waitFor(socket, "session_ready");
  socket.connect();
  const [payload] = await sessionReady;
  assert.ok(payload.sessionId);
  return socket;
}

test("anonymous clients match, exchange text, and use Next", async (t) => {
  const first = await connectAnonymous(t);
  const second = await connectAnonymous(t);

  const firstMatch = waitFor(first, "matched");
  const secondMatch = waitFor(second, "matched");
  first.emit("join_queue", { locale: "en" });
  second.emit("join_queue", { locale: "en" });

  const [[firstRoom], [secondRoom]] = await Promise.all([
    firstMatch,
    secondMatch,
  ]);
  assert.equal(firstRoom.roomId, secondRoom.roomId);

  const firstMessage = waitFor(first, "message_received");
  const secondMessage = waitFor(second, "message_received");
  first.emit("send_message", {
    clientMsgId: crypto.randomUUID(),
    text: "integration smoke message",
  });

  const [[sent], [received]] = await Promise.all([
    firstMessage,
    secondMessage,
  ]);
  assert.equal(sent.sender, "me");
  assert.equal(received.sender, "stranger");
  assert.equal(received.text, "integration smoke message");

  const partnerLeft = waitFor(second, "partner_left");
  const queued = waitFor(first, "queued");
  first.emit("next_stranger");
  const [[left]] = await Promise.all([partnerLeft, queued]);
  assert.equal(left.reason, "next");

  const reportAck = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("report acknowledgment timed out")), 5_000);
    first.emit("report_user", { reason: "invalid" }, (result) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
  assert.deepEqual(await reportAck, { ok: false });

  first.emit("leave_queue");
});
