"use client";

import { memo, useMemo } from "react";
import { useDailyLogs } from "@/lib/hooks/use-health-data";
import type { DailyLog } from "@/lib/types";

const CARD: React.CSSProperties = {
  background: "#111",
  borderRadius: 16,
  padding: "20px",
  border: "1px solid #1a1a1a",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
};

function scoreColor(s: number | null) {
  if (!s) return "#444";
  return s >= 70 ? "var(--accent)" : s >= 50 ? "#f0c040" : "#e05252";
}

function scoreLabel(s: number | null): string {
  if (!s) return "Sin datos";
  if (s >= 80) return "🟢 Entrena fuerte";
  if (s >= 60) return "🟡 Esfuerzo moderado";
  return "🔴 Día de descanso";
}

const Ring = memo(function Ring({
  value,
  max,
  color = "var(--accent)",
  size = 120,
  unit,
  label,
}: {
  value: number | null;
  max: number;
  color?: string;
  size?: number;
  unit?: string;
  label?: string;
}) {
  const v = value ?? 0;
  const pct = Math.min(v / max, 1);
  const r = size * 0.38,
    cx = size / 2,
    cy = size / 2,
    sw = size * 0.1;
  const circ = Math.round(2 * Math.PI * r * 10) / 10;
  const offset = Math.round(circ * (1 - pct) * 10) / 10;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#1a1a1a" strokeWidth={sw} />
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeDasharray={`${circ}`}
          strokeDashoffset={value != null ? offset : circ}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cy})`}
          style={{ transition: "stroke-dashoffset 0.6s" }}
        />
        {value != null ? (
          <>
            <text
              x={cx}
              y={unit ? cy - size * 0.05 : cy + 1}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#fff"
              fontSize={size * 0.24}
              fontWeight="800"
            >
              {Math.round(v)}
            </text>
            {unit && (
              <text
                x={cx}
                y={cy + size * 0.14}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#555"
                fontSize={size * 0.1}
                fontWeight="500"
              >
                {unit}
              </text>
            )}
          </>
        ) : (
          <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="central" fill="#444" fontSize={size * 0.14}>
            —
          </text>
        )}
      </svg>
      {label && <span style={{ fontSize: 11, color: "#666", fontWeight: 500 }}>{label}</span>}
    </div>
  );
});

const Bars = memo(function Bars({
  data,
  labels,
  color,
  unit,
  height = 60,
}: {
  data: (number | null)[];
  labels: string[];
  color: string;
  unit?: string;
  height?: number;
}) {
  if (data.length === 0) return <div style={{ color: "#444", fontSize: 12, padding: "1rem 0" }}>Sin datos</div>;

  const vals = data.map((v) => v ?? 0);
  let max = Math.max(...vals);
  if (max === 0) max = 1;

  const W = 260,
    H = height,
    BM = 16,
    chartH = H - BM,
    gap = 3;
  const barW = Math.max((W - gap * (vals.length - 1)) / vals.length, 3);

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`}>
      {vals.map((v, i) => {
        const h = Math.max(Math.round((v / max) * (chartH - 4) * 10) / 10, v > 0 ? 2 : 0);
        const x = i * (barW + gap);
        const isZero = v === 0;
        return (
          <g key={i}>
            <rect
              x={x}
              y={chartH - h}
              width={barW}
              height={h}
              rx={1.5}
              fill={isZero ? "#1a1a1a" : color}
            />
            {i % Math.ceil(vals.length / 7) === 0 && (
              <text x={x + barW / 2} y={H - 2} textAnchor="middle" fill="#333" fontSize="7">
                {labels[i]}
              </text>
            )}
          </g>
        );
      })}
      {unit && (
        <text x={W - 2} y={8} textAnchor="end" fill="#333" fontSize="7">
          {unit}
        </text>
      )}
    </svg>
  );
});

function StatCard({
  label,
  value,
  unit,
  color,
  max,
  trend,
  trendLabels,
}: {
  label: string;
  value: number | null;
  unit: string;
  color: string;
  max: number;
  trend: (number | null)[];
  trendLabels: string[];
}) {
  return (
    <div style={CARD}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 11, color: "#555", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: value != null ? color : "#444", marginTop: 4 }}>
            {value != null ? `${Math.round(value * 10) / 10}` : "—"}
            <span style={{ fontSize: 13, fontWeight: 500, color: "#555", marginLeft: 4 }}>{unit}</span>
          </div>
        </div>
        <Ring value={value} max={max} color={color} size={56} />
      </div>
      <Bars data={trend} labels={trendLabels} color={color} unit={unit} height={48} />
    </div>
  );
}

export function RecoveryView() {
  const { data: logs } = useDailyLogs();

  const recent = useMemo(() => {
    if (!logs) return [];
    return [...logs].sort((a, b) => b.day.localeCompare(a.day)).slice(0, 30).reverse();
  }, [logs]);

  const today = useMemo((): DailyLog | null => {
    if (!logs || logs.length === 0) return null;
    return [...logs].sort((a, b) => b.day.localeCompare(a.day))[0];
  }, [logs]);

  const labels = recent.map((d) => {
    const parts = d.day.split("-");
    return `${parts[1]}/${parts[2]}`;
  });

  const recoveryScore = today?.recovery_score ?? null;
  const hrv = today?.hrv_ms ?? null;
  const rhr = today?.resting_hr ?? null;
  const spo2 = today?.spo2_pct ?? null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Hero Recovery Score */}
      <div style={{ ...CARD, flexDirection: "row", alignItems: "center", gap: 32 }}>
        <Ring value={recoveryScore} max={100} color={scoreColor(recoveryScore)} size={140} label="Recovery Score" />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, color: "#555", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Hoy · {today?.day ?? "—"}
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "#fff", marginTop: 8, marginBottom: 16 }}>
            {scoreLabel(recoveryScore)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
            {[
              { label: "HRV", value: hrv, unit: "ms" },
              { label: "FCR", value: rhr, unit: "bpm" },
              { label: "SpO₂", value: spo2, unit: "%" },
            ].map(({ label, value, unit }) => (
              <div key={label} style={{ background: "#0a0a0a", borderRadius: 10, padding: "10px 12px" }}>
                <div style={{ fontSize: 10, color: "#444", fontWeight: 600, textTransform: "uppercase" }}>{label}</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: value != null ? "#fff" : "#333", marginTop: 2 }}>
                  {value != null ? `${Math.round(value * 10) / 10}` : "—"}
                  <span style={{ fontSize: 11, fontWeight: 500, color: "#555", marginLeft: 3 }}>{unit}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 30-day Trend */}
      <div style={CARD}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#888", marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.05em" }}>
          Recovery Score — 30 días
        </div>
        <Bars
          data={recent.map((d) => d.recovery_score)}
          labels={labels}
          color="var(--accent)"
          unit="pts"
          height={80}
        />
      </div>

      {/* Stats grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
        <StatCard
          label="HRV Variabilidad"
          value={hrv}
          unit="ms"
          color="#7ecfff"
          max={120}
          trend={recent.map((d) => d.hrv_ms)}
          trendLabels={labels}
        />
        <StatCard
          label="Frecuencia Cardíaca en Reposo"
          value={rhr}
          unit="bpm"
          color="#ff7eb6"
          max={100}
          trend={recent.map((d) => d.resting_hr)}
          trendLabels={labels}
        />
        {recent.some((d) => d.spo2_pct != null) && (
          <StatCard
            label="Saturación de Oxígeno"
            value={spo2}
            unit="%"
            color="#a8f0c6"
            max={100}
            trend={recent.map((d) => d.spo2_pct)}
            trendLabels={labels}
          />
        )}
        <StatCard
          label="Sueño"
          value={today?.sleep_hours ?? null}
          unit="h"
          color="#c4a8ff"
          max={10}
          trend={recent.map((d) => d.sleep_hours)}
          trendLabels={labels}
        />
      </div>
    </div>
  );
}
