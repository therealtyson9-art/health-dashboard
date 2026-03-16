/**
 * Apple Health JSON ingestor.
 * Reads health_*.json files from HEALTH_DATA_DIR and upserts into daily_log.
 *
 * Supports two formats:
 *   1. Health Auto Export: { data: { metrics: [ { name, units, data: [...] } ] } }
 *   2. Simple array:       [ { date, value, unit, type } ]
 */

import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const DATA_DIR = process.env.HEALTH_DATA_DIR
  ? path.resolve(process.env.HEALTH_DATA_DIR)
  : path.join(process.cwd(), "data", "apple-health");

// Maps Apple Health metric names → DB column
const METRIC_MAP: Record<string, string> = {
  // Heart Rate
  heart_rate: "resting_hr",
  HeartRate: "resting_hr",
  // HRV
  heart_rate_variability: "hrv_ms",
  HeartRateVariability: "hrv_ms",
  hrv_sdnn: "hrv_ms",
  heartRateVariabilitySDNN: "hrv_ms",
  // Steps
  step_count: "steps",
  StepCount: "steps",
  steps: "steps",
  // Active Energy
  active_energy: "active_calories",
  ActiveEnergyBurned: "active_calories",
  active_energy_burned: "active_calories",
  // Sleep
  sleep_analysis: "sleep_hours",
  SleepAnalysis: "sleep_hours",
  sleep: "sleep_hours",
  // SpO2
  oxygen_saturation: "spo2_pct",
  OxygenSaturation: "spo2_pct",
  blood_oxygen: "spo2_pct",
  BloodOxygen: "spo2_pct",
};

// Which columns sum vs avg per day
const SUM_COLS = new Set(["steps", "active_calories", "sleep_hours"]);

type DayMap = Record<string, Record<string, number[]>>;

function extractDate(dateStr: string): string {
  // Handles "2026-02-21", "2026-02-21 08:00:00 -0600", "2026-02-21T08:00:00"
  return dateStr.slice(0, 10);
}

function parseHealthAutoExport(json: Record<string, unknown>, dayMap: DayMap) {
  const data = json.data as Record<string, unknown> | undefined;
  if (!data) return;
  const metrics = data.metrics as Array<Record<string, unknown>> | undefined;
  if (!Array.isArray(metrics)) return;

  for (const metric of metrics) {
    const name = (metric.name as string) || "";
    const col = METRIC_MAP[name];
    if (!col) continue;

    const entries = metric.data as Array<Record<string, unknown>> | undefined;
    if (!Array.isArray(entries)) continue;

    for (const entry of entries) {
      const dateStr = (entry.date as string) || "";
      if (!dateStr) continue;
      const day = extractDate(dateStr);

      // Health Auto Export uses Avg/Min/Max or just qty
      let val: number | null = null;
      if (col === "sleep_hours") {
        // Sleep: use "value" or "Asleep" qty in hours
        const qty = (entry.qty as number) ?? (entry.value as number) ?? null;
        if (qty != null) val = qty / 3600; // convert seconds to hours if large
        if (val !== null && val > 24) val = val / 3600; // was in seconds
      } else {
        val = (entry.Avg as number) ?? (entry.qty as number) ?? (entry.value as number) ?? null;
      }

      if (val === null) continue;
      if (!dayMap[day]) dayMap[day] = {};
      if (!dayMap[day][col]) dayMap[day][col] = [];
      dayMap[day][col].push(val);
    }
  }
}

function parseSimpleArray(arr: Array<Record<string, unknown>>, dayMap: DayMap) {
  for (const entry of arr) {
    const name = (entry.type as string) || (entry.metric as string) || "";
    const col = METRIC_MAP[name];
    if (!col) continue;

    const dateStr = (entry.date as string) || (entry.startDate as string) || "";
    if (!dateStr) continue;
    const day = extractDate(dateStr);

    let val = (entry.value as number) ?? null;
    if (val === null) continue;

    if (col === "sleep_hours" && val > 24) val = val / 3600;

    if (!dayMap[day]) dayMap[day] = {};
    if (!dayMap[day][col]) dayMap[day][col] = [];
    dayMap[day][col].push(val);
  }
}

export async function POST() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      return NextResponse.json({ error: `HEALTH_DATA_DIR not found: ${DATA_DIR}` }, { status: 404 });
    }

    const files = fs.readdirSync(DATA_DIR).filter((f) => f.startsWith("health_") && f.endsWith(".json"));
    if (files.length === 0) {
      return NextResponse.json({ synced: 0, days: [], note: "No health_*.json files found" });
    }

    const dayMap: DayMap = {};

    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(DATA_DIR, file), "utf8");
        const json = JSON.parse(raw);

        if (Array.isArray(json)) {
          parseSimpleArray(json as Array<Record<string, unknown>>, dayMap);
        } else if (json && typeof json === "object") {
          parseHealthAutoExport(json as Record<string, unknown>, dayMap);
        }
      } catch {
        // Skip malformed files
      }
    }

    const db = getDb();
    const now = new Date().toISOString();
    let synced = 0;

    for (const [day, cols] of Object.entries(dayMap)) {
      const updates: Record<string, number> = {};
      for (const [col, vals] of Object.entries(cols)) {
        if (vals.length === 0) continue;
        updates[col] = SUM_COLS.has(col)
          ? vals.reduce((a, b) => a + b, 0)
          : vals.reduce((a, b) => a + b, 0) / vals.length;
        if (col === "spo2_pct" && updates[col] > 1) {
          // Keep as percentage (already 0-100), not 0-1
        }
        updates[col] = Math.round(updates[col] * 100) / 100;
      }
      if (Object.keys(updates).length === 0) continue;

      // Upsert
      const setClauses = Object.keys(updates)
        .map((c) => `${c} = @${c}`)
        .join(", ");
      db.prepare(
        `INSERT INTO daily_log (day, apple_synced_at, updated_at, ${Object.keys(updates).join(", ")})
         VALUES (@day, @now, @now, ${Object.keys(updates).map((c) => `@${c}`).join(", ")})
         ON CONFLICT(day) DO UPDATE SET apple_synced_at = @now, updated_at = @now, ${setClauses}`
      ).run({ day, now, ...updates });
      synced++;
    }

    return NextResponse.json({ synced, days: Object.keys(dayMap).sort(), files: files.length });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
