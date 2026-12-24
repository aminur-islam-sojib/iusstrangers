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
      <div className="w-full max-w-md rounded-2xl border border-brand-border bg-brand-background p-5 text-brand-text shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-500" />
            <h2 className="text-base font-semibold">Report or block</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-brand-text/65 hover:bg-brand-border/40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3 text-xs text-brand-text/70">
          Reporting ends this chat, blocks this stranger, and saves recent
          messages for safety review.
        </p>

        <div className="mb-3 space-y-1.5">
          {REPORT_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-2.5 transition ${
                reason === opt.value
                  ? "border-brand-primary/60 bg-brand-border/50"
                  : "border-brand-border hover:bg-brand-border/30"
              }`}
            >
              <input
                type="radio"
                name="reportReason"
                value={opt.value}
                checked={reason === opt.value}
                onChange={() => setReason(opt.value)}
                className="mt-1 accent-brand-primary"
              />
              <div>
                <div className="text-sm font-medium">{opt.label}</div>
                <div className="text-xs text-brand-text/65">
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
          className="mb-4 w-full resize-none rounded-xl border border-brand-border bg-white px-3 py-2 text-sm outline-none focus:border-brand-primary"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onBlockOnly();
              onClose();
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-brand-border px-3 py-2.5 text-sm font-medium hover:bg-brand-border/40"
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
            className="flex-1 rounded-xl bg-brand-primary px-3 py-2.5 text-sm font-medium text-white hover:bg-brand-secondary"
          >
            Report & next
          </button>
        </div>
      </div>
    </div>
  );
}
