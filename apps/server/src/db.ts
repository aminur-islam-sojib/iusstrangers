import crypto from "node:crypto";
import fs from "node:fs";
import pg from "pg";
import type { ReportReason } from "@stranger-chat/shared";
import { env } from "./config.js";
import type { BufferedMessage } from "./matchmaker.js";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
});

const SCHEMA_SQL = fs.readFileSync(
  new URL("./sql/schema.sql", import.meta.url),
  "utf8"
);

export function hashIdentifier(value: string): string {
  return crypto
    .createHash("sha256")
    .update(`${env.IP_HASH_SALT}:${value}`)
    .digest("hex");
}

export async function initDatabase(): Promise<boolean> {
  try {
    await pool.query(SCHEMA_SQL);
    console.log("[db] schema verified");
    return true;
  } catch (err) {
    console.error(
      "[db] unavailable at startup:",
      err instanceof Error ? err.message : err
    );
    if (env.NODE_ENV === "production") {
      throw err;
    }
    return false;
  }
}

export interface ActiveBan {
  id: string;
  banCode: string;
  reason: string;
  expiresAt: string | null;
}

export async function getActiveBan(
  sessionId: string,
  ipHash: string | null
): Promise<ActiveBan | null> {
  try {
    const sessionHash = hashIdentifier(sessionId);
    const { rows } = await pool.query<{
      id: string;
      ban_code: string;
      reason: string;
      expires_at: Date | null;
    }>(
      `SELECT id, ban_code, reason, expires_at
       FROM bans
       WHERE lifted_at IS NULL
         AND (expires_at IS NULL OR expires_at > NOW())
         AND (session_hash = $1 OR ($2::text IS NOT NULL AND ip_hash = $2))
       ORDER BY expires_at DESC NULLS FIRST
       LIMIT 1`,
      [sessionHash, ipHash]
    );

    const row = rows[0];
    if (!row) return null;

    return {
      id: row.id,
      banCode: row.ban_code,
      reason: row.reason,
      expiresAt: row.expires_at ? row.expires_at.toISOString() : null,
    };
  } catch (err) {
    console.error("[db] getActiveBan error:", err);
    return null;
  }
}

export async function saveReportSnapshot(params: {
  roomId: string;
  reporterSessionId: string;
  reportedSessionId: string | null;
  reportedIpHash: string | null;
  reason: ReportReason;
  note?: string;
  transcript: BufferedMessage[];
}): Promise<string | null> {
  try {
    const reportId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO reports (
        id, room_id, reporter_session_hash, reported_session_hash,
        reported_ip_hash, reason, note, transcript
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        reportId,
        params.roomId,
        hashIdentifier(params.reporterSessionId),
        params.reportedSessionId
          ? hashIdentifier(params.reportedSessionId)
          : null,
        params.reportedIpHash,
        params.reason,
        params.note ?? null,
        JSON.stringify(params.transcript),
      ]
    );

    await pool.query(
      `INSERT INTO daily_metrics (day, reports_filed)
       VALUES (CURRENT_DATE, 1)
       ON CONFLICT (day)
       DO UPDATE SET reports_filed = daily_metrics.reports_filed + 1`
    );

    return reportId;
  } catch (err) {
    console.error("[db] saveReportSnapshot error:", err);
    return null;
  }
}

export type AppealResult =
  | { ok: true; appealId: string }
  | { ok: false; status: number; message: string };

export async function createAppeal(
  banCode: string,
  message: string
): Promise<AppealResult> {
  const normalizedCode = banCode.trim().toUpperCase();

  const banRes = await pool.query<{ id: string }>(
    `SELECT id FROM bans WHERE UPPER(ban_code) = $1 LIMIT 1`,
    [normalizedCode]
  );

  const ban = banRes.rows[0];
  if (!ban) {
    return { ok: false, status: 404, message: "Ban ID not found." };
  }

  const existing = await pool.query<{ id: string }>(
    `SELECT id FROM appeals WHERE ban_id = $1 AND status = 'pending' LIMIT 1`,
    [ban.id]
  );

  if (existing.rows.length > 0) {
    return {
      ok: false,
      status: 409,
      message: "An appeal for this Ban ID is already under review.",
    };
  }

  const appealId = crypto.randomUUID();
  await pool.query(
    `INSERT INTO appeals (id, ban_id, ban_code, message)
     VALUES ($1, $2, $3, $4)`,
    [appealId, ban.id, normalizedCode, message]
  );

  return { ok: true, appealId };
}

export async function closeDatabase(): Promise<void> {
  await pool.end().catch(() => {});
}
