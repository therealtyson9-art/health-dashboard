/**
 * Generates 30 days of realistic Apple Health sample data.
 * Usage: tsx scripts/generate-sample-data.ts
 */
import fs from "fs";
import path from "path";

const OUT = path.join(process.cwd(), "data", "apple-health");
fs.mkdirSync(OUT, { recursive: true });

function dateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function rand(min: number, max: number, decimals = 0): number {
  const v = Math.random() * (max - min) + min;
  return decimals > 0 ? Math.round(v * 10 ** decimals) / 10 ** decimals : Math.round(v);
}

// Health Auto Export format
const metrics: Record<string, Array<{ date: string; Avg: number; Min?: number; Max?: number }>> = {
  heart_rate: [],
  heart_rate_variability: [],
  step_count: [],
  active_energy: [],
  oxygen_saturation: [],
  sleep_analysis: [],
};

for (let i = 29; i >= 0; i--) {
  const day = dateStr(i);
  metrics.heart_rate.push({ date: `${day} 07:00:00 -0600`, Avg: rand(55, 72), Min: rand(42, 55), Max: rand(90, 130) });
  metrics.heart_rate_variability.push({ date: `${day} 06:30:00 -0600`, Avg: rand(35, 75, 1) });
  metrics.step_count.push({ date: `${day} 23:59:00 -0600`, Avg: rand(4000, 14000) });
  metrics.active_energy.push({ date: `${day} 23:59:00 -0600`, Avg: rand(300, 900) });
  metrics.oxygen_saturation.push({ date: `${day} 07:00:00 -0600`, Avg: rand(95, 99, 1) });
  metrics.sleep_analysis.push({ date: `${day} 07:00:00 -0600`, Avg: rand(5.5, 8.5, 1) });
}

const healthExport = {
  data: {
    metrics: Object.entries(metrics).map(([name, data]) => ({ name, units: name === "step_count" ? "count" : name === "active_energy" ? "kcal" : name === "oxygen_saturation" ? "%" : name === "sleep_analysis" ? "hr" : name === "heart_rate" ? "bpm" : "ms", data })),
  },
};

fs.writeFileSync(path.join(OUT, "health_export.json"), JSON.stringify(healthExport, null, 2));
console.log("✅ health_export.json written");

// Workout JSONL
const workouts = ["Strength Training", "Running", "Cycling", "HIIT", "Yoga", "Swimming", "Rest"];
const lines: string[] = [];
for (let i = 29; i >= 0; i--) {
  const day = dateStr(i);
  if (Math.random() > 0.2) { // 80% chance of workout
    const workout = workouts[Math.floor(Math.random() * (workouts.length - 1))];
    lines.push(JSON.stringify({
      date: day,
      workout,
      duration_min: rand(20, 75),
      calories: rand(150, 600),
      heart_rate_avg: rand(120, 165),
      distance_km: workout === "Running" || workout === "Cycling" ? rand(2, 12, 1) : undefined,
    }));
  }
}
fs.writeFileSync(path.join(OUT, "daily_workouts.jsonl"), lines.join("\n") + "\n");
console.log("✅ daily_workouts.jsonl written");

// Recovery scores
const recovery = [];
for (let i = 29; i >= 0; i--) {
  const day = dateStr(i);
  recovery.push({ date: day, score: rand(40, 95), hrv: rand(30, 75), rhr: rand(52, 72) });
}
fs.writeFileSync(path.join(OUT, "recovery_scores.json"), JSON.stringify(recovery, null, 2));
console.log("✅ recovery_scores.json written");

console.log(`\nSample data in: ${OUT}`);
console.log("Set HEALTH_DATA_DIR to this path and click Sync All.");
