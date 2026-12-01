import React from "react";
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";

interface Props {
  label: string;
  value: string;
  delta?: number;
  subText?: React.ReactNode;
  icon: LucideIcon;
  watermark?: LucideIcon;
  accent?: "primary" | "info" | "success" | "warning" | "danger" | "purple";
  variant?: "dark" | "light" | "gradient";
  comparisonText?: string;
  compact?: boolean;
}

const gradientThemes = {
  primary: {
    card: "bg-gradient-to-br from-[#ff6b2b] via-[#ff5722] to-[#e64a19] text-white shadow-[0_10px_25px_-5px_rgba(255,87,34,0.4)] border-orange-400/30",
    topBar: "bg-white/30",
    iconBg: "bg-white/20 text-white backdrop-blur-xs shadow-inner",
    label: "text-white/90",
    value: "text-white drop-shadow-xs",
    subText: "text-white/80",
    borderDivider: "border-white/15",
    glow: "bg-white/10",
    badgeBg: "bg-white/20 text-white backdrop-blur-xs border-white/25",
    watermarkColor: "text-white/15",
  },
  info: {
    card: "bg-gradient-to-br from-[#00a8ff] via-[#0084ff] to-[#0057e7] text-white shadow-[0_10px_25px_-5px_rgba(0,132,255,0.4)] border-sky-400/30",
    topBar: "bg-white/30",
    iconBg: "bg-white/20 text-white backdrop-blur-xs shadow-inner",
    label: "text-white/90",
    value: "text-white drop-shadow-xs",
    subText: "text-white/80",
    borderDivider: "border-white/15",
    glow: "bg-white/10",
    badgeBg: "bg-white/20 text-white backdrop-blur-xs border-white/25",
    watermarkColor: "text-white/15",
  },
  success: {
    card: "bg-gradient-to-br from-[#00c853] via-[#00b248] to-[#009624] text-white shadow-[0_10px_25px_-5px_rgba(0,200,83,0.4)] border-emerald-400/30",
    topBar: "bg-white/30",
    iconBg: "bg-white/20 text-white backdrop-blur-xs shadow-inner",
    label: "text-white/90",
    value: "text-white drop-shadow-xs",
    subText: "text-white/80",
    borderDivider: "border-white/15",
    glow: "bg-white/10",
    badgeBg: "bg-white/20 text-white backdrop-blur-xs border-white/25",
    watermarkColor: "text-white/15",
  },
  warning: {
    card: "bg-gradient-to-br from-[#ffb300] via-[#ffa000] to-[#ff8f00] text-white shadow-[0_10px_25px_-5px_rgba(255,160,0,0.4)] border-amber-300/30",
    topBar: "bg-white/30",
    iconBg: "bg-white/20 text-white backdrop-blur-xs shadow-inner",
    label: "text-white/90",
    value: "text-white drop-shadow-xs",
    subText: "text-white/80",
    borderDivider: "border-white/15",
    glow: "bg-white/10",
    badgeBg: "bg-white/20 text-white backdrop-blur-xs border-white/25",
    watermarkColor: "text-white/15",
  },
  purple: {
    card: "bg-gradient-to-br from-[#b324d7] via-[#9c1ab7] to-[#7b1fa2] text-white shadow-[0_10px_25px_-5px_rgba(156,26,183,0.4)] border-purple-400/30",
    topBar: "bg-white/30",
    iconBg: "bg-white/20 text-white backdrop-blur-xs shadow-inner",
    label: "text-white/90",
    value: "text-white drop-shadow-xs",
    subText: "text-white/80",
    borderDivider: "border-white/15",
    glow: "bg-white/10",
    badgeBg: "bg-white/20 text-white backdrop-blur-xs border-white/25",
    watermarkColor: "text-white/15",
  },
  danger: {
    card: "bg-gradient-to-br from-[#ff5252] via-[#f44336] to-[#c62828] text-white shadow-[0_10px_25px_-5px_rgba(244,67,54,0.4)] border-rose-400/30",
    topBar: "bg-white/30",
    iconBg: "bg-white/20 text-white backdrop-blur-xs shadow-inner",
    label: "text-white/90",
    value: "text-white drop-shadow-xs",
    subText: "text-white/80",
    borderDivider: "border-white/15",
    glow: "bg-white/10",
    badgeBg: "bg-white/20 text-white backdrop-blur-xs border-white/25",
    watermarkColor: "text-white/15",
  },
};

const darkThemes = {
  primary: {
    card: "bg-gradient-to-br from-[#14161f] via-[#1c1815] to-[#2c1a0e] border-orange-500/35 hover:border-orange-500/70 shadow-[0_4px_24px_-4px_rgba(249,115,22,0.2)]",
    topBar: "bg-gradient-to-r from-orange-500 via-amber-500 to-orange-400",
    iconBg: "bg-orange-500/20 text-orange-400 border border-orange-500/40 shadow-[0_0_16px_rgba(249,115,22,0.25)]",
    label: "text-orange-200/90",
    value: "text-white",
    subText: "text-orange-200/75",
    borderDivider: "border-orange-500/20",
    glow: "bg-orange-500/15",
    badgeBg: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    watermarkColor: "text-orange-500/10",
  },
  info: {
    card: "bg-gradient-to-br from-[#14161f] via-[#141c26] to-[#0c2438] border-sky-500/35 hover:border-sky-500/70 shadow-[0_4px_24px_-4px_rgba(14,165,233,0.2)]",
    topBar: "bg-gradient-to-r from-sky-500 via-blue-500 to-cyan-400",
    iconBg: "bg-sky-500/20 text-sky-400 border border-sky-500/40 shadow-[0_0_16px_rgba(14,165,233,0.25)]",
    label: "text-sky-200/90",
    value: "text-white",
    subText: "text-sky-200/75",
    borderDivider: "border-sky-500/20",
    glow: "bg-sky-500/15",
    badgeBg: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    watermarkColor: "text-sky-500/10",
  },
  success: {
    card: "bg-gradient-to-br from-[#14161f] via-[#12221b] to-[#0c2b1c] border-emerald-500/35 hover:border-emerald-500/70 shadow-[0_4px_24px_-4px_rgba(16,185,129,0.2)]",
    topBar: "bg-gradient-to-r from-emerald-500 via-teal-500 to-green-400",
    iconBg: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-[0_0_16px_rgba(16,185,129,0.25)]",
    label: "text-emerald-200/90",
    value: "text-white",
    subText: "text-emerald-200/75",
    borderDivider: "border-emerald-500/20",
    glow: "bg-emerald-500/15",
    badgeBg: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    watermarkColor: "text-emerald-500/10",
  },
  purple: {
    card: "bg-gradient-to-br from-[#14161f] via-[#1c1428] to-[#28103a] border-purple-500/35 hover:border-purple-500/70 shadow-[0_4px_24px_-4px_rgba(168,85,247,0.2)]",
    topBar: "bg-gradient-to-r from-purple-500 via-fuchsia-500 to-violet-400",
    iconBg: "bg-purple-500/20 text-purple-400 border border-purple-500/40 shadow-[0_0_16px_rgba(168,85,247,0.25)]",
    label: "text-purple-200/90",
    value: "text-white",
    subText: "text-purple-200/75",
    borderDivider: "border-purple-500/20",
    glow: "bg-purple-500/15",
    badgeBg: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    watermarkColor: "text-purple-500/10",
  },
  warning: {
    card: "bg-gradient-to-br from-[#14161f] via-[#201a14] to-[#2d1e0d] border-amber-500/35 hover:border-amber-500/70 shadow-[0_4px_24px_-4px_rgba(245,158,11,0.2)]",
    topBar: "bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-400",
    iconBg: "bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-[0_0_16px_rgba(245,158,11,0.25)]",
    label: "text-amber-200/90",
    value: "text-white",
    subText: "text-amber-200/75",
    borderDivider: "border-amber-500/20",
    glow: "bg-amber-500/15",
    badgeBg: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    watermarkColor: "text-amber-500/10",
  },
  danger: {
    card: "bg-gradient-to-br from-[#14161f] via-[#221316] to-[#300d14] border-rose-500/35 hover:border-rose-500/70 shadow-[0_4px_24px_-4px_rgba(244,63,94,0.2)]",
    topBar: "bg-gradient-to-r from-rose-500 via-pink-500 to-red-400",
    iconBg: "bg-rose-500/20 text-rose-400 border border-rose-500/40 shadow-[0_0_16px_rgba(244,63,94,0.25)]",
    label: "text-rose-200/90",
    value: "text-white",
    subText: "text-rose-200/75",
    borderDivider: "border-rose-500/20",
    glow: "bg-rose-500/15",
    badgeBg: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    watermarkColor: "text-rose-500/10",
  },
};

const lightThemes = {
  primary: {
    card: "bg-card border-border/80 hover:border-primary/40",
    topBar: "bg-primary",
    iconBg: "bg-primary/10 text-primary border border-primary/20",
    label: "text-muted-foreground",
    value: "text-foreground",
    subText: "text-muted-foreground",
    borderDivider: "border-border/40",
    glow: "bg-primary/5",
    badgeBg: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    watermarkColor: "text-primary/10",
  },
  info: {
    card: "bg-card border-border/80 hover:border-sky-500/40",
    topBar: "bg-sky-500",
    iconBg: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20",
    label: "text-muted-foreground",
    value: "text-foreground",
    subText: "text-muted-foreground",
    borderDivider: "border-border/40",
    glow: "bg-sky-500/5",
    badgeBg: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    watermarkColor: "text-sky-500/10",
  },
  success: {
    card: "bg-card border-border/80 hover:border-emerald-500/40",
    topBar: "bg-emerald-500",
    iconBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
    label: "text-muted-foreground",
    value: "text-foreground",
    subText: "text-muted-foreground",
    borderDivider: "border-border/40",
    glow: "bg-emerald-500/5",
    badgeBg: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    watermarkColor: "text-emerald-500/10",
  },
  purple: {
    card: "bg-card border-border/80 hover:border-purple-500/40",
    topBar: "bg-purple-500",
    iconBg: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20",
    label: "text-muted-foreground",
    value: "text-foreground",
    subText: "text-muted-foreground",
    borderDivider: "border-border/40",
    glow: "bg-purple-500/5",
    badgeBg: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    watermarkColor: "text-purple-500/10",
  },
  warning: {
    card: "bg-card border-border/80 hover:border-amber-500/40",
    topBar: "bg-amber-500",
    iconBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20",
    label: "text-muted-foreground",
    value: "text-foreground",
    subText: "text-muted-foreground",
    borderDivider: "border-border/40",
    glow: "bg-amber-500/5",
    badgeBg: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    watermarkColor: "text-amber-500/10",
  },
  danger: {
    card: "bg-card border-border/80 hover:border-rose-500/40",
    topBar: "bg-rose-500",
    iconBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20",
    label: "text-muted-foreground",
    value: "text-foreground",
    subText: "text-muted-foreground",
    borderDivider: "border-border/40",
    glow: "bg-rose-500/5",
    badgeBg: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    watermarkColor: "text-rose-500/10",
  },
};

export function KpiCard({
  label,
  value,
  delta,
  subText,
  icon: Icon,
  watermark: Watermark,
  accent = "primary",
  variant = "gradient",
  comparisonText,
  compact = false,
}: Props) {
  const theme =
    variant === "gradient"
      ? gradientThemes[accent]
      : variant === "dark"
        ? darkThemes[accent]
        : lightThemes[accent];

  const positive = (delta ?? 0) > 0;
  const isNeutral = delta === 0;
  const WatermarkIcon = Watermark || Icon;

  return (
    <div
      className={`group relative flex flex-col justify-between h-full overflow-hidden rounded-2xl border ${compact ? "p-3.5" : "p-5"} transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${theme.card}`}
    >
      {/* Top accent bar (hidden or subtle for gradient mode) */}
      {variant !== "gradient" && (
        <div
          className={`absolute inset-x-0 top-0 h-1 opacity-90 transition-opacity duration-200 group-hover:opacity-100 ${theme.topBar}`}
        />
      )}

      {/* Decorative watermark icon in bottom-right corner */}
      {WatermarkIcon && (
        <div className={`pointer-events-none absolute -bottom-2 -end-2 ${compact ? "h-16 w-16" : "h-24 w-24"} transition-transform duration-300 group-hover:scale-110 ${theme.watermarkColor}`}>
          <WatermarkIcon className="h-full w-full stroke-[1.2]" />
        </div>
      )}

      {/* Ambient background glow */}
      <div
        className={`pointer-events-none absolute -bottom-8 -end-8 h-32 w-32 rounded-full blur-2xl transition-opacity duration-300 group-hover:opacity-100 opacity-60 ${theme.glow}`}
      />

      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`flex ${compact ? "h-7 w-7 rounded-lg" : "h-9 w-9 rounded-xl"} shrink-0 items-center justify-center transition-transform duration-200 group-hover:scale-105 ${theme.iconBg}`}
            >
              <Icon className={compact ? "h-3.5 w-3.5" : "h-4.5 w-4.5"} />
            </div>
            <p className={`${compact ? "text-[10px]" : "text-[11px]"} font-black uppercase tracking-wider truncate ${theme.label}`}>
              {label}
            </p>
          </div>
        </div>

        <p className={`${compact ? "mt-2 text-2xl" : "mt-3 text-3xl sm:text-4xl"} font-display font-extrabold tracking-tight truncate ${theme.value}`}>
          {value}
        </p>
      </div>

      {(typeof delta === "number" || subText) && (
        <div className={`relative z-10 ${compact ? "mt-2.5 pt-2" : "mt-4 pt-3"} border-t ${theme.borderDivider}`}>
          {typeof delta === "number" && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${theme.badgeBg}`}
              >
                {positive ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : isNeutral ? (
                  <Minus className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                {delta > 0 ? `+${delta}%` : `${delta}%`}
              </span>
              <span className={`text-[11px] font-normal ${theme.subText}`}>
                {comparisonText || "vs. previous 30 days"}
              </span>
            </div>
          )}
          {subText && (
            <div className={`${compact ? "text-[11px]" : "text-xs"} font-medium leading-snug ${theme.subText}`}>
              {subText}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
