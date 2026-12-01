export type PeriodKey = "full_year" | "h1" | "h2" | "q1" | "q2" | "q3" | "q4";

export type KpiTabKey =
  | "overview"
  | "targets"
  | "scorecard"
  | "productivity"
  | "pipeline"
  | "npi"
  | "learning"
  | "general"
  | "quarterly"
  | "director";

export interface GeneralEvalRecord {
  behavior: number;
  appearance: number;
  deadlines: number;
  teamwork: number;
  policy: number;
  responsiveness: number;
  initiative: number;
  notes?: string;
}

export interface DirectorEvalRecord {
  rating: 1 | 2 | 3 | 4 | 5;
  notes: string;
  updatedAt: string;
}

export interface LearningRecord {
  productKnowledge: number; // 0-100
  certificationStatus: "certified" | "in_progress" | "pending";
  certifications: string[];
  developmentAreas: string;
}

export interface KpiEvalStore {
  general: Record<string, GeneralEvalRecord>;
  director: Record<string, DirectorEvalRecord>;
  learning: Record<string, LearningRecord>;
}

export const RATING_META: Record<
  1 | 2 | 3 | 4 | 5,
  {
    titleEn: string;
    titleAr: string;
    range: string;
    descEn: string;
    descAr: string;
    color: string;
    bg: string;
    border: string;
  }
> = {
  1: {
    titleEn: "Unsatisfactory",
    titleAr: "غير مرضٍ",
    range: "< 60%",
    descEn: "Most KPIs missed; performance improvement plan required.",
    descAr: "فشل في معظم المؤشرات؛ يتطلب خطة تحسين أداء.",
    color: "text-rose-600 dark:text-rose-400",
    bg: "bg-rose-500/10",
    border: "border-rose-500/30",
  },
  2: {
    titleEn: "Needs Improvement",
    titleAr: "يحتاج إلى تحسين",
    range: "60–74%",
    descEn: "Several KPIs missed; coaching and close follow-up needed.",
    descAr: "فشل في عدة مؤشرات؛ يحتاج توجيه ومتابعة لصيقة.",
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-500/10",
    border: "border-amber-500/30",
  },
  3: {
    titleEn: "Meets Expectations",
    titleAr: "يلبي التوقعات",
    range: "75–89%",
    descEn: "Core KPIs met; consistent, reliable delivery.",
    descAr: "تحقيق المؤشرات الأساسية؛ أداء ثابت وموثوق.",
    color: "text-sky-600 dark:text-sky-400",
    bg: "bg-sky-500/10",
    border: "border-sky-500/30",
  },
  4: {
    titleEn: "Exceeds Expectations",
    titleAr: "يفوق التوقعات",
    range: "90–99%",
    descEn: "Most KPIs exceeded; strong pipeline and conversion.",
    descAr: "تجاوز معظم المؤشرات؛ خط أنابيب ومعدل تحويل قوي.",
    color: "text-teal-600 dark:text-teal-400",
    bg: "bg-teal-500/10",
    border: "border-teal-500/30",
  },
  5: {
    titleEn: "Outstanding",
    titleAr: "متميز",
    range: "100%+",
    descEn: "All KPIs exceeded; role model for the team.",
    descAr: "تجاوز جميع المؤشرات؛ قدوة للفريق.",
    color: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/30",
  },
};

export function getPeriodBounds(
  period: PeriodKey,
  year: number,
): { start: Date; end: Date; labelEn: string; labelAr: string } {
  switch (period) {
    case "q1":
      return { start: new Date(year, 0, 1), end: new Date(year, 3, 1), labelEn: `Q1 ${year}`, labelAr: `الربع الأول ${year}` };
    case "q2":
      return { start: new Date(year, 3, 1), end: new Date(year, 6, 1), labelEn: `Q2 ${year}`, labelAr: `الربع الثاني ${year}` };
    case "q3":
      return { start: new Date(year, 6, 1), end: new Date(year, 9, 1), labelEn: `Q3 ${year}`, labelAr: `الربع الثالث ${year}` };
    case "q4":
      return { start: new Date(year, 9, 1), end: new Date(year + 1, 0, 1), labelEn: `Q4 ${year}`, labelAr: `الربع الرابع ${year}` };
    case "h1":
      return { start: new Date(year, 0, 1), end: new Date(year, 6, 1), labelEn: `H1 ${year}`, labelAr: `النصف الأول ${year}` };
    case "h2":
      return { start: new Date(year, 6, 1), end: new Date(year + 1, 0, 1), labelEn: `H2 ${year}`, labelAr: `النصف الثاني ${year}` };
    default:
      return { start: new Date(year, 0, 1), end: new Date(year + 1, 0, 1), labelEn: `FY ${year}`, labelAr: `السنة الكاملة ${year}` };
  }
}

export function getTargetForPeriod(profile: any, period: PeriodKey): number {
  const q1 = Number(profile.q1_target || 0);
  const q2 = Number(profile.q2_target || 0);
  const q3 = Number(profile.q3_target || 0);
  const q4 = Number(profile.q4_target || 0);
  const qSum = q1 + q2 + q3 + q4;
  const annual = Number(profile.annual_target || profile.target_value || qSum || 0);

  if (period === "q1") return q1 || annual * 0.25;
  if (period === "q2") return q2 || annual * 0.25;
  if (period === "q3") return q3 || annual * 0.25;
  if (period === "q4") return q4 || annual * 0.25;
  if (period === "h1") return q1 + q2 || annual * 0.5;
  if (period === "h2") return q3 + q4 || annual * 0.5;
  return annual;
}

export function scoreToRating(scorePct: number): 1 | 2 | 3 | 4 | 5 {
  if (scorePct >= 100) return 5;
  if (scorePct >= 90) return 4;
  if (scorePct >= 75) return 3;
  if (scorePct >= 60) return 2;
  return 1;
}
