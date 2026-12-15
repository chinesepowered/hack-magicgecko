"use client";
// 24h price line from CoinGecko market_chart, plus live round points.
import { useMemo } from "react";

export interface Pt {
  t: number; // ms
  p: number;
}

export default function PriceChart({
  history,
  live,
  entry,
  height = 180,
}: {
  history: Pt[];
  live: Pt[];
  entry?: number | null;
  height?: number;
}) {
  const w = 600;
  const h = height;
  const pts = useMemo(() => [...history, ...live].sort((a, b) => a.t - b.t), [history, live]);
  if (pts.length < 2) {
    return (
      <div className="chart-empty" style={{ height }}>
        Loading price history...
      </div>
    );
  }
  const t0 = pts[0].t;
  const t1 = pts[pts.length - 1].t;
  const values = pts.map((p) => p.p).concat(entry ? [entry] : []);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi === lo) {
    hi *= 1.001;
    lo *= 0.999;
  }
  const pad = (hi - lo) * 0.08;
  lo -= pad;
  hi += pad;
  const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * w;
  const y = (p: number) => h - ((p - lo) / (hi - lo)) * h;
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.p).toFixed(1)}`).join(" ");
  const up = pts[pts.length - 1].p >= pts[0].p;
  const last = pts[pts.length - 1];
  return (
    <svg className="chart" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ height }}>
      <defs>
        <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={up ? "#22c55e" : "#ef4444"} stopOpacity="0.25" />
          <stop offset="100%" stopColor={up ? "#22c55e" : "#ef4444"} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill="url(#fill)" />
      <path d={d} fill="none" stroke={up ? "#16a34a" : "#dc2626"} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      {entry ? (
        <g>
          <line x1="0" x2={w} y1={y(entry)} y2={y(entry)} stroke="#f59e0b" strokeDasharray="6 6" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </g>
      ) : null}
      <circle cx={x(last.t)} cy={y(last.p)} r="5" fill={up ? "#16a34a" : "#dc2626"} className="chart-dot" />
    </svg>
  );
}
