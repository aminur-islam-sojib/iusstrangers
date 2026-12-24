"use client";

import { AlertTriangle, HeartHandshake, Phone, X } from "lucide-react";
import type { SafetyNoticePayload } from "@stranger-chat/shared";

interface SafetyNoticeCardProps {
  notice: SafetyNoticePayload;
  onDismiss: () => void;
}

export function SafetyNoticeCard({ notice, onDismiss }: SafetyNoticeCardProps) {
  const isCrisis = notice.kind === "crisis_helpline";

  return (
    <div
      className={`mx-auto mb-2 w-full max-w-2xl rounded-xl border p-3 text-sm ${
        isCrisis
          ? "border-amber-400/70 bg-amber-50 text-amber-950 dark:border-amber-600/60 dark:bg-amber-950/50 dark:text-amber-100"
          : "border-zinc-300 bg-white text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isCrisis ? (
          <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
        ) : (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
        )}
        <div className="flex-1">
          <p className="leading-snug">{notice.message}</p>

          {isCrisis && (
            <div className="mt-2.5 flex flex-wrap gap-2 text-xs font-medium">
              <a
                href="tel:999"
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-white hover:bg-amber-700"
              >
                <Phone className="h-3.5 w-3.5" />
                Call 999
              </a>
              <a
                href="tel:+8809612119911"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-white px-2.5 py-1.5 text-amber-900 hover:bg-amber-100 dark:bg-amber-900/40 dark:text-amber-100"
              >
                Kaan Pete Roi
              </a>
              <a
                href="tel:109"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-white px-2.5 py-1.5 text-amber-900 hover:bg-amber-100 dark:bg-amber-900/40 dark:text-amber-100"
              >
                109
              </a>
              <a
                href="tel:1098"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-white px-2.5 py-1.5 text-amber-900 hover:bg-amber-100 dark:bg-amber-900/40 dark:text-amber-100"
              >
                1098
              </a>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="rounded-md p-1 opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
