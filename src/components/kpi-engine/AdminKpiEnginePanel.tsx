import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  useKpiEngine,
  EVAL_STATUS_META,
  calculateWeightedEvaluationScore,
  getStandardCrmMetrics,
  type KpiMetricDef,
  type KpiPeriodDef,
  type KpiValueType,
  type KpiDirection,
} from "@/lib/kpi-engine";
import { KpisWeightsSetupPanel } from "./KpisWeightsSetupPanel";
import {
  Plus,
  Layers,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Search,
  Copy,
  Archive,
  Calendar,
  Users,
  ShieldCheck,
  UserCheck,
  History,
  Send,
  RotateCcw,
  Percent,
  Hash,
  Star,
  ChevronDown,
  Pencil,
  Settings,
} from "lucide-react";

const DEFAULT_KPI_CATEGORIES = [
  "Sales",
  "CRM Activity",
  "Customer Service",
  "Quality",
  "Productivity",
];
const CUSTOM_CATEGORIES_KEY = "int-crm:kpi_categories";

type EngineSubTab = "metrics" | "periods" | "approvals" | "setup";

export function AdminKpiEnginePanel({
  isAr,
  salesStaff,
  currentProfileId,
}: {
  isAr: boolean;
  salesStaff: any[];
  currentProfileId?: string;
}) {
  const { state, usingDb, updateState } = useKpiEngine();
  const [subTab, setSubTab] = useState<EngineSubTab>("metrics");

  // Metric creation / editing form
  const [showCreateMetric, setShowCreateMetric] = useState(false);
  const [editingMetricId, setEditingMetricId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [shortBio, setShortBio] = useState("");
  const [category, setCategory] = useState("Sales");
  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_CATEGORIES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  });
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  useEffect(() => {
    let active = true;
    (supabase as any)
      .from("system_settings")
      .select("value")
      .eq("key", "crm_kpi_categories")
      .maybeSingle()
      .then(({ data }: any) => {
        if (!active) return;
        const list = Array.isArray(data?.value)
          ? data.value.filter((x: any) => typeof x === "string")
          : [];
        if (list.length > 0) {
          setCustomCategories((prev) => {
            const merged = Array.from(new Set([...prev, ...list]));
            try {
              localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const allCategories = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const c of [
      ...DEFAULT_KPI_CATEGORIES,
      ...customCategories,
      ...state.metrics.map((m) => m.category),
    ]) {
      const trimmed = (c || "").trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(trimmed);
    }
    return result;
  }, [customCategories, state.metrics]);

  const handleAddCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    const existing = allCategories.find((c) => c.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      setCategory(existing);
      setNewCategoryName("");
      setAddingCategory(false);
      return;
    }
    const next = Array.from(new Set([...customCategories, trimmed]));
    setCustomCategories(next);
    setCategory(trimmed);
    setNewCategoryName("");
    setAddingCategory(false);
    try {
      localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(next));
    } catch {}
    if (usingDb) {
      const { error } = await (supabase as any).from("system_settings").upsert(
        {
          key: "crm_kpi_categories",
          value: next,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" },
      );
      if (error) {
        console.error("[kpi] save custom category failed:", error);
        toast.error(
          isAr
            ? `تمت الإضافة محلياً لكن فشل الحفظ في قاعدة البيانات: ${error.message}`
            : `Added locally, but failed to save to database: ${error.message}`,
        );
        return;
      }
    }
    toast.success(isAr ? `تمت إضافة الفئة: ${trimmed}` : `Category added: ${trimmed}`);
  };
  const [periodTypes, setPeriodTypes] = useState<string[]>(["Monthly"]);
  const [valueType, setValueType] = useState<KpiValueType>("count");
  const [minVal, setMinVal] = useState("0");
  const [maxVal, setMaxVal] = useState("100");
  const [unit, setUnit] = useState("deals");
  const [targetVal, setTargetVal] = useState("10");
  const [defaultWeight, setDefaultWeight] = useState("25");
  const [direction, setDirection] = useState<KpiDirection>("higher");
  const [requireComment, setRequireComment] = useState(false);
  const [requireEvidence, setRequireEvidence] = useState(false);

  // Metric filters
  const [metricSearch, setMetricSearch] = useState("");
  const [metricPeriodFilter, setMetricPeriodFilter] = useState("all");
  const [metricTypeFilter, setMetricTypeFilter] = useState("all");
  const [metricStatusFilter, setMetricStatusFilter] = useState("all");

  // New Period form
  const [showNewPeriod, setShowNewPeriod] = useState(false);
  const [pCode, setPCode] = useState("");
  const [pName, setPName] = useState("");
  const [pType, setPType] = useState("Monthly");
  const [pStart, setPStart] = useState(new Date().toISOString().slice(0, 10));
  const [pEnd, setPEnd] = useState(new Date().toISOString().slice(0, 10));
  const [savingPeriod, setSavingPeriod] = useState(false);

  // Assignment form
  const [assignPeriodId, setAssignPeriodId] = useState("");
  const [assignEmpId, setAssignEmpId] = useState("");
  const [selectedMetricIds, setSelectedMetricIds] = useState<string[]>([]);

  // Approvals state
  const [approvalSearch, setApprovalSearch] = useState("");
  const [approvalStatusFilter, setApprovalStatusFilter] = useState("all");
  const [reviewModal, setReviewModal] = useState<{
    evalId: string;
    action: "returned" | "rejected";
  } | null>(null);
  const [reviewReason, setReviewReason] = useState("");
  const [expandedEvalId, setExpandedEvalId] = useState<string | null>(null);

  const activePeriodId = assignPeriodId || state.periods.find((p) => p.status === "open")?.id || state.periods[0]?.id || "";
  const activeEmpId = assignEmpId || salesStaff[0]?.id || "";

  const togglePeriodType = (pt: string) => {
    setPeriodTypes((prev) =>
      prev.includes(pt) ? (prev.length > 1 ? prev.filter((x) => x !== pt) : prev) : [...prev, pt],
    );
  };

  const resetMetricForm = () => {
    setEditingMetricId(null);
    setName("");
    setShortBio("");
    setCategory("Sales");
    setPeriodTypes(["Monthly"]);
    setValueType("count");
    setMinVal("0");
    setMaxVal("100");
    setUnit("deals");
    setTargetVal("10");
    setDefaultWeight("25");
    setDirection("higher");
    setRequireComment(false);
    setRequireEvidence(false);
  };

  const startEditMetric = (m: KpiMetricDef) => {
    setEditingMetricId(m.id);
    setName(m.name);
    setShortBio(m.short_bio);
    setCategory(m.category);
    setPeriodTypes(m.period_types.length > 0 ? m.period_types : ["Monthly"]);
    setValueType(m.value_type);
    setMinVal(String(m.min_value ?? 0));
    setMaxVal(String(m.max_value ?? 100));
    setUnit(m.unit || "");
    setTargetVal(String(m.target_value));
    setDefaultWeight(String(m.default_weight));
    setDirection(m.direction);
    setRequireComment(Boolean(m.require_comment));
    setRequireEvidence(Boolean(m.require_evidence));
    setShowCreateMetric(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCreateMetric = async () => {
    if (!name.trim() || !shortBio.trim()) {
      toast.error(isAr ? "يرجى إدخال اسم المؤشر والوصف" : "Metric name and short bio are required");
      return;
    }

    const nowIso = new Date().toISOString();

    if (editingMetricId) {
      const existing = state.metrics.find((m) => m.id === editingMetricId);
      if (!existing) return;
      const updatedMetric: KpiMetricDef = {
        ...existing,
        name: name.trim(),
        short_bio: shortBio.trim(),
        category,
        period_types: periodTypes,
        value_type: valueType,
        min_value: valueType === "scale" ? 1 : Number(minVal) || 0,
        max_value: valueType === "scale" ? 5 : Number(maxVal) || 100,
        scale_labels:
          valueType === "scale"
            ? { "1": "Poor", "2": "Fair", "3": "Good", "4": "Very Good", "5": "Excellent" }
            : {},
        unit: valueType === "percentage" ? "%" : unit.trim() || undefined,
        target_value: Number(targetVal) || 0,
        default_weight: Number(defaultWeight) || 20,
        direction,
        require_comment: requireComment,
        require_evidence: requireEvidence,
        version: (existing.version || 1) + 1,
        updated_at: nowIso,
      };

      if (usingDb) {
        await supabase
          .from("crm_kpi_metrics" as any)
          .update({
            name: updatedMetric.name,
            short_bio: updatedMetric.short_bio,
            category: updatedMetric.category,
            period_types: updatedMetric.period_types,
            value_type: updatedMetric.value_type,
            min_value: updatedMetric.min_value,
            max_value: updatedMetric.max_value,
            scale_labels: updatedMetric.scale_labels,
            unit: updatedMetric.unit || null,
            target_value: updatedMetric.target_value,
            default_weight: updatedMetric.default_weight,
            direction: updatedMetric.direction,
            require_comment: updatedMetric.require_comment,
            require_evidence: updatedMetric.require_evidence,
            version: updatedMetric.version,
            updated_at: nowIso,
          })
          .eq("id", editingMetricId);
      }

      updateState((prev) => ({
        ...prev,
        metrics: prev.metrics.map((x) => (x.id === editingMetricId ? updatedMetric : x)),
      }));
      resetMetricForm();
      setShowCreateMetric(false);
      toast.success(isAr ? "تم تحديث مؤشر الأداء بنجاح" : "KPI metric updated");
      return;
    }

    const id = crypto.randomUUID();
    const code = `KPI-${name
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .slice(0, 18)}-${Math.floor(100 + Math.random() * 900)}`;

    const newMetric: KpiMetricDef = {
      id,
      code,
      name: name.trim(),
      short_bio: shortBio.trim(),
      category,
      period_types: periodTypes,
      value_type: valueType,
      min_value: valueType === "scale" ? 1 : Number(minVal) || 0,
      max_value: valueType === "scale" ? 5 : Number(maxVal) || 100,
      scale_step: 1,
      scale_labels:
        valueType === "scale"
          ? { "1": "Poor", "2": "Fair", "3": "Good", "4": "Very Good", "5": "Excellent" }
          : {},
      unit: valueType === "percentage" ? "%" : unit.trim() || undefined,
      target_value: Number(targetVal) || 0,
      default_weight: Number(defaultWeight) || 20,
      direction,
      scoring_method: "target_ratio",
      achievement_cap: 100,
      data_source: "manual",
      require_comment: requireComment,
      require_evidence: requireEvidence,
      status: "active",
      version: 1,
      updated_at: nowIso,
    };

    if (usingDb) {
      await supabase.from("crm_kpi_metrics" as any).insert({
        ...newMetric,
        created_by: currentProfileId || null,
      });
    }
    updateState((prev) => ({ ...prev, metrics: [newMetric, ...prev.metrics] }));
    resetMetricForm();
    setShowCreateMetric(false);
    toast.success(isAr ? "تم إنشاء مؤشر الأداء بنجاح" : "KPI metric created");
  };

  const handleDuplicateMetric = async (m: KpiMetricDef) => {
    const copy: KpiMetricDef = {
      ...m,
      id: crypto.randomUUID(),
      code: `${m.code}-COPY`,
      name: `${m.name} (Copy)`,
      updated_at: new Date().toISOString(),
    };
    if (usingDb) {
      await supabase.from("crm_kpi_metrics" as any).insert({ ...copy, created_by: currentProfileId || null });
    }
    updateState((prev) => ({ ...prev, metrics: [copy, ...prev.metrics] }));
    toast.success(isAr ? "تم نسخ المؤشر" : "Metric duplicated");
  };

  const handleToggleMetricStatus = async (m: KpiMetricDef) => {
    const nextStatus = m.status === "archived" ? "active" : "archived";
    if (usingDb) {
      await supabase.from("crm_kpi_metrics" as any).update({ status: nextStatus }).eq("id", m.id);
    }
    updateState((prev) => ({
      ...prev,
      metrics: prev.metrics.map((x) => (x.id === m.id ? { ...x, status: nextStatus } : x)),
    }));
  };

  const handleLoadStandardMetrics = async () => {
    const presets = getStandardCrmMetrics();
    const existingCodes = new Set(state.metrics.map((m) => m.code));
    const missing = presets
      .filter((p) => !existingCodes.has(p.code))
      .map((p) => ({ ...p, id: crypto.randomUUID() }));

    if (missing.length === 0) {
      toast.info(isAr ? "جميع المؤشرات القياسية مضافة بالفعل" : "All 12 standard CRM metrics are already loaded");
      return;
    }

    if (usingDb) {
      await supabase.from("crm_kpi_metrics" as any).insert(
        missing.map((m) => ({ ...m, created_by: currentProfileId || null })),
      );
    }
    updateState((prev) => ({ ...prev, metrics: [...missing, ...prev.metrics] }));
    toast.success(
      isAr
        ? `تمت إضافة ${missing.length} مؤشرات CRM قياسية`
        : `Added ${missing.length} standard CRM KPI metrics`,
    );
  };

  const handleCreatePeriod = async () => {
    if (!pName.trim() || !pStart || !pEnd || pEnd < pStart) {
      toast.error(isAr ? "تحقق من اسم الفترة والتواريخ" : "Provide valid period name and chronological dates");
      return;
    }
    const baseSlug = (pCode.trim() || pName.trim())
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 18);
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const candidate = baseSlug || `PER-${pStart.replace(/-/g, "")}`;
    const codeExists = state.periods.some((x) => x.code.toUpperCase() === candidate);
    const finalCode = codeExists ? `${candidate.slice(0, 19)}-${suffix}` : candidate.slice(0, 24);

    const newPeriod: KpiPeriodDef = {
      id: crypto.randomUUID(),
      code: finalCode,
      name: pName.trim(),
      period_type: pType,
      start_date: pStart,
      end_date: pEnd,
      status: "open",
    };

    setSavingPeriod(true);
    try {
      if (usingDb) {
        const { error } = await supabase
          .from("crm_kpi_periods" as any)
          .insert({ ...newPeriod, created_by: currentProfileId || null });
        if (error) {
          console.error("[kpi] create period failed:", error);
          toast.error(
            isAr
              ? `فشل حفظ الفترة: ${error.message}`
              : `Failed to save period: ${error.message}`,
          );
          return;
        }
      }
      updateState((prev) => ({ ...prev, periods: [newPeriod, ...prev.periods] }));
      setShowNewPeriod(false);
      setPCode("");
      setPName("");
      toast.success(isAr ? "تمت إضافة فترة التقييم" : "Evaluation period created");
    } finally {
      setSavingPeriod(false);
    }
  };

  const handleAssignMetrics = async () => {
    if (!activePeriodId || !activeEmpId || selectedMetricIds.length === 0) {
      toast.error(isAr ? "اختر الفترة والموظف ومؤشر واحد على الأقل" : "Select period, employee, and at least one metric");
      return;
    }
    const emp = salesStaff.find((s) => s.id === activeEmpId);
    const chosenMetrics = state.metrics.filter((m) => selectedMetricIds.includes(m.id));
    const existingForEmpPeriod = state.assignments.filter(
      (a) => a.employee_id === activeEmpId && a.period_id === activePeriodId,
    );

    const toCreate = chosenMetrics.filter(
      (m) => !existingForEmpPeriod.some((a) => a.metric_id === m.id),
    );
    if (toCreate.length === 0) {
      toast.info(isAr ? "المؤشرات المختارة معينة بالفعل لهذا الموظف" : "Selected metrics are already assigned for this cycle");
      return;
    }

    const newAssignments = toCreate.map((m) => ({
      id: crypto.randomUUID(),
      metric_id: m.id,
      period_id: activePeriodId,
      employee_id: activeEmpId,
      manager_id: emp?.manager_id || null,
      target_override: null,
      weight_override: null,
      metric_snapshot: m,
      created_at: new Date().toISOString(),
    }));

    if (usingDb) {
      await supabase.from("crm_kpi_assignments" as any).insert(
        newAssignments.map((a) => ({ ...a, created_by: currentProfileId || null })),
      );
    }

    updateState((prev) => ({
      ...prev,
      assignments: [...newAssignments, ...prev.assignments],
    }));
    setSelectedMetricIds([]);
    toast.success(
      isAr
        ? `تم تعيين ${newAssignments.length} مؤشرات للموظف`
        : `Assigned ${newAssignments.length} KPI metric(s) to ${emp?.full_name_en || "employee"}`,
    );
  };

  const handleApproveEvaluation = async (evId: string) => {
    const ev = state.evaluations.find((e) => e.id === evId);
    if (!ev) return;
    const { overallScore, classification } = calculateWeightedEvaluationScore(ev.items);
    const nowIso = new Date().toISOString();

    if (usingDb) {
      await supabase
        .from("crm_kpi_evaluations" as any)
        .update({
          status: "approved",
          overall_score: overallScore,
          classification,
          approved_at: nowIso,
          approved_by: currentProfileId || null,
          published_to_employee: true,
          updated_at: nowIso,
        })
        .eq("id", evId);
      await supabase.from("crm_kpi_review_actions" as any).insert({
        evaluation_id: evId,
        revision_number: ev.revision_number,
        reviewer_id: currentProfileId || null,
        action: "approved",
        reason: "Approved and published to employee",
      });
    }

    updateState((prev) => ({
      ...prev,
      evaluations: prev.evaluations.map((x) =>
        x.id === evId
          ? {
              ...x,
              status: "approved",
              overall_score: overallScore,
              classification,
              approved_at: nowIso,
              approved_by: currentProfileId || null,
              published_to_employee: true,
              updated_at: nowIso,
            }
          : x,
      ),
      reviewActions: [
        {
          id: crypto.randomUUID(),
          evaluation_id: evId,
          revision_number: ev.revision_number,
          reviewer_id: currentProfileId,
          action: "approved",
          reason: "Approved and published to employee",
          created_at: nowIso,
        },
        ...prev.reviewActions,
      ],
    }));
    toast.success(isAr ? "تم اعتماد التقييم ونشره للموظف" : "Evaluation approved and published to employee");
  };

  const handleConfirmReturnOrReject = async () => {
    if (!reviewModal || !reviewReason.trim()) {
      toast.error(isAr ? "يرجى كتابة سبب الإجراء" : "A reason is required");
      return;
    }
    const { evalId, action } = reviewModal;
    const ev = state.evaluations.find((e) => e.id === evalId);
    if (!ev) return;
    const nowIso = new Date().toISOString();

    if (usingDb) {
      await supabase
        .from("crm_kpi_evaluations" as any)
        .update({
          status: action,
          published_to_employee: false,
          updated_at: nowIso,
        })
        .eq("id", evalId);
      await supabase.from("crm_kpi_review_actions" as any).insert({
        evaluation_id: evalId,
        revision_number: ev.revision_number,
        reviewer_id: currentProfileId || null,
        action,
        reason: reviewReason.trim(),
      });
    }

    updateState((prev) => ({
      ...prev,
      evaluations: prev.evaluations.map((x) =>
        x.id === evalId
          ? { ...x, status: action, published_to_employee: false, updated_at: nowIso }
          : x,
      ),
      reviewActions: [
        {
          id: crypto.randomUUID(),
          evaluation_id: evalId,
          revision_number: ev.revision_number,
          reviewer_id: currentProfileId,
          action,
          reason: reviewReason.trim(),
          created_at: nowIso,
        },
        ...prev.reviewActions,
      ],
    }));
    setReviewModal(null);
    setReviewReason("");
    toast.success(
      action === "returned"
        ? isAr
          ? "تم إرجاع التقييم للمدير للتعديل"
          : "Returned to manager for correction"
        : isAr
          ? "تم رفض التقييم"
          : "Evaluation rejected",
    );
  };

  const filteredMetrics = useMemo(() => {
    return state.metrics.filter((m) => {
      if (metricPeriodFilter !== "all" && !m.period_types.includes(metricPeriodFilter)) return false;
      if (metricTypeFilter !== "all" && m.value_type !== metricTypeFilter) return false;
      if (metricStatusFilter !== "all" && m.status !== metricStatusFilter) return false;
      if (metricSearch.trim()) {
        const q = metricSearch.toLowerCase();
        if (!m.name.toLowerCase().includes(q) && !m.short_bio.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [state.metrics, metricPeriodFilter, metricTypeFilter, metricStatusFilter, metricSearch]);

  const pendingApprovalsCount = state.evaluations.filter((e) =>
    ["submitted", "under_review"].includes(e.status),
  ).length;
  const approvedCount = state.evaluations.filter((e) => e.status === "approved").length;
  const returnedCount = state.evaluations.filter((e) => e.status === "returned" || e.status === "rejected").length;
  const totalEvalsCount = state.evaluations.length;
  const approvalProgressPct = totalEvalsCount > 0 ? Math.round((approvedCount / totalEvalsCount) * 100) : 0;

  const filteredEvaluations = useMemo(() => {
    return state.evaluations.filter((ev) => {
      if (approvalStatusFilter !== "all" && ev.status !== approvalStatusFilter) return false;
      if (approvalSearch.trim()) {
        const q = approvalSearch.toLowerCase();
        const emp = salesStaff.find((s) => s.id === ev.employee_id);
        const empName = (emp?.full_name_en || "").toLowerCase();
        if (!empName.includes(q)) return false;
      }
      return true;
    });
  }, [state.evaluations, approvalStatusFilter, approvalSearch, salesStaff]);

  const empMap = useMemo(() => new Map(salesStaff.map((s) => [s.id, s])), [salesStaff]);
  const periodMap = useMemo(() => new Map(state.periods.map((p) => [p.id, p])), [state.periods]);

  return (
    <div className="mt-5 space-y-6 animate-in fade-in duration-300">
      {/* Sub-tabs: Metrics | Periods & Assignments | Approvals */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-secondary/70 p-1">
          {(
            [
              { key: "metrics", en: "KPI Metrics", ar: "مؤشرات الأداء", icon: Layers },
              { key: "periods", en: "Periods & Assignments", ar: "الفترات والتعيينات", icon: Calendar },
              {
                key: "approvals",
                en: `Approvals${pendingApprovalsCount > 0 ? ` (${pendingApprovalsCount})` : ""}`,
                ar: `الاعتمادات${pendingApprovalsCount > 0 ? ` (${pendingApprovalsCount})` : ""}`,
                icon: ShieldCheck,
              },
              { key: "setup", en: "KPIs Setup", ar: "إعدادات الأوزان", icon: Settings },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setSubTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                  active
                    ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {isAr ? t.ar : t.en}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] font-medium text-muted-foreground">
          {usingDb
            ? isAr
              ? "متصل بقاعدة البيانات"
              : "Synced with Supabase"
            : isAr
              ? "وضع التخزين المحلي (طبّق ترحيل قاعدة البيانات للمزامنة)"
              : "Local storage mode (apply migration for DB sync)"}
        </span>
      </div>

      {/* =====================================================================
          SUB-TAB 1: METRICS (Mockup 1)
         ===================================================================== */}
      {subTab === "metrics" && (
        <div className="space-y-4">
          {/* Compact Horizontal 4-Step KPI Workflow Banner */}
          <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {isAr ? "دورة عمل المؤشرات (من الإنشاء حتى النشر)" : "KPI Workflow · End-to-End Lifecycle"}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  step: 1,
                  title: isAr ? "1. مدير النظام ينشئ ويعين" : "1. Admin Creates & Assigns",
                  desc: isAr ? "تحديد المؤشر والفترة وتعيينه" : "Define KPI, period & assign",
                  icon: Layers,
                  cls: "bg-orange-500/10 text-orange-600",
                },
                {
                  step: 2,
                  title: isAr ? "2. المدير يقيّم الفريق" : "2. Manager Evaluates",
                  desc: isAr ? "إدخال النتائج والتعليقات" : "Score team & submit review",
                  icon: Users,
                  cls: "bg-sky-500/10 text-sky-600",
                },
                {
                  step: 3,
                  title: isAr ? "3. مدير النظام يراجع ويعتمد" : "3. Admin Reviews & Approves",
                  desc: isAr ? "اعتماد أو طلب تعديل" : "Approve or request changes",
                  icon: ShieldCheck,
                  cls: "bg-emerald-500/10 text-emerald-600",
                },
                {
                  step: 4,
                  title: isAr ? "4. النشر للموظف" : "4. Published to Employee",
                  desc: isAr ? "تظهر المعتمدة في My KPIs" : "Visible in employee My KPIs",
                  icon: UserCheck,
                  cls: "bg-amber-500/10 text-amber-600",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="flex items-center gap-3 rounded-xl border border-border/60 bg-secondary/25 px-3 py-2.5"
                  >
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.cls}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-foreground">{item.title}</div>
                      <div className="truncate text-[11px] text-muted-foreground">{item.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collapsible Create New KPI Metric Card (no empty space when collapsed) */}
          <div className="rounded-2xl border border-border/70 bg-card px-5 py-4 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/10 text-orange-600">
                  <Plus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-foreground">
                    {editingMetricId
                      ? isAr
                        ? "تعديل مؤشر الأداء"
                        : "Edit KPI Metric"
                      : isAr
                        ? "إنشاء مؤشر أداء جديد"
                        : "Create New KPI Metric"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr
                      ? "حدد تفاصيل المؤشر وفترة التقييم ونوع القيمة والهدف"
                      : "Define metric details, evaluation period, value type, and target."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleLoadStandardMetrics}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/40 bg-orange-500/10 px-3 py-1.5 text-xs font-bold text-orange-600 hover:bg-orange-500/20"
                >
                  <Layers className="h-3.5 w-3.5" />
                  {isAr ? "تحميل مؤشرات CRM القياسية" : "+ Load Standard CRM Metrics"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateMetric((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-1.5 text-xs font-bold text-white shadow-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {showCreateMetric
                    ? isAr
                      ? "إخفاء النموذج"
                      : "Hide Form"
                    : isAr
                      ? "إنشاء مؤشر"
                      : "Create Metric"}
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showCreateMetric ? "rotate-180" : ""}`}
                  />
                </button>
              </div>
            </div>

              {showCreateMetric && (
                <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-foreground">
                    {isAr ? "اسم المؤشر *" : "Metric Name *"}
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={isAr ? "مثال: سرعة الاستجابة للعملاء" : "e.g., Customer Response Time"}
                    className="mt-1 h-9 w-full rounded-xl border border-border bg-background px-3 text-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-foreground">
                    {isAr ? "الفئة" : "Category"}
                  </label>
                  {addingCategory ? (
                    <div className="mt-1 flex items-center gap-1.5">
                      <input
                        autoFocus
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleAddCategory();
                          } else if (e.key === "Escape") {
                            setAddingCategory(false);
                            setNewCategoryName("");
                          }
                        }}
                        placeholder={isAr ? "اسم الفئة الجديدة..." : "New category name..."}
                        className="h-9 flex-1 rounded-xl border border-orange-500/50 bg-background px-3 text-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddCategory()}
                        disabled={!newCategoryName.trim()}
                        className="h-9 rounded-xl bg-orange-500 px-3 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {isAr ? "إضافة" : "Add"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingCategory(false);
                          setNewCategoryName("");
                        }}
                        className="h-9 rounded-xl border border-border px-2.5 text-xs font-semibold text-muted-foreground hover:bg-secondary"
                      >
                        {isAr ? "إلغاء" : "Cancel"}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-1 flex items-center gap-1.5">
                      <select
                        value={category}
                        onChange={(e) => {
                          if (e.target.value === "__new__") {
                            setAddingCategory(true);
                            return;
                          }
                          setCategory(e.target.value);
                        }}
                        className="h-9 flex-1 rounded-xl border border-border bg-background px-3 text-xs font-medium"
                      >
                        {allCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                        <option value="__new__">
                          {isAr ? "+ إضافة فئة جديدة..." : "+ Add new category..."}
                        </option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setAddingCategory(true)}
                        title={isAr ? "إضافة فئة جديدة" : "Add new category"}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground hover:border-orange-500/50 hover:text-orange-600 transition"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-foreground">
                  {isAr ? "نبذة قصيرة / الوصف *" : "Short Bio / Description *"}
                </label>
                <textarea
                  rows={2}
                  maxLength={250}
                  value={shortBio}
                  onChange={(e) => setShortBio(e.target.value)}
                  placeholder={isAr ? "وصف مختصر لما يقيسه هذا المؤشر ونطاقه..." : "A brief description of what this metric measures, its purpose, and scope."}
                  className="mt-1 w-full rounded-xl border border-border bg-background p-2.5 text-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
                />
                <div className="text-end text-[10px] text-muted-foreground">{shortBio.length} / 250</div>
              </div>

              {/* Evaluation Period Selector */}
              <div>
                <label className="text-xs font-bold text-foreground">
                  {isAr ? "فترة التقييم *" : "Evaluation Period *"}
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9">
                  {[
                    { key: "Q1", sub: "Jan – Mar" },
                    { key: "Q2", sub: "Apr – Jun" },
                    { key: "Q3", sub: "Jul – Sep" },
                    { key: "Q4", sub: "Oct – Dec" },
                    { key: "H1", sub: "Jan – Jun" },
                    { key: "H2", sub: "Jul – Dec" },
                    { key: "Monthly", sub: "Every month" },
                    { key: "Weekly", sub: "Every week" },
                  ].map((p) => {
                    const checked = periodTypes.includes(p.key);
                    return (
                      <button
                        type="button"
                        key={p.key}
                        onClick={() => togglePeriodType(p.key)}
                        className={`rounded-xl border p-2 text-start transition-all ${
                          checked
                            ? "border-orange-500 bg-orange-500/10 text-orange-700 dark:text-orange-300"
                            : "border-border bg-background text-muted-foreground hover:bg-secondary/40"
                        }`}
                      >
                        <div className="text-xs font-bold">{p.key}</div>
                        <div className="text-[10px] opacity-80">{p.sub}</div>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setSubTab("periods");
                      setShowNewPeriod(true);
                    }}
                    className="rounded-xl border border-dashed border-orange-500/50 p-2 text-center text-xs font-bold text-orange-600 hover:bg-orange-500/5"
                  >
                    + Add New Period
                  </button>
                </div>
              </div>

              {/* Value Type Selector */}
              <div>
                <label className="text-xs font-bold text-foreground">
                  {isAr ? "نوع القيمة *" : "Value Type *"}
                </label>
                <div className="mt-1.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      {
                        key: "count",
                        title: isAr ? "عدد (Count)" : "Count",
                        desc: isAr ? "أرقام صحيحة (صفقات، عملاء، مهام)" : "Whole number (tasks, leads, or deals)",
                        icon: Hash,
                      },
                      {
                        key: "scale",
                        title: isAr ? "مقياس (Scale)" : "Scale",
                        desc: isAr ? "تقييم على مقياس محدد (1–5)" : "Rating on a defined scale (e.g., 1–5)",
                        icon: Star,
                      },
                      {
                        key: "percentage",
                        title: isAr ? "نسبة مئوية (%)" : "Percentage (%)",
                        desc: isAr ? "قيمة مئوية من 0% إلى 100%" : "Percentage value (0% – 100%)",
                        icon: Percent,
                      },
                    ] as const
                  ).map((vt) => {
                    const Icon = vt.icon;
                    const active = valueType === vt.key;
                    return (
                      <button
                        type="button"
                        key={vt.key}
                        onClick={() => setValueType(vt.key)}
                        className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-start transition-all ${
                          active
                            ? "border-orange-500 bg-orange-500/10 ring-1 ring-orange-500/40"
                            : "border-border bg-background hover:bg-secondary/40"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-foreground">{vt.title}</div>
                          <div className="mt-0.5 text-[10px] text-muted-foreground">{vt.desc}</div>
                        </div>
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                            active ? "bg-orange-500 text-white" : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Target, Weight, Direction, Unit */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="text-[11px] font-bold text-muted-foreground">
                    {isAr ? "الهدف الافتراضي" : "Target Value"}
                  </label>
                  <input
                    type="number"
                    value={targetVal}
                    onChange={(e) => setTargetVal(e.target.value)}
                    className="mt-1 h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-muted-foreground">
                    {isAr ? "الوزن (%)" : "Weight (%)"}
                  </label>
                  <input
                    type="number"
                    value={defaultWeight}
                    onChange={(e) => setDefaultWeight(e.target.value)}
                    className="mt-1 h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-muted-foreground">
                    {isAr ? "الاتجاه" : "Direction"}
                  </label>
                  <select
                    value={direction}
                    onChange={(e) => setDirection(e.target.value as KpiDirection)}
                    className="mt-1 h-8 w-full rounded-lg border border-border bg-background px-2 text-xs"
                  >
                    <option value="higher">{isAr ? "الأعلى أفضل" : "Higher is better"}</option>
                    <option value="lower">{isAr ? "الأقل أفضل" : "Lower is better"}</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-muted-foreground">
                    {isAr ? "الوحدة" : "Unit"}
                  </label>
                  <input
                    value={valueType === "percentage" ? "%" : unit}
                    disabled={valueType === "percentage"}
                    onChange={(e) => setUnit(e.target.value)}
                    className="mt-1 h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requireComment}
                      onChange={(e) => setRequireComment(e.target.checked)}
                      className="accent-orange-500"
                    />
                    {isAr ? "تعليق المدير إلزامي" : "Require Manager Comment"}
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requireEvidence}
                      onChange={(e) => setRequireEvidence(e.target.checked)}
                      className="accent-orange-500"
                    />
                    {isAr ? "ملاحظة / إثبات إلزامي" : "Require Evidence"}
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  {editingMetricId && (
                    <button
                      type="button"
                      onClick={() => {
                        resetMetricForm();
                        setShowCreateMetric(false);
                      }}
                      className="rounded-xl border border-border px-3.5 py-2 text-xs font-semibold hover:bg-secondary"
                    >
                      {isAr ? "إلغاء" : "Cancel"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCreateMetric}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm"
                  >
                    {editingMetricId ? <Pencil className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {editingMetricId
                      ? isAr
                        ? "حفظ التعديلات"
                        : "Save Changes"
                      : isAr
                        ? "إنشاء المؤشر"
                        : "Create Metric"}
                  </button>
                </div>
              </div>
                </>
              )}
            </div>

          {/* Bottom: KPI Metrics Table */}
          <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-foreground">
                  {isAr ? "مؤشرات الأداء المعرّفة" : "KPI Metrics"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {isAr ? "إدارة المؤشرات الحالية وتصفيتها ونسخها وأرشفتها" : "Manage existing metrics, filter, duplicate, or archive."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={metricPeriodFilter}
                  onChange={(e) => setMetricPeriodFilter(e.target.value)}
                  className="h-8 rounded-xl border border-border bg-background px-2.5 text-xs font-semibold"
                >
                  <option value="all">{isAr ? "كل الفترات" : "All Periods"}</option>
                  {["Q1", "Q2", "Q3", "Q4", "H1", "H2", "Monthly", "Weekly"].map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <select
                  value={metricTypeFilter}
                  onChange={(e) => setMetricTypeFilter(e.target.value)}
                  className="h-8 rounded-xl border border-border bg-background px-2.5 text-xs font-semibold"
                >
                  <option value="all">{isAr ? "كل الأنواع" : "All Value Types"}</option>
                  <option value="count">Count</option>
                  <option value="scale">Scale</option>
                  <option value="percentage">Percentage (%)</option>
                </select>
                <select
                  value={metricStatusFilter}
                  onChange={(e) => setMetricStatusFilter(e.target.value)}
                  className="h-8 rounded-xl border border-border bg-background px-2.5 text-xs font-semibold"
                >
                  <option value="all">{isAr ? "كل الحالات" : "All Statuses"}</option>
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
                <div className="relative">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={metricSearch}
                    onChange={(e) => setMetricSearch(e.target.value)}
                    placeholder={isAr ? "بحث..." : "Search metrics..."}
                    className="h-8 rounded-xl border border-border bg-background ps-8 pe-3 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase text-muted-foreground">
                    <th className="py-2.5 ps-3 text-start">{isAr ? "المؤشر" : "Metric Name"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "الوصف" : "Short Bio"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "الفترة" : "Period"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "النوع" : "Value Type"}</th>
                    <th className="py-2.5 px-3 text-end">{isAr ? "الهدف / الوزن" : "Target / Weight"}</th>
                    <th className="py-2.5 px-3 text-center">{isAr ? "الحالة" : "Status"}</th>
                    <th className="py-2.5 pe-3 text-end">{isAr ? "إجراءات" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filteredMetrics.map((m) => (
                    <tr key={m.id} className="hover:bg-secondary/30">
                      <td className="py-3 ps-3 font-bold text-orange-600 dark:text-orange-400">
                        <div>{m.name}</div>
                        <div className="text-[10px] font-mono text-muted-foreground">{m.code} · {m.category}</div>
                      </td>
                      <td className="py-3 px-3 max-w-xs text-muted-foreground">{m.short_bio}</td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {m.period_types.map((pt) => (
                            <span key={pt} className="rounded-md bg-secondary px-2 py-0.5 text-[10px] font-semibold">
                              {pt}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 capitalize font-medium">{m.value_type}</td>
                      <td className="py-3 px-3 text-end font-mono">
                        {m.target_value}{m.value_type === "percentage" ? "%" : ""} · {m.default_weight}%
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            m.status === "active"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-slate-500/15 text-slate-500"
                          }`}
                        >
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3 pe-3 text-end">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => startEditMetric(m)}
                            title={isAr ? "تعديل" : "Edit"}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-orange-500/10 hover:text-orange-600"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDuplicateMetric(m)}
                            title="Duplicate"
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleToggleMetricStatus(m)}
                            title={m.status === "archived" ? "Restore" : "Archive"}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 2: PERIODS & ASSIGNMENTS
         ===================================================================== */}
      {subTab === "periods" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Evaluation Periods */}
          <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-foreground">
                  {isAr ? "فترات التقييم" : "Evaluation Periods"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {isAr ? "دورات التقييم الشهرية والربع سنوية والمخصصة" : "Configure weekly, monthly, quarterly, and custom cycles."}
                </p>
              </div>
              <button
                onClick={() => setShowNewPeriod((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                {isAr ? "إضافة فترة جديدة" : "Add New Period"}
              </button>
            </div>

            {showNewPeriod && (
              <div className="rounded-xl border border-orange-500/30 bg-orange-500/5 p-4 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder={isAr ? "اسم الفترة (مثال: Q1 2027)" : "Name (e.g., Q1 2027)"}
                    className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs"
                  />
                  <select
                    value={pType}
                    onChange={(e) => setPType(e.target.value)}
                    className="h-8 rounded-lg border border-border bg-background px-2 text-xs"
                  >
                    {["Q1", "Q2", "Q3", "Q4", "H1", "H2", "Monthly", "Weekly", "Custom"].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={pStart}
                    onChange={(e) => setPStart(e.target.value)}
                    className="h-8 rounded-lg border border-border bg-background px-2 text-xs"
                  />
                  <input
                    type="date"
                    value={pEnd}
                    onChange={(e) => setPEnd(e.target.value)}
                    className="h-8 rounded-lg border border-border bg-background px-2 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setShowNewPeriod(false)}
                    className="rounded-lg border border-border px-3 py-1 text-xs font-semibold"
                  >
                    {isAr ? "إلغاء" : "Cancel"}
                  </button>
                  <button
                    type="button"
                    disabled={savingPeriod}
                    onClick={handleCreatePeriod}
                    className="rounded-lg bg-orange-500 px-3 py-1 text-xs font-bold text-white disabled:opacity-60"
                  >
                    {savingPeriod
                      ? isAr
                        ? "جاري الحفظ..."
                        : "Saving..."
                      : isAr
                        ? "حفظ الفترة"
                        : "Save Period"}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {state.periods.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-border/70 bg-secondary/20 p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-foreground">{p.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {p.code} · {p.period_type} · {p.start_date} → {p.end_date}
                    </div>
                  </div>
                  <select
                    value={p.status}
                    onChange={async (e) => {
                      const st = e.target.value as KpiPeriodDef["status"];
                      if (usingDb) {
                        const { error } = await supabase
                          .from("crm_kpi_periods" as any)
                          .update({ status: st })
                          .eq("id", p.id);
                        if (error) {
                          console.error("[kpi] update period status failed:", error);
                          toast.error(
                            isAr
                              ? `فشل تحديث حالة الفترة: ${error.message}`
                              : `Failed to update period status: ${error.message}`,
                          );
                          return;
                        }
                      }
                      updateState((prev) => ({
                        ...prev,
                        periods: prev.periods.map((x) => (x.id === p.id ? { ...x, status: st } : x)),
                      }));
                    }}
                    className={`h-7 rounded-full border px-2.5 text-[11px] font-bold ${
                      p.status === "open"
                        ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-600"
                        : "border-border bg-background text-muted-foreground"
                    }`}
                  >
                    <option value="upcoming">Upcoming</option>
                    <option value="open">Open</option>
                    <option value="closed">Closed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* KPI Assignments */}
          <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-foreground">
                {isAr ? "تعيين المؤشرات للموظفين" : "Assign KPI Metrics to Employees"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {isAr
                  ? "ربط المؤشرات بدورة التقييم والموظف (يتم حفظ نسخة ثابتة من الهدف والوزن)"
                  : "Assign metrics per cycle & employee; snapshots preserve target and weight."}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <select
                value={activePeriodId}
                onChange={(e) => setAssignPeriodId(e.target.value)}
                className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold"
              >
                {state.periods.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <select
                value={activeEmpId}
                onChange={(e) => setAssignEmpId(e.target.value)}
                className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold"
              >
                {salesStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {isAr && s.full_name_ar ? s.full_name_ar : s.full_name_en}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-border/60 p-3">
              {state.metrics
                .filter((m) => m.status === "active")
                .map((m) => {
                  const checked = selectedMetricIds.includes(m.id);
                  const alreadyAssigned = state.assignments.some(
                    (a) => a.employee_id === activeEmpId && a.period_id === activePeriodId && a.metric_id === m.id,
                  );
                  return (
                    <label
                      key={m.id}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs ${
                        alreadyAssigned ? "opacity-50" : "cursor-pointer hover:bg-secondary/40"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <input
                          type="checkbox"
                          disabled={alreadyAssigned}
                          checked={checked || alreadyAssigned}
                          onChange={() =>
                            setSelectedMetricIds((prev) =>
                              prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id],
                            )
                          }
                          className="accent-orange-500"
                        />
                        {m.name}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {m.target_value}{m.value_type === "percentage" ? "%" : ""} · {m.default_weight}%
                      </span>
                    </label>
                  );
                })}
            </div>

            <div className="flex justify-end">
              <button
                onClick={handleAssignMetrics}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white"
              >
                <Send className="h-3.5 w-3.5" />
                {isAr ? "تعيين المؤشرات المحددة" : "Assign Selected Metrics"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 3: APPROVALS (Mockup 3)
         ===================================================================== */}
      {subTab === "approvals" && (
        <div className="space-y-5">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-muted-foreground">
                {isAr ? "إجمالي التقييمات" : "Total Evaluations"}
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-foreground">{totalEvalsCount}</div>
            </div>
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-amber-600">
                {isAr ? "بانتظار المراجعة" : "Pending Review"}
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-amber-600">{pendingApprovalsCount}</div>
            </div>
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-emerald-600">
                {isAr ? "معتمدة" : "Approved"}
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-emerald-600">{approvedCount}</div>
            </div>
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-rose-600">
                {isAr ? "مرتجع / مرفوض" : "Returned / Rejected"}
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-rose-600">{returnedCount}</div>
            </div>
            <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-muted-foreground">
                <span>{isAr ? "نسبة الاعتماد" : "Approval Progress"}</span>
                <span>{approvalProgressPct}%</span>
              </div>
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-500 transition-all"
                  style={{ width: `${approvalProgressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Review Queue Table */}
          <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={approvalSearch}
                  onChange={(e) => setApprovalSearch(e.target.value)}
                  placeholder={isAr ? "بحث باسم الموظف..." : "Search employee..."}
                  className="h-8 w-full rounded-xl border border-border bg-background ps-8 pe-3 text-xs"
                />
              </div>

              <select
                value={approvalStatusFilter}
                onChange={(e) => setApprovalStatusFilter(e.target.value)}
                className="h-8 rounded-xl border border-border bg-background px-3 text-xs font-semibold"
              >
                <option value="all">{isAr ? "كل الحالات" : "All Statuses"}</option>
                <option value="submitted">Pending Review</option>
                <option value="approved">Approved</option>
                <option value="returned">Changes Requested</option>
                <option value="rejected">Rejected</option>
                <option value="draft">Draft</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase text-muted-foreground">
                    <th className="py-2.5 ps-3 text-start">{isAr ? "الموظف" : "Employee"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "الفترة" : "Period"}</th>
                    <th className="py-2.5 px-3 text-end">{isAr ? "النتيجة" : "Overall Score"}</th>
                    <th className="py-2.5 px-3 text-center">{isAr ? "الحالة" : "Status"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "ملاحظات المدير" : "Manager Feedback"}</th>
                    <th className="py-2.5 pe-3 text-end">{isAr ? "الإجراءات" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filteredEvaluations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-muted-foreground">
                        {isAr ? "لا توجد تقييمات مرسلة للمراجعة حالياً" : "No evaluations in queue yet."}
                      </td>
                    </tr>
                  ) : (
                    filteredEvaluations.map((ev) => {
                      const emp = empMap.get(ev.employee_id);
                      const per = periodMap.get(ev.period_id);
                      const stMeta = EVAL_STATUS_META[ev.status];
                      const canDecide = ev.status === "submitted" || ev.status === "under_review";
                      const isExpanded = expandedEvalId === ev.id;
                      return (
                        <>
                          <tr key={ev.id} className="hover:bg-secondary/30">
                            <td className="py-3 ps-3 font-bold text-foreground">
                              {emp ? (isAr && emp.full_name_ar ? emp.full_name_ar : emp.full_name_en) : ev.employee_id}
                            </td>
                            <td className="py-3 px-3 text-muted-foreground">{per?.name || ev.period_id}</td>
                            <td className="py-3 px-3 text-end font-mono font-extrabold">
                              {ev.overall_score !== null ? `${ev.overall_score}%` : "—"}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${stMeta.badge}`}>
                                {isAr ? stMeta.ar : stMeta.en}
                              </span>
                            </td>
                            <td className="py-3 px-3 max-w-xs truncate text-muted-foreground">
                              {ev.manager_feedback || "—"}
                            </td>
                            <td className="py-3 pe-3 text-end">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => setExpandedEvalId(isExpanded ? null : ev.id)}
                                  className="rounded-lg border border-border px-2 py-1 text-[11px] font-semibold hover:bg-secondary"
                                >
                                  <History className="inline h-3 w-3 me-1" />
                                  {isAr ? "التفاصيل" : "Detail"}
                                </button>
                                {canDecide && (
                                  <>
                                    <button
                                      onClick={() => handleApproveEvaluation(ev.id)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                                    >
                                      <CheckCircle2 className="h-3 w-3" />
                                      {isAr ? "اعتماد" : "Approve"}
                                    </button>
                                    <button
                                      onClick={() => setReviewModal({ evalId: ev.id, action: "returned" })}
                                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-700 hover:bg-amber-500/20"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                      {isAr ? "طلب تعديل" : "Request Changes"}
                                    </button>
                                    <button
                                      onClick={() => setReviewModal({ evalId: ev.id, action: "rejected" })}
                                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-500/20"
                                    >
                                      <XCircle className="h-3 w-3" />
                                      {isAr ? "رفض" : "Reject"}
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr key={`${ev.id}-detail`} className="bg-secondary/20">
                              <td colSpan={6} className="p-4">
                                <div className="space-y-2">
                                  <div className="text-[11px] font-bold uppercase text-muted-foreground">
                                    {isAr ? "تفاصيل المؤشرات" : "Metric Breakdown"} (Rev #{ev.revision_number})
                                  </div>
                                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                    {ev.items.map((it) => (
                                      <div key={it.id} className="rounded-xl border border-border bg-card p-3">
                                        <div className="font-bold text-foreground">{it.metric_snapshot?.name}</div>
                                        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                                          <span>Target: {it.target_snapshot}</span>
                                          <span>Actual: {it.is_na ? "N/A" : it.actual_value ?? "—"}</span>
                                          <span className="font-bold text-orange-600">
                                            {it.normalized_score !== null ? `${it.normalized_score}%` : "—"}
                                          </span>
                                        </div>
                                        {it.manager_comment && (
                                          <p className="mt-1 text-[11px] italic text-muted-foreground">"{it.manager_comment}"</p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 4: KPIs WEIGHTS SETUP (combined from /admin/kpis)
         ===================================================================== */}
      {subTab === "setup" && <KpisWeightsSetupPanel />}

      {/* Mandatory Reason Modal for Return / Reject */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
            <h4 className="font-display text-base font-bold text-foreground">
              {reviewModal.action === "returned"
                ? isAr
                  ? "طلب تعديل من المدير"
                  : "Return Evaluation for Correction"
                : isAr
                  ? "رفض التقييم"
                  : "Reject Evaluation"}
            </h4>
            <textarea
              rows={3}
              value={reviewReason}
              onChange={(e) => setReviewReason(e.target.value)}
              placeholder={isAr ? "اكتب السبب الإلزامي..." : "Enter mandatory reason..."}
              className="w-full rounded-xl border border-border bg-background p-3 text-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setReviewModal(null);
                  setReviewReason("");
                }}
                className="rounded-xl border border-border px-3.5 py-2 text-xs font-semibold"
              >
                {isAr ? "إلغاء" : "Cancel"}
              </button>
              <button
                onClick={handleConfirmReturnOrReject}
                className="rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white"
              >
                {isAr ? "تأكيد" : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
