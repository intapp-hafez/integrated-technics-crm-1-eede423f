import React from "react";
import type { LucideIcon } from "lucide-react";

type Accent = "orange" | "blue" | "green" | "amber" | "purple" | "rose";
type VisualType = "sparkline" | "donut" | "bars" | "progress";

interface Props {
  label: string;
  value: React.ReactNode;
  secondaryValue?: React.ReactNode;
  subText: React.ReactNode;
  icon: LucideIcon;
  subIcon?: LucideIcon;
  accent: Accent;
  visual: VisualType;
  visualPct?: number;
  infoTooltip?: string;
}

const ACCENT_MAP: Record<
  Accent,
  {
    card: string;
    iconCircle: string;
    valueText: string;
    subIcon: string;
    stroke: string;
    fill: string;
    barColor: string;
    ringTrack: string;
  }
> = {
  orange: {
    card: "bg-gradient-to-br from-white via-orange-50/40 to-orange-100/60 dark:from-card dark:to-orange-950/30 border-orange-200/90 dark:border-orange-500/30",
    iconCircle: "bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-sm shadow-orange-500/30",
    valueText: "text-orange-600 dark:text-orange-400",
    subIcon: "text-orange-500",
    stroke: "#f97316",
    fill: "#fdba74",
    barColor: "#fb923c",
    ringTrack: "#fed7aa",
  },
  blue: {
    card: "bg-gradient-to-br from-white via-sky-50/40 to-blue-100/60 dark:from-card dark:to-blue-950/30 border-sky-200/90 dark:border-sky-500/30",
    iconCircle: "bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-sm shadow-blue-500/30",
    valueText: "text-blue-600 dark:text-blue-400",
    subIcon: "text-blue-500",
    stroke: "#2563eb",
    fill: "#93c5fd",
    barColor: "#3b82f6",
    ringTrack: "#dbeafe",
  },
  green: {
    card: "bg-gradient-to-br from-white via-emerald-50/40 to-emerald-100/60 dark:from-card dark:to-emerald-950/30 border-emerald-200/90 dark:border-emerald-500/30",
    iconCircle: "bg-gradient-to-br from-emerald-400 to-green-600 text-white shadow-sm shadow-emerald-500/30",
    valueText: "text-emerald-700 dark:text-emerald-400",
    subIcon: "text-emerald-600",
    stroke: "#10b981",
    fill: "#6ee7b7",
    barColor: "#10b981",
    ringTrack: "#d1fae5",
  },
  amber: {
    card: "bg-gradient-to-br from-white via-amber-50/40 to-amber-100/60 dark:from-card dark:to-amber-950/30 border-amber-200/90 dark:border-amber-500/30",
    iconCircle: "bg-gradient-to-br from-amber-400 to-amber-500 text-white shadow-sm shadow-amber-500/30",
    valueText: "text-amber-600 dark:text-amber-400",
    subIcon: "text-amber-500",
    stroke: "#f59e0b",
    fill: "#fcd34d",
    barColor: "#f59e0b",
    ringTrack: "#fef3c7",
  },
  purple: {
    card: "bg-gradient-to-br from-white via-purple-50/40 to-purple-100/60 dark:from-card dark:to-purple-950/30 border-purple-200/90 dark:border-purple-500/30",
    iconCircle: "bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-sm shadow-purple-500/30",
    valueText: "text-purple-700 dark:text-purple-400",
    subIcon: "text-purple-600",
    stroke: "#9333ea",
    fill: "#d8b4fe",
    barColor: "#a855f7",
    ringTrack: "#ede9fe",
  },
  rose: {
    card: "bg-gradient-to-br from-white via-rose-50/40 to-rose-100/60 dark:from-card dark:to-rose-950/30 border-rose-200/90 dark:border-rose-500/30",
    iconCircle: "bg-gradient-to-br from-rose-400 to-red-500 text-white shadow-sm shadow-rose-500/30",
    valueText: "text-rose-600 dark:text-rose-400",
    subIcon: "text-rose-500",
    stroke: "#ef4444",
    fill: "#fda4af",
    barColor: "#f43f5e",
    ringTrack: "#fecdd3",
  },
};

export function MetricMicroCard({
  label,
  value,
  secondaryValue,
  subText,
  icon: Icon,
  subIcon: SubIcon,
  accent,
  visual,
  visualPct = 0,
  infoTooltip,
}: Props) {
  const theme = ACCENT_MAP[accent];
  const clampedPct = Math.max(0, Math.min(100, visualPct));
  const gradId = `spark-${accent}-${label.replace(/\W+/g, "")}`;

  // Donut geometry
  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clampedPct / 100) * circumference;

  return (
    <div
      className={`group relative flex flex-col justify-between rounded-2xl border p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${theme.card}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${theme.iconCircle}`}>
            <Icon className="h-3.5 w-3.5" />
          </div>
          <span className="truncate text-[11px] font-extrabold uppercase tracking-wide text-slate-800 dark:text-slate-100">
            {label}
          </span>
        </div>
        {infoTooltip && (
          <span
            title={infoTooltip}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200/80 text-[9px] font-bold text-slate-500 dark:bg-slate-700 dark:text-slate-300"
          >
            i
          </span>
        )}
      </div>

      {/* Middle: Value + Micro Visualization */}
      {visual === "progress" ? (
        <div className="my-2.5 space-y-2">
          <div className={`font-display text-2xl sm:text-[26px] font-extrabold tracking-tight leading-none ${theme.valueText}`}>
            {value}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/60">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${clampedPct}%`, backgroundColor: theme.stroke }}
            />
          </div>
        </div>
      ) : (
        <div className="my-2 flex items-end justify-between gap-2 min-h-[54px]">
          <div className="min-w-0">
            <div className={`font-display text-2xl sm:text-[26px] font-extrabold tracking-tight leading-tight ${theme.valueText}`}>
              {value}
            </div>
            {secondaryValue && (
              <div className="mt-0.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                {secondaryValue}
              </div>
            )}
          </div>

          {/* Right Micro-Chart */}
          {visual === "sparkline" && (
            <svg viewBox="0 0 92 42" className="h-10 w-24 shrink-0 overflow-visible">
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={theme.fill} stopOpacity="0.65" />
                  <stop offset="100%" stopColor={theme.fill} stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path
                d="M 2 36 C 18 35, 28 24, 42 25 C 56 26, 68 18, 86 7 L 86 40 L 2 40 Z"
                fill={`url(#${gradId})`}
              />
              <path
                d="M 2 36 C 18 35, 28 24, 42 25 C 56 26, 68 18, 86 7"
                fill="none"
                stroke={theme.stroke}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="86" cy="7" r="3" fill={theme.stroke} />
            </svg>
          )}

          {visual === "bars" && (
            <div className="flex h-10 items-end gap-1 shrink-0 pb-0.5">
              {[28, 42, 58, 76, 100].map((h, i) => (
                <div
                  key={i}
                  className="w-2 rounded-t-xs transition-all duration-300"
                  style={{
                    height: `${h}%`,
                    backgroundColor: theme.barColor,
                    opacity: 0.3 + i * 0.175,
                  }}
                />
              ))}
            </div>
          )}

          {visual === "donut" && (
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
              <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90">
                <circle
                  cx="28"
                  cy="28"
                  r={radius}
                  fill="none"
                  stroke={theme.ringTrack}
                  strokeWidth="6"
                />
                <circle
                  cx="28"
                  cy="28"
                  r={radius}
                  fill="none"
                  stroke={theme.stroke}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="absolute text-[10px] font-extrabold text-slate-700 dark:text-slate-200">
                {Math.round(clampedPct)}%
              </span>
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
        {SubIcon && <SubIcon className={`h-3.5 w-3.5 shrink-0 ${theme.subIcon}`} />}
        <span className="truncate">{subText}</span>
      </div>
    </div>
  );
}
