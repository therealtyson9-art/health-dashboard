# Apple Health Data Directory

Place your Apple Health export files here. The dashboard reads these on every "Sync All".

## Supported File Types

### `health_*.json` — Apple Health Metrics

Supports two formats:

**Format 1 — Health Auto Export app (recommended):**
```json
{
  "data": {
    "metrics": [
      {
        "name": "heart_rate",
        "units": "bpm",
        "data": [
          { "date": "2026-02-21 08:00:00 -0600", "Avg": 62, "Min": 48, "Max": 95 }
        ]
      },
      {
        "name": "heart_rate_variability",
        "units": "ms",
        "data": [
          { "date": "2026-02-21 07:00:00 -0600", "Avg": 52.3 }
        ]
      }
    ]
  }
}
```

**Format 2 — Simple array:**
```json
[
  { "date": "2026-02-21", "type": "HeartRate", "value": 62, "unit": "bpm" },
  { "date": "2026-02-21", "type": "StepCount", "value": 8432, "unit": "count" }
]
```

### `daily_*.jsonl` — Workout Data

One JSON object per line:
```jsonl
{"date":"2026-02-21","workout":"Strength Training","duration_min":45,"calories":320}
{"date":"2026-02-22","workout":"Running","duration_min":30,"calories":280,"distance_km":4.2}
```

### `recovery_scores.json` — Pre-calculated Recovery Scores

Optional. If present, overrides the auto-calculated recovery score.
Produced by KShull's `recovery-score.js`.
```json
[
  {"date":"2026-02-21","score":78,"hrv":52,"rhr":58},
  {"date":"2026-02-22","score":65,"hrv":44,"rhr":62}
]
```

## Supported Metric Names

| Apple Health name | DB column |
|---|---|
| `heart_rate` / `HeartRate` | `resting_hr` |
| `heart_rate_variability` / `HeartRateVariability` / `hrv_sdnn` | `hrv_ms` |
| `step_count` / `StepCount` / `steps` | `steps` |
| `active_energy` / `ActiveEnergyBurned` | `active_calories` |
| `sleep_analysis` / `SleepAnalysis` | `sleep_hours` |
| `oxygen_saturation` / `OxygenSaturation` / `BloodOxygen` | `spo2_pct` |

## Setup

```bash
# Set data directory (default: ./data/apple-health)
export HEALTH_DATA_DIR=/path/to/your/health-webhook/data

# Or add to .env.local
echo "HEALTH_DATA_DIR=/home/user/clawd/services/health-webhook/data" >> .env.local
```
