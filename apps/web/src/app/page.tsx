"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  ArrowRight,
  Flag,
  Loader2,
  Send,
  ShieldCheck,
} from "lucide-react";
import { CHAT_CONSTANTS } from "@stranger-chat/shared";
import { ReportModal } from "@/components/ReportModal";
import { SafetyNoticeCard } from "@/components/SafetyNoticeCard";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { useStrangerChat } from "@/hooks/useStrangerChat";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

const ICEBREAKERS = [
  "What's the best song you heard this week?",
  "Tea or coffee at midnight?",
  "Tell me one unpopular opinion you stand by.",
  "If you could leave Dhaka for 3 days, where would you go?",
];

export default function HomePage() {
  const {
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
    dismissSafetyNotice,
    dismissError,
  } = useStrangerChat();

  const [agreed, setAgreed] = useState(false);
  const [draft, setDraft] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [icebreakerIdx] = useState(() =>
    Math.floor(Math.random() * ICEBREAKERS.length)
  );
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isPartnerTyping, view]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendMessage(draft);
    setDraft("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!draft.trim()) return;
      sendMessage(draft);
      setDraft("");
    }
  };

  const handleTurnstileToken = useCallback((token: string | null) => {
    setTurnstileToken(token);
  }, []);

  const handleStartChat = () => {
    startChat(turnstileToken ?? undefined);
    setTurnstileToken(null);
    setTurnstileKey((key) => key + 1);
  };

  const endedText =
    endedReason === "disconnected"
      ? "Stranger disconnected."
      : endedReason === "next"
      ? "Stranger skipped to someone new."
      : endedReason === "reported"
      ? "Chat ended."
      : "Chat ended.";

  return (
    <main className="flex h-[100dvh] w-full flex-col overflow-hidden bg-brand-background text-brand-text">
      {/* Header */}
      <header className="safe-pt shrink-0 border-b border-brand-border bg-brand-background/95 px-4 pb-2.5 backdrop-blur">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between">
          <div className="flex items-center gap-2">
            <Image
              src="/iusstraner.svg"
              alt=""
              width={32}
              height={32}
              priority
              className="h-8 w-8 rounded-lg object-cover"
            />
            <span className="text-sm font-semibold tracking-tight">
              IUSstrangers
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-border bg-brand-background px-2.5 py-1 text-xs font-medium text-brand-text">
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? "bg-brand-online" : "bg-amber-500"
                }`}
              />
              {onlineCount.toLocaleString()} online
            </span>

            {view === "chatting" && (
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                aria-label="Report or block stranger"
                className="rounded-lg border border-brand-border p-1.5 text-brand-text/70 hover:border-brand-primary hover:text-brand-primary"
              >
                <Flag className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Error banner */}
      {errorMsg && (
        <div className="shrink-0 bg-red-600 px-4 py-2 text-center text-xs font-medium text-white">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={dismissError}
              className="underline opacity-90 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* LANDING VIEW */}
      {view === "landing" && (
        <section className="flex flex-1 flex-col items-center justify-center px-5 py-8">
          <div className="w-full max-w-sm text-center">
            <span className="mb-3 inline-flex rounded-full border border-brand-border bg-white px-3 py-1 text-[11px] font-semibold tracking-wide text-brand-primary">
              UNIVERSITY OF SCHOLARS
            </span>
            <h1 className="text-3xl font-bold tracking-tight">
              Your campus, one chat at a time.
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-brand-text/75">
              A casual, anonymous place for the University of Scholars
              community to meet and chat. No login or profile needed.
            </p>

            <div className="mt-6 rounded-2xl border border-brand-border bg-white p-4 text-left text-xs text-brand-text/75">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-brand-text">
                <ShieldCheck className="h-4 w-4 text-brand-primary" />
                Keep it kind
              </div>
              <ul className="space-y-1">
                <li>• You must be 18 or older.</li>
                <li>• Be kind — no harassment, hate, or spam.</li>
                <li>• Keep phone numbers, links, and socials private.</li>
                <li>• Keep it human — no bots.</li>
              </ul>

              <label className="mt-3.5 flex cursor-pointer items-center gap-2 text-xs font-medium text-brand-text">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="h-4 w-4 accent-brand-primary"
                />
                I am 18+ and agree to the guidelines
              </label>
            </div>

            {TURNSTILE_SITE_KEY && (
              <TurnstileWidget
                key={turnstileKey}
                siteKey={TURNSTILE_SITE_KEY}
                onToken={handleTurnstileToken}
              />
            )}

            <button
              type="button"
              disabled={
                !connected ||
                !agreed ||
                (Boolean(TURNSTILE_SITE_KEY) && !turnstileToken)
              }
              onClick={handleStartChat}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-primary px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-secondary disabled:cursor-not-allowed disabled:opacity-50"
            >
              {!connected
                ? "Connecting..."
                : TURNSTILE_SITE_KEY && !turnstileToken
                ? "Verify to continue"
                : "Meet someone"}
              {connected && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </section>
      )}

      {/* WAITING VIEW */}
      {view === "waiting" && (
        <section className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-brand-primary" />
          <h2 className="mt-4 text-lg font-semibold">
            Finding your next chat...
          </h2>
          <p className="mt-1.5 max-w-xs text-xs text-brand-text/65">
            Icebreaker idea: &ldquo;{ICEBREAKERS[icebreakerIdx]}&rdquo;
          </p>
          <button
            type="button"
            onClick={cancelSearch}
            className="mt-6 rounded-xl border border-brand-border px-4 py-2 text-sm font-medium text-brand-text hover:bg-brand-border/40"
          >
            Cancel
          </button>
        </section>
      )}

      {/* ACTIVE CHAT / ENDED VIEW */}
      {(view === "chatting" || view === "ended") && (
        <>
          <div className="flex-1 overflow-y-auto px-4 py-4">
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-2.5">
              <div className="mb-2 text-center text-xs text-brand-text/65">
                You&apos;re chatting anonymously. Say hello!
              </div>

              {messages.map((msg) => {
                const isMe = msg.sender === "me";
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isMe ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[82%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                        msg.blockedReason
                          ? "border border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                          : isMe
                          ? "rounded-br-sm bg-brand-primary text-white"
                          : "rounded-bl-sm border border-brand-border bg-brand-received text-brand-text"
                      }`}
                    >
                      {msg.text}
                    </div>
                    {msg.redacted && (
                      <span className="mt-0.5 px-1 text-[10px] text-brand-text/55">
                        Contact info hidden for safety
                      </span>
                    )}
                    {msg.blockedReason && (
                      <span className="mt-0.5 px-1 text-[10px] text-amber-600 dark:text-amber-400">
                        {msg.blockedReason}
                      </span>
                    )}
                  </div>
                );
              })}

              {isPartnerTyping && view === "chatting" && (
                <div className="text-xs italic text-brand-text/65">
                  Your chat partner is typing...
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Bottom Composer / Ended Bar */}
          <footer className="safe-pb shrink-0 border-t border-brand-border bg-brand-background px-3 pt-2.5">
            {safetyNotice && (
              <SafetyNoticeCard
                notice={safetyNotice}
                onDismiss={dismissSafetyNotice}
              />
            )}

            {view === "ended" ? (
              <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 rounded-xl border border-brand-border bg-white px-4 py-3">
                <span className="text-sm font-medium text-brand-text">
                  {endedText}
                </span>
                <button
                  type="button"
                  onClick={handleNextClick}
                  className="shrink-0 rounded-xl bg-brand-primary px-4 py-2 text-sm font-semibold text-white hover:bg-brand-secondary"
                >
                  New stranger
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="mx-auto flex w-full max-w-2xl items-end gap-2"
              >
                <button
                  type="button"
                  onClick={handleNextClick}
                  className={`h-11 shrink-0 rounded-xl border px-3 text-xs font-semibold transition ${
                    isNextArmed
                      ? "border-red-500 bg-red-600 text-white"
                      : "border-brand-border bg-brand-received text-brand-text hover:bg-brand-border"
                  }`}
                >
                  {isNextArmed ? "Sure?" : "Next"}
                </button>

                <textarea
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    notifyTyping();
                  }}
                  onKeyDown={handleKeyDown}
                  maxLength={CHAT_CONSTANTS.MAX_MESSAGE_LENGTH}
                  rows={1}
                  placeholder="Write a message..."
                  className="max-h-28 min-h-[2.75rem] flex-1 resize-none rounded-xl border border-brand-border bg-white px-3.5 py-2.5 text-sm text-brand-text outline-none focus:border-brand-primary"
                />

                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-primary text-white transition hover:bg-brand-secondary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )}
          </footer>
        </>
      )}

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmitReport={reportUser}
        onBlockOnly={blockUser}
      />
    </main>
  );
}
