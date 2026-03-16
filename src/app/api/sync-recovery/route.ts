/**
 * Recovery Score calculator.
 * Reads recovery_scores.json if present (pre-calculated by KShull's recovery-score.js),
 * otherwise calculates from HRV + RHR + Sleep in daily_log.
 *
 * Formula (when calculating):
 *   score = HRV component (40pts) + RHR component (30pts) + Sleep component (20pts) + 10 base
 */

import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const DATA_DIR = process.env.HEALTH_DATA_DIR
  ? path.resolve(process.env.HEALTH_DATA_DIR)
  : path.join(process.cwd(), "data", "apple-health");

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function calcScore(hrv: number | null, rhr: number | null, sleep: number | null): number {
  const hrvPts = hrv != null ? (hrv / 80) * 40 : 20; // default mid if missing
  const rhrPts = rhr != null ? Math.max(0, ((60 - rhr) / 20) * 30) : 15;
  const sleepPts = sleep != null ? (sleep / 8) * 20 : 10;
  return clamp(Math.round(hrvPts + rhrPts + sleepPts + 10), 0, 100);
}

interface RecoveryEntry {
  date?: string;
  day?: string;
  score?: number;
  hrv?: number;
  hrv_ms?: number;
  rhr?: number;
  resting_hr?: number;
}

export async function POST() {
  try {
    const db = getDb();
    const now = new Date().toISOString();
    let synced = 0;
    let source = "calculated";

    // Try pre-calculated file first
    const recoveryFile = path.join(DATA_DIR, "recovery_scores.json");
    if (fs.existsSync(recoveryFile)) {
      source = "file";
      const entries = JSON.parse(fs.readFileSync(recoveryFile, "utf8")) as RecoveryEntry[];

      for (const entry of entries) {
        const day = entry.date || entry.day || "";
        if (!day || !entry.score) continue;

        db.prepare(
          `INSERT INTO daily_log (day, recovery_score, updated_at)
           VALUES (@day, @score, @now)
           ON CONFLICT(day) DO UPDATE SET recovery_score = @score, updated_at = @now`
        ).run({ day, score: entry.score, now });
        synced++;
      }
    } else {
      // Calculate from existing data
      const rows = db
        .prepare("SELECT day, hrv_ms, resting_hr, sleep_hours FROM daily_log WHERE recovery_score IS NULL OR recovery_score = 0")
        .all() as Array<{ day: string; hrv_ms: number | null; resting_hr: number | null; sleep_hours: number | null }>;

      for (const row of rows) {
        const score = calcScore(row.hrv_ms, row.resting_hr, row.sleep_hours);
        db.prepare(
          "UPDATE daily_log SET recovery_score = @score, updated_at = @now WHERE day = @day"
        ).run({ score, now, day: row.day });
        synced++;
      }
    }

    return NextResponse.json({ synced, source });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
