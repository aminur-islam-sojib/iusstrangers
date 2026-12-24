"use client";

import { useState } from "react";
import { ShieldAlert, X, Ban } from "lucide-react";
import type { ReportReason } from "@stranger-chat/shared";

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitReport: (reason: ReportReason, note?: string) => void;
  onBlockOnly: () => void;
}

const REPORT_OPTIONS: {
  value: ReportReason;
  label: string;
  desc: string;
}[] = [
  { value: "spam", label: "Spam or scam", desc: "Ads, links, or promoting" },
  { value: "bot", label: "Bot or AI", desc: "Automated replies" },
  {
    value: "harassment",
    label: "Abuse or harassment",
    desc: "Threats, hate, or sexual content",
  },
  {
    value: "under_18",
    label: "Under 18",
    desc: "User appears to be underage",
  },
  {
    value: "danger",
    label: "Someone in danger",
    desc: "Immediate threat or harm",
  },
];

export function ReportModal({
  open,
  onClose,
  onSubmitReport,
  onBlockOnly,
}: ReportModalProps) {
  const [reason, setReason] = useState<ReportReason>("harassment");
  const [note, setNote] = useState("");

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Report or block stranger"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-500" />
            <h2 className="text-base font-semibold">Report or block</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
          Reporting ends this chat, blocks this stranger, and saves recent
          messages for safety review.
        </p>

        <div className="mb-3 space-y-1.5">
          {REPORT_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-2.5 transition ${
                reason === opt.value
                  ? "border-red-500/60 bg-red-50/70 dark:bg-red-950/30"
                  : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/60"
              }`}
            >
              <input
                type="radio"
                name="reportReason"
                value={opt.value}
                checked={reason === opt.value}
                onChange={() => setReason(opt.value)}
                className="mt-1 accent-red-500"
              />
              <div>
                <div className="text-sm font-medium">{opt.label}</div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                  {opt.desc}
                </div>
              </div>
            </label>
          ))}
        </div>

        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          placeholder="Optional short note..."
          className="mb-4 w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onBlockOnly();
              onClose();
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 px-3 py-2.5 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <Ban className="h-4 w-4" />
            Block only
          </button>
          <button
            type="button"
            onClick={() => {
              onSubmitReport(reason, note.trim() || undefined);
              setNote("");
              onClose();
            }}
            className="flex-1 rounded-xl bg-red-600 px-3 py-2.5 text-sm font-medium text-white hover:bg-red-700"
          >
            Report & next
          </button>
        </div>
      </div>
    </div>
  );
}
