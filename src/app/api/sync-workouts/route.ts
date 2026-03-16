/**
 * Workout JSONL ingestor.
 * Reads daily_*.jsonl files from HEALTH_DATA_DIR and upserts workouts into daily_log.
 *
 * Each line: { "date":"2026-02-21", "workout":"Strength Training", "duration_min":45, "calories":320, "heart_rate_avg":142 }
 */

import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const DATA_DIR = process.env.HEALTH_DATA_DIR
  ? path.resolve(process.env.HEALTH_DATA_DIR)
  : path.join(process.cwd(), "data", "apple-health");

interface WorkoutEntry {
  date?: string;
  day?: string;
  workout?: string;
  workout_type?: string;
  name?: string;
  duration_min?: number;
  duration_seconds?: number;
  calories?: number;
  energy_burned?: number;
  active_energy?: number;
  heart_rate_avg?: number;
  distance_km?: number;
  distance_mi?: number;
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

    // Group workouts by day — take best (most calories) per day
    const dayMap: Record<string, WorkoutEntry & { _cals: number }> = {};

    for (const file of files) {
      const raw = fs.readFileSync(path.join(DATA_DIR, file), "utf8");
      const lines = raw.split("\n").filter((l) => l.trim());

      for (const line of lines) {
        try {
          const entry = JSON.parse(line) as WorkoutEntry;
          const day = entry.date || entry.day || "";
          if (!day) continue;

          const cals =
            entry.calories ??
            entry.energy_burned ??
            entry.active_energy ??
            0;

          if (!dayMap[day] || cals > dayMap[day]._cals) {
            dayMap[day] = { ...entry, _cals: cals };
          }
        } catch {
          // skip malformed lines
        }
      }
    }

    const db = getDb();
    const now = new Date().toISOString();
    let synced = 0;

    for (const [day, entry] of Object.entries(dayMap)) {
      const name = entry.workout || entry.workout_type || entry.name || "Workout";
      const calories = entry.calories ?? entry.energy_burned ?? entry.active_energy ?? null;
      const durationMin =
        entry.duration_min ??
        (entry.duration_seconds ? Math.round(entry.duration_seconds / 60) : null);

      db.prepare(
        `INSERT INTO daily_log (day, workout_completed, workout_name, workout_calories, workout_duration_min, updated_at)
         VALUES (@day, 1, @name, @calories, @durationMin, @now)
         ON CONFLICT(day) DO UPDATE SET
           workout_completed = 1,
           workout_name = @name,
           workout_calories = @calories,
           workout_duration_min = @durationMin,
           updated_at = @now`
      ).run({ day, name, calories, durationMin, now });
      synced++;
    }

    return NextResponse.json({ synced, files: files.length });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
