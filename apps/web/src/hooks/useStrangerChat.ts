"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  CHAT_CONSTANTS,
  type ClientToServerEvents,
  type LeaveReason,
  type ReportReason,
  type SafetyNoticePayload,
  type ServerToClientEvents,
} from "@stranger-chat/shared";

export type ViewState = "landing" | "waiting" | "chatting" | "ended";

export interface ChatMessage {
  id: string;
  clientMsgId?: string;
  sender: "me" | "stranger";
  text: string;
  createdAt: string;
  redacted?: boolean;
  blockedReason?: string;
}

const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ?? "http://localhost:4000";

type TypedSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function useStrangerChat() {
  const socketRef = useRef<TypedSocket | null>(null);
  const nextArmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const [connected, setConnected] = useState(false);
  const [view, setView] = useState<ViewState>("landing");
  const [onlineCount, setOnlineCount] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isPartnerTyping, setIsPartnerTyping] = useState(false);
  const [endedReason, setEndedReason] = useState<LeaveReason | null>(null);
  const [isNextArmed, setIsNextArmed] = useState(false);
  const [safetyNotice, setSafetyNotice] = useState<SafetyNoticePayload | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const clearNextArm = useCallback(() => {
    setIsNextArmed(false);
    if (nextArmTimerRef.current) {
      clearTimeout(nextArmTimerRef.current);
      nextArmTimerRef.current = null;
    }
  }, []);

  const stopTypingEmit = useCallback(() => {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      socketRef.current?.emit("typing_stop");
    }
  }, []);

  useEffect(() => {
    const socket: TypedSocket = io(WS_URL, {
      transports: ["websocket", "polling"],
      withCredentials: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1_000,
      autoConnect: false,
    });

    socketRef.current = socket;
    let cancelled = false;

    socket.on("connect", () => {
      setConnected(true);
      setErrorMsg(null);
    });

    socket.on("connect_error", (err) => {
      setConnected(false);
      setErrorMsg("Could not connect to chat. Please try again.");
      console.error("[socket] connection failed:", err.message);
    });

    socket.on("disconnect", () => {
      setConnected(false);
      setIsPartnerTyping(false);
      clearNextArm();
    });

    socket.on("session_ready", (payload) => {
      setOnlineCount(payload.onlineCount);
    });

    socket.on("online_count", ({ count }) => {
      setOnlineCount(count);
    });

    socket.on("queued", () => {
      setView("waiting");
      setIsPartnerTyping(false);
      setEndedReason(null);
      setMessages([]);
      setSafetyNotice(null);
      clearNextArm();
    });

    socket.on("matched", () => {
      setView("chatting");
      setMessages([]);
      setIsPartnerTyping(false);
      setEndedReason(null);
      setSafetyNotice(null);
      clearNextArm();
    });

    socket.on("message_received", (msg) => {
      setMessages((prev) => {
        if (msg.clientMsgId) {
          const idx = prev.findIndex((m) => m.clientMsgId === msg.clientMsgId);
          if (idx !== -1) {
            const copy = [...prev];
            copy[idx] = {
              id: msg.id,
              clientMsgId: msg.clientMsgId,
              sender: msg.sender,
              text: msg.text,
              createdAt: msg.createdAt,
              redacted: msg.redacted,
            };
            return copy;
          }
        }
        return [
          ...prev,
          {
            id: msg.id,
            clientMsgId: msg.clientMsgId,
            sender: msg.sender,
            text: msg.text,
            createdAt: msg.createdAt,
            redacted: msg.redacted,
          },
        ];
      });

      if (msg.sender === "stranger") {
        setIsPartnerTyping(false);
      }
    });

    socket.on("message_blocked", ({ clientMsgId, reason }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMsgId === clientMsgId ? { ...m, blockedReason: reason } : m
        )
      );
    });

    socket.on("partner_typing", ({ isTyping }) => {
      setIsPartnerTyping(isTyping);
    });

    socket.on("partner_left", ({ reason }) => {
      setView("ended");
      setEndedReason(reason);
      setIsPartnerTyping(false);
      clearNextArm();
      stopTypingEmit();
    });

    socket.on("safety_notice", (notice) => {
      setSafetyNotice(notice);
    });

    socket.on("error", ({ code, message }) => {
      setErrorMsg(message);
      if (code === "BOT_CHECK_FAILED") {
        setView("landing");
      }
    });

    const hbTimer = setInterval(() => {
      if (socket.connected) {
        socket.emit("heartbeat");
      }
    }, CHAT_CONSTANTS.HEARTBEAT_INTERVAL_MS);

    void fetch(`${WS_URL}/api/session`, { credentials: "include" })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Session initialization failed: ${response.status}`);
        }
        if (!cancelled) socket.connect();
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error("[session] initialization failed:", err);
        setErrorMsg("Could not start an anonymous session. Please refresh.");
      });

    return () => {
      cancelled = true;
      clearInterval(hbTimer);
      clearNextArm();
      stopTypingEmit();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [clearNextArm, stopTypingEmit]);

  const startChat = useCallback((turnstileToken?: string) => {
    setErrorMsg(null);
    setSafetyNotice(null);
    setMessages([]);
    setEndedReason(null);
    setView("waiting");
    socketRef.current?.emit("join_queue", {
      turnstileToken,
      locale: "en",
    });
  }, []);

  const cancelSearch = useCallback(() => {
    socketRef.current?.emit("leave_queue");
    setView("landing");
    clearNextArm();
  }, [clearNextArm]);

  const notifyTyping = useCallback(() => {
    if (view !== "chatting") return;
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socketRef.current?.emit("typing_start");
    }
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
    }
    typingStopTimerRef.current = setTimeout(() => {
      isTypingRef.current = false;
      socketRef.current?.emit("typing_stop");
    }, 2_000);
  }, [view]);

  const sendMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim();
      if (!text || view !== "chatting") return;

      const clientMsgId = crypto.randomUUID();
      setMessages((prev) => [
        ...prev,
        {
          id: clientMsgId,
          clientMsgId,
          sender: "me",
          text,
          createdAt: new Date().toISOString(),
        },
      ]);

      stopTypingEmit();
      socketRef.current?.emit("send_message", { clientMsgId, text });
    },
    [stopTypingEmit, view]
  );

  // Double-tap Next guard prevents accidental skips mid-sentence
  const handleNextClick = useCallback(() => {
    if (view === "ended") {
      clearNextArm();
      setView("waiting");
      setMessages([]);
      setSafetyNotice(null);
      setEndedReason(null);
      socketRef.current?.emit("next_stranger");
      return;
    }

    if (!isNextArmed) {
      setIsNextArmed(true);
      nextArmTimerRef.current = setTimeout(() => {
        setIsNextArmed(false);
      }, CHAT_CONSTANTS.DOUBLE_TAP_NEXT_WINDOW_MS);
      return;
    }

    clearNextArm();
    stopTypingEmit();
    setView("waiting");
    setMessages([]);
    setSafetyNotice(null);
    setEndedReason(null);
    socketRef.current?.emit("next_stranger");
  }, [clearNextArm, isNextArmed, stopTypingEmit, view]);

  const blockUser = useCallback(() => {
    stopTypingEmit();
    clearNextArm();
    socketRef.current?.emit("block_user");
    setView("ended");
    setEndedReason("left");
  }, [clearNextArm, stopTypingEmit]);

  const reportUser = useCallback(
    (reason: ReportReason, note?: string) => {
      stopTypingEmit();
      clearNextArm();
      setErrorMsg(null);
      setView("ended");
      setEndedReason("reported");
      setMessages([]);
      setSafetyNotice(null);
      socketRef.current?.emit("report_user", { reason, note }, ({ ok }) => {
        if (!ok) {
          setErrorMsg(
            "The chat ended, but the report was not saved. You can continue with a new stranger."
          );
          return;
        }

        setView("waiting");
        socketRef.current?.emit("next_stranger");
      });
    },
    [clearNextArm, stopTypingEmit]
  );

  return {
    connected,
    view,
    onlineCount,
    messages,
    isPartnerTyping,
    endedReason,
    isNextArmed,
    safetyNotice,
    errorMsg,
    startChat,
    cancelSearch,
    sendMessage,
    notifyTyping,
    handleNextClick,
    blockUser,
    reportUser,
    dismissSafetyNotice: () => setSafetyNotice(null),
    dismissError: () => setErrorMsg(null),
  };
}
