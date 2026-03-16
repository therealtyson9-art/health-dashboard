/**
 * Workout ingestor — Health Auto Export webhook format.
 *
 * Each line in daily_*.jsonl:
 *   { "timestamp": "...", "data": { "workouts": [ { "name", "start", "duration", "activeEnergyBurned", ... } ] } }
 *
 * - date    → extracted from workout.start ("2026-02-18 15:23:39 -0600" → "2026-02-18")
 * - workout → workout.name
 * - duration_min → workout.duration / 60
 * - calories → workout.activeEnergyBurned.qty * 0.239 (kJ → kcal)
 * - heart_rate_avg → workout.avgHeartRate.qty
 */

import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const DATA_DIR = process.env.HEALTH_DATA_DIR
  ? path.resolve(process.env.HEALTH_DATA_DIR)
  : path.join(process.cwd(), "data", "apple-health");

interface QuantityValue {
  qty: number;
  units: string;
}

interface RawWorkout {
  name?: string;
  start?: string;
  end?: string;
  duration?: number;           // seconds
  activeEnergyBurned?: QuantityValue;
  avgHeartRate?: QuantityValue;
  maxHeartRate?: QuantityValue;
  distance?: QuantityValue;
  isIndoor?: boolean;
  location?: string;
}

interface WebhookLine {
  timestamp?: string;
  data?: {
    workouts?: RawWorkout[];
  };
}

function extractDate(dateStr: string): string {
  // "2026-02-18 15:23:39 -0600" → "2026-02-18"
  return dateStr.slice(0, 10);
}

function kJToKcal(kj: number): number {
  return Math.round(kj * 0.239006);
}

export async function POST() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      return NextResponse.json({ error: `HEALTH_DATA_DIR not found: ${DATA_DIR}` }, { status: 404 });
    }

    const files = fs.readdirSync(DATA_DIR).filter((f) => f.startsWith("daily_") && f.endsWith(".jsonl"));
    if (files.length === 0) {
      return NextResponse.json({ synced: 0, note: "No daily_*.jsonl files found" });
    }

    // day → best workout (highest calories)
    const dayMap: Record<string, {
      name: string;
      durationMin: number | null;
      calories: number | null;
      hrAvg: number | null;
      _cals: number;
    }> = {};

    for (const file of files) {
      const raw = fs.readFileSync(path.join(DATA_DIR, file), "utf8");
      const lines = raw.split("\n").filter((l) => l.trim());

      for (const line of lines) {
        let parsed: WebhookLine;
        try {
          parsed = JSON.parse(line) as WebhookLine;
        } catch {
          continue;
        }

        const workouts = parsed?.data?.workouts;
        if (!Array.isArray(workouts)) continue;

        for (const w of workouts) {
          if (!w.start) continue;
          const day = extractDate(w.start);

          const calories = w.activeEnergyBurned
            ? (w.activeEnergyBurned.units === "kJ"
              ? kJToKcal(w.activeEnergyBurned.qty)
              : Math.round(w.activeEnergyBurned.qty))
            : null;

          const durationMin = w.duration != null ? Math.round(w.duration / 60) : null;
          const hrAvg = w.avgHeartRate?.qty ?? null;
          const cals = calories ?? 0;

          if (!dayMap[day] || cals > dayMap[day]._cals) {
            dayMap[day] = {
              name: w.name ?? "Workout",
              durationMin,
              calories,
              hrAvg,
              _cals: cals,
            };
          }
        }
      }
    }

    const db = getDb();
    const now = new Date().toISOString();
    let synced = 0;

    for (const [day, w] of Object.entries(dayMap)) {
      db.prepare(
        `INSERT INTO daily_log (day, workout_completed, workout_name, workout_calories, workout_duration_min, updated_at)
         VALUES (@day, 1, @name, @calories, @durationMin, @now)
         ON CONFLICT(day) DO UPDATE SET
           workout_completed = 1,
           workout_name = @name,
           workout_calories = @calories,
           workout_duration_min = @durationMin,
           updated_at = @now`
      ).run({ day, name: w.name, calories: w.calories, durationMin: w.durationMin, now });
      synced++;
    }

    return NextResponse.json({ synced, files: files.length, days: Object.keys(dayMap).sort() });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
