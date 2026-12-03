import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export type KpiValueType = "count" | "scale" | "percentage";
export type KpiMetricStatus = "active" | "inactive" | "archived";
export type KpiDirection = "higher" | "lower";
export type KpiScoringMethod = "target_ratio" | "scale_norm" | "threshold";
export type KpiPeriodStatus = "upcoming" | "open" | "closed" | "archived";
export type KpiEvalStatus =
  | "not_started"
  | "draft"
  | "submitted"
  | "under_review"
  | "returned"
  | "rejected"
  | "approved"
  | "archived";

export interface KpiMetricDef {
  id: string;
  code: string;
  name: string;
  short_bio: string;
  category: string;
  period_types: string[];
  value_type: KpiValueType;
  min_value: number;
  max_value: number;
  scale_step: number;
  scale_labels: Record<string, string>;
  unit?: string;
  target_value: number;
  default_weight: number;
  direction: KpiDirection;
  scoring_method: KpiScoringMethod;
  achievement_cap: number;
  data_source: "manual" | "crm_derived";
  require_comment: boolean;
  require_evidence: boolean;
  status: KpiMetricStatus;
  version: number;
  updated_at: string;
}

export interface KpiPeriodDef {
  id: string;
  code: string;
  name: string;
  period_type: string;
  start_date: string;
  end_date: string;
  submission_open?: string;
  submission_close?: string;
  review_deadline?: string;
  status: KpiPeriodStatus;
}

export interface KpiAssignmentDef {
  id: string;
  metric_id: string;
  period_id: string;
  employee_id: string;
  manager_id?: string | null;
  target_override?: number | null;
  weight_override?: number | null;
  metric_snapshot: KpiMetricDef;
  created_at: string;
}

export interface KpiEvaluationItemDef {
  id: string;
  evaluation_id: string;
  assignment_id?: string | null;
  metric_id: string;
  metric_snapshot: KpiMetricDef;
  target_snapshot: number;
  weight_snapshot: number;
  actual_value: number | null;
  normalized_score: number | null;
  is_na: boolean;
  na_reason?: string;
  manager_comment?: string;
  evidence_note?: string;
}

export interface KpiEvaluationDef {
  id: string;
  employee_id: string;
  manager_id?: string | null;
  period_id: string;
  revision_number: number;
  status: KpiEvalStatus;
  overall_score: number | null;
  classification: string | null;
  manager_feedback?: string;
  submitted_at?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  published_to_employee: boolean;
  updated_at: string;
  items: KpiEvaluationItemDef[];
}

export interface KpiReviewActionDef {
  id: string;
  evaluation_id: string;
  revision_number: number;
  reviewer_id?: string | null;
  action: "submitted" | "approved" | "returned" | "rejected" | "reopened";
  reason?: string;
  created_at: string;
}

export interface KpiEngineState {
  metrics: KpiMetricDef[];
  periods: KpiPeriodDef[];
  assignments: KpiAssignmentDef[];
  evaluations: KpiEvaluationDef[];
  reviewActions: KpiReviewActionDef[];
}

/* ============================================================================
   DETERMINISTIC SCORING ENGINE (Section 11)
   ============================================================================ */
export function calculateNormalizedScore(
  actual: number | null,
  metric: Pick<
    KpiMetricDef,
    "value_type" | "min_value" | "max_value" | "direction" | "scoring_method" | "achievement_cap"
  >,
  target: number,
): number | null {
  if (actual === null || actual === undefined || Number.isNaN(actual)) return null;

  const cap = Number(metric.achievement_cap || 100);
  let raw = 0;

  if (metric.scoring_method === "scale_norm") {
    const min = Number(metric.min_value ?? 1);
    const max = Number(metric.max_value ?? 5);
    if (max <= min) return 0;
    raw =
      metric.direction === "higher"
        ? ((actual - min) / (max - min)) * 100
        : ((max - actual) / (max - min)) * 100;
  } else {
    // target_ratio (default)
    if (metric.direction === "higher") {
      if (target > 0) {
        raw = (actual / target) * 100;
      } else {
        raw = actual > 0 ? cap : 0;
      }
    } else {
      // lower is better
      if (target > 0 && actual > 0) {
        raw = (target / actual) * 100;
      } else if (actual === 0 && target > 0) {
        raw = cap;
      } else {
        raw = actual === 0 ? cap : 0;
      }
    }
  }

  const bounded = Math.max(0, Math.min(cap, raw));
  return Number(bounded.toFixed(2));
}

export function calculateWeightedEvaluationScore(items: KpiEvaluationItemDef[]): {
  overallScore: number | null;
  classification: string | null;
} {
  const eligible = items.filter((i) => !i.is_na && i.normalized_score !== null);
  if (eligible.length === 0) return { overallScore: null, classification: null };

  const totalWeight = eligible.reduce((s, i) => s + Number(i.weight_snapshot || 0), 0);
  let score = 0;
  if (totalWeight > 0) {
    score =
      eligible.reduce(
        (s, i) => s + Number(i.normalized_score || 0) * Number(i.weight_snapshot || 0),
        0,
      ) / totalWeight;
  } else {
    score =
      eligible.reduce((s, i) => s + Number(i.normalized_score || 0), 0) / eligible.length;
  }

  const rounded = Number(score.toFixed(2));
  return {
    overallScore: rounded,
    classification: classifyScore(rounded),
  };
}

export function classifyScore(score: number): string {
  if (score >= 90) return "Excellent";
  if (score >= 80) return "Very Good";
  if (score >= 70) return "Good";
  if (score >= 60) return "Needs Improvement";
  return "Unsatisfactory";
}

export const EVAL_STATUS_META: Record<
  KpiEvalStatus,
  { en: string; ar: string; badge: string }
> = {
  not_started: {
    en: "Not Started",
    ar: "لم يبدأ",
    badge: "bg-slate-500/15 text-slate-600 border-slate-500/25 dark:text-slate-300",
  },
  draft: {
    en: "Draft",
    ar: "مسودة",
    badge: "bg-slate-500/15 text-slate-600 border-slate-500/25 dark:text-slate-300",
  },
  submitted: {
    en: "Pending Review",
    ar: "بانتظار المراجعة",
    badge: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300",
  },
  under_review: {
    en: "Under Review",
    ar: "قيد المراجعة",
    badge: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300",
  },
  returned: {
    en: "Changes Requested",
    ar: "مطلوب تعديل",
    badge: "bg-rose-500/15 text-rose-600 border-rose-500/30 dark:text-rose-400",
  },
  rejected: {
    en: "Rejected",
    ar: "مرفوض",
    badge: "bg-rose-500/15 text-rose-600 border-rose-500/30 dark:text-rose-400",
  },
  approved: {
    en: "Approved",
    ar: "معتمد",
    badge: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30 dark:text-emerald-400",
  },
  archived: {
    en: "Archived",
    ar: "مؤرشف",
    badge: "bg-slate-500/15 text-slate-500 border-slate-500/20",
  },
};

const STORAGE_KEY = "int_crm_kpi_engine_v1";

export function getStandardCrmMetrics(): KpiMetricDef[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: "seed-m-1",
      code: "KPI-QUAL-LEADS",
      name: "Qualified Leads",
      short_bio: "Leads meeting defined qualification rules during the evaluation period.",
      category: "Sales",
      period_types: ["Monthly", "Q1", "Q2", "Q3", "Q4"],
      value_type: "count",
      min_value: 0,
      max_value: 500,
      scale_step: 1,
      scale_labels: {},
      unit: "leads",
      target_value: 40,
      default_weight: 20,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "crm_derived",
      require_comment: false,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-2",
      code: "KPI-NEW-OPPS",
      name: "New Opportunities",
      short_bio: "Valid new sales opportunities created and qualified in the pipeline.",
      category: "Sales",
      period_types: ["Weekly", "Monthly"],
      value_type: "count",
      min_value: 0,
      max_value: 200,
      scale_step: 1,
      scale_labels: {},
      unit: "opps",
      target_value: 15,
      default_weight: 15,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "crm_derived",
      require_comment: false,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-3",
      code: "KPI-CLOSED-WON",
      name: "Closed-Won Deals",
      short_bio: "Total number of opportunities closed as Won during the period.",
      category: "Sales",
      period_types: ["Monthly", "Q1", "Q2", "Q3", "Q4"],
      value_type: "count",
      min_value: 0,
      max_value: 100,
      scale_step: 1,
      scale_labels: {},
      unit: "deals",
      target_value: 10,
      default_weight: 20,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "crm_derived",
      require_comment: false,
      require_evidence: true,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-4",
      code: "KPI-CONV-RATE",
      name: "Lead Conversion Rate",
      short_bio: "Percentage of eligible qualified leads converted to won sales orders.",
      category: "Sales",
      period_types: ["Monthly", "Q1", "Q2", "Q3", "Q4"],
      value_type: "percentage",
      min_value: 0,
      max_value: 100,
      scale_step: 1,
      scale_labels: {},
      unit: "%",
      target_value: 25,
      default_weight: 15,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "crm_derived",
      require_comment: true,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-5",
      code: "KPI-WIN-RATE",
      name: "Opportunity Win Rate",
      short_bio: "Won opportunities divided by total closed (won + lost) opportunities.",
      category: "Sales",
      period_types: ["Q1", "Q2", "Q3", "Q4"],
      value_type: "percentage",
      min_value: 0,
      max_value: 100,
      scale_step: 1,
      scale_labels: {},
      unit: "%",
      target_value: 60,
      default_weight: 15,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "crm_derived",
      require_comment: true,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-6",
      code: "KPI-TARGET-ACH",
      name: "Sales Target Achievement",
      short_bio: "Eligible closed-won sales value divided by assigned sales target.",
      category: "Sales",
      period_types: ["Monthly", "Q1", "Q2", "Q3", "Q4"],
      value_type: "percentage",
      min_value: 0,
      max_value: 150,
      scale_step: 1,
      scale_labels: {},
      unit: "%",
      target_value: 100,
      default_weight: 25,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "crm_derived",
      require_comment: false,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-7",
      code: "KPI-PIPE-COV",
      name: "Pipeline Coverage Ratio",
      short_bio: "Open pipeline value relative to assigned sales target (minimum 4x).",
      category: "Sales",
      period_types: ["Q1", "Q2", "Q3", "Q4"],
      value_type: "count",
      min_value: 0,
      max_value: 20,
      scale_step: 1,
      scale_labels: {},
      unit: "x",
      target_value: 4,
      default_weight: 20,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "crm_derived",
      require_comment: false,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-8",
      code: "KPI-FOLLOWUP-COMP",
      name: "Follow-up Compliance",
      short_bio: "Follow-ups and CRM activities completed on time vs. due follow-ups.",
      category: "CRM Activity",
      period_types: ["Weekly", "Monthly"],
      value_type: "percentage",
      min_value: 0,
      max_value: 100,
      scale_step: 1,
      scale_labels: {},
      unit: "%",
      target_value: 95,
      default_weight: 15,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "crm_derived",
      require_comment: false,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-9",
      code: "KPI-TASK-COMP",
      name: "Customer-Facing Productivity",
      short_bio: "Completed customer meetings, site visits, and assigned CRM tasks.",
      category: "Productivity",
      period_types: ["Weekly", "Monthly"],
      value_type: "count",
      min_value: 0,
      max_value: 200,
      scale_step: 1,
      scale_labels: {},
      unit: "tasks",
      target_value: 25,
      default_weight: 10,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "crm_derived",
      require_comment: false,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-10",
      code: "KPI-CSAT",
      name: "Customer Satisfaction (CSAT)",
      short_bio: "Manager-reviewed customer feedback & responsiveness score.",
      category: "Customer Service",
      period_types: ["Q1", "Q2", "Q3", "Q4"],
      value_type: "scale",
      min_value: 1,
      max_value: 5,
      scale_step: 1,
      scale_labels: { "1": "Poor", "2": "Fair", "3": "Good", "4": "Very Good", "5": "Excellent" },
      unit: "rating",
      target_value: 4.5,
      default_weight: 15,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "manual",
      require_comment: true,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-11",
      code: "KPI-DATA-QUAL",
      name: "CRM Data Quality",
      short_bio: "Completeness and accuracy of CRM lead, contact, and deal records.",
      category: "Quality",
      period_types: ["Monthly", "Q1", "Q2", "Q3", "Q4"],
      value_type: "scale",
      min_value: 1,
      max_value: 5,
      scale_step: 1,
      scale_labels: { "1": "Poor", "2": "Fair", "3": "Good", "4": "Very Good", "5": "Excellent" },
      unit: "rating",
      target_value: 5,
      default_weight: 10,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "manual",
      require_comment: true,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
    {
      id: "seed-m-12",
      code: "KPI-PIPE-HYGIENE",
      name: "Pipeline Hygiene",
      short_bio: "Eligible open opportunities with up-to-date stages and expected close dates.",
      category: "Quality",
      period_types: ["Monthly", "Q1", "Q2", "Q3", "Q4"],
      value_type: "percentage",
      min_value: 0,
      max_value: 100,
      scale_step: 1,
      scale_labels: {},
      unit: "%",
      target_value: 95,
      default_weight: 10,
      direction: "higher",
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "crm_derived",
      require_comment: false,
      require_evidence: false,
      status: "active",
      version: 1,
      updated_at: nowIso,
    },
  ];
}

function getDefaultSeed(): KpiEngineState {
  const year = new Date().getFullYear();
  return {
    metrics: getStandardCrmMetrics(),
    periods: [
      {
        id: "seed-p-q4",
        code: `Q4-${year}`,
        name: `Q4 ${year} (Oct – Dec)`,
        period_type: "Q4",
        start_date: `${year}-10-01`,
        end_date: `${year}-12-31`,
        status: "open",
      },
      {
        id: "seed-p-dec",
        code: `DEC-${year}`,
        name: `December ${year}`,
        period_type: "Monthly",
        start_date: `${year}-12-01`,
        end_date: `${year}-12-31`,
        status: "open",
      },
    ],
    assignments: [],
    evaluations: [],
    reviewActions: [],
  };
}

function loadLocalState(): KpiEngineState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  const seed = getDefaultSeed();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // ignore
  }
  return seed;
}

function saveLocalState(state: KpiEngineState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function useKpiEngine() {
  const [state, setState] = useState<KpiEngineState>(() => loadLocalState());
  const [loading, setLoading] = useState(true);
  const [usingDb, setUsingDb] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, pRes, aRes, eRes, iRes, rRes] = await Promise.all([
        supabase.from("crm_kpi_metrics" as any).select("*").order("updated_at", { ascending: false }),
        supabase.from("crm_kpi_periods" as any).select("*").order("start_date", { ascending: false }),
        supabase.from("crm_kpi_assignments" as any).select("*").order("created_at", { ascending: false }),
        supabase.from("crm_kpi_evaluations" as any).select("*").order("updated_at", { ascending: false }),
        supabase.from("crm_kpi_evaluation_items" as any).select("*"),
        supabase.from("crm_kpi_review_actions" as any).select("*").order("created_at", { ascending: false }),
      ]);

      if (mRes.error || pRes.error) {
        // Table not migrated yet -> seamless localStorage fallback
        setUsingDb(false);
        setState(loadLocalState());
      } else {
        setUsingDb(true);
        const itemsByEval = new Map<string, KpiEvaluationItemDef[]>();
        for (const it of (iRes.data as any[]) || []) {
          const list = itemsByEval.get(it.evaluation_id) || [];
          list.push(it);
          itemsByEval.set(it.evaluation_id, list);
        }
        const evaluations: KpiEvaluationDef[] = ((eRes.data as any[]) || []).map((ev) => ({
          ...ev,
          items: itemsByEval.get(ev.id) || [],
        }));
        const next: KpiEngineState = {
          metrics: (mRes.data as any[]) || [],
          periods: (pRes.data as any[]) || [],
          assignments: (aRes.data as any[]) || [],
          evaluations,
          reviewActions: (rRes.data as any[]) || [],
        };
        setState(next);
        saveLocalState(next);
      }
    } catch {
      setUsingDb(false);
      setState(loadLocalState());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const updateState = useCallback((updater: (prev: KpiEngineState) => KpiEngineState) => {
    setState((prev) => {
      const next = updater(prev);
      saveLocalState(next);
      return next;
    });
  }, []);

  return { state, loading, usingDb, refresh, updateState };
}
