import { useMemo, useState, useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  useKpiEngine,
  calculateNormalizedScore,
  calculateWeightedEvaluationScore,
  EVAL_STATUS_META,
  type KpiEvaluationDef,
  type KpiEvaluationItemDef,
} from "@/lib/kpi-engine";
import {
  ClipboardCheck,
  Calendar,
  Layers,
  Save,
  Send,
  CheckCircle2,
  Clock,
  ShieldCheck,
  UserCheck,
  AlertTriangle,
} from "lucide-react";

export function ManagerKpiEvaluatePanel({
  isAr,
  salesStaff,
  currentProfileId,
}: {
  isAr: boolean;
  salesStaff: any[];
  currentProfileId?: string;
}) {
  const { state, usingDb, updateState } = useKpiEngine();

  const openPeriods = useMemo(
    () => state.periods.filter((p) => p.status === "open" || p.status === "closed"),
    [state.periods],
  );

  const [periodId, setPeriodId] = useState("");
  const [empId, setEmpId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [draftItems, setDraftItems] = useState<KpiEvaluationItemDef[]>([]);

  const activePeriodId = periodId || openPeriods[0]?.id || state.periods[0]?.id || "";
  const activeEmpId = empId || salesStaff[0]?.id || "";

  const activePeriod = state.periods.find((p) => p.id === activePeriodId);
  const activeEmp = salesStaff.find((s) => s.id === activeEmpId);

  const existingEval = useMemo(
    () =>
      state.evaluations.find(
        (e) => e.employee_id === activeEmpId && e.period_id === activePeriodId,
      ),
    [state.evaluations, activeEmpId, activePeriodId],
  );

  const empAssignments = useMemo(
    () =>
      state.assignments.filter(
        (a) => a.employee_id === activeEmpId && a.period_id === activePeriodId,
      ),
    [state.assignments, activeEmpId, activePeriodId],
  );

  // Sync draft items whenever employee/period/evaluation changes
  useEffect(() => {
    if (existingEval && existingEval.items.length > 0) {
      setDraftItems(existingEval.items);
      setFeedback(existingEval.manager_feedback || "");
    } else {
      const items: KpiEvaluationItemDef[] = empAssignments.map((a) => ({
        id: crypto.randomUUID(),
        evaluation_id: existingEval?.id || "",
        assignment_id: a.id,
        metric_id: a.metric_id,
        metric_snapshot: a.metric_snapshot,
        target_snapshot: Number(a.target_override ?? a.metric_snapshot.target_value),
        weight_snapshot: Number(a.weight_override ?? a.metric_snapshot.default_weight),
        actual_value: null,
        normalized_score: null,
        is_na: false,
        na_reason: "",
        manager_comment: "",
        evidence_note: "",
      }));
      setDraftItems(items);
      setFeedback(existingEval?.manager_feedback || "");
    }
  }, [existingEval, empAssignments]);

  const evalStatus = existingEval?.status || "not_started";
  const isPeriodClosed = activePeriod?.status === "closed" || activePeriod?.status === "archived";
  const isLocked =
    isPeriodClosed ||
    ["submitted", "under_review", "approved", "archived", "rejected"].includes(evalStatus);

  const { overallScore, classification } = useMemo(
    () => calculateWeightedEvaluationScore(draftItems),
    [draftItems],
  );

  const updateItem = (metricId: string, patch: Partial<KpiEvaluationItemDef>) => {
    if (isLocked) return;
    setDraftItems((prev) =>
      prev.map((it) => {
        if (it.metric_id !== metricId) return it;
        const merged = { ...it, ...patch };
        if (merged.is_na) {
          merged.normalized_score = null;
        } else {
          merged.normalized_score = calculateNormalizedScore(
            merged.actual_value,
            merged.metric_snapshot,
            merged.target_snapshot,
          );
        }
        return merged;
      }),
    );
  };

  const persistEvaluation = async (targetStatus: "draft" | "submitted") => {
    if (!activeEmpId || !activePeriodId || draftItems.length === 0) return;

    if (targetStatus === "submitted") {
      for (const it of draftItems) {
        if (!it.is_na && it.actual_value === null) {
          toast.error(
            isAr
              ? `يرجى إدخال قيمة للمؤشر: ${it.metric_snapshot.name}`
              : `Please enter a value for "${it.metric_snapshot.name}"`,
          );
          return;
        }
        if (it.is_na && !it.na_reason?.trim()) {
          toast.error(
            isAr
              ? `يرجى ذكر سبب عدم الانطباق للمؤشر: ${it.metric_snapshot.name}`
              : `Provide an N/A reason for "${it.metric_snapshot.name}"`,
          );
          return;
        }
        if (it.metric_snapshot.require_comment && !it.manager_comment?.trim()) {
          toast.error(
            isAr
              ? `التعليق إلزامي للمؤشر: ${it.metric_snapshot.name}`
              : `Manager comment is required for "${it.metric_snapshot.name}"`,
          );
          return;
        }
        if (it.metric_snapshot.require_evidence && !it.evidence_note?.trim()) {
          toast.error(
            isAr
              ? `الإثبات إلزامي للمؤشر: ${it.metric_snapshot.name}`
              : `Evidence note is required for "${it.metric_snapshot.name}"`,
          );
          return;
        }
      }
    }

    const nowIso = new Date().toISOString();
    const evalId = existingEval?.id || crypto.randomUUID();
    const nextRevision =
      existingEval?.status === "returned" && targetStatus === "submitted"
        ? (existingEval.revision_number || 1) + 1
        : existingEval?.revision_number || 1;

    const finalItems = draftItems.map((it) => ({ ...it, evaluation_id: evalId }));

    const nextEval: KpiEvaluationDef = {
      id: evalId,
      employee_id: activeEmpId,
      manager_id: currentProfileId || activeEmp?.manager_id || null,
      period_id: activePeriodId,
      revision_number: nextRevision,
      status: targetStatus,
      overall_score: overallScore,
      classification,
      manager_feedback: feedback,
      submitted_at: targetStatus === "submitted" ? nowIso : existingEval?.submitted_at || null,
      approved_at: existingEval?.approved_at || null,
      approved_by: existingEval?.approved_by || null,
      published_to_employee: false,
      updated_at: nowIso,
      items: finalItems,
    };

    if (usingDb) {
      await supabase.from("crm_kpi_evaluations" as any).upsert(
        {
          id: nextEval.id,
          employee_id: nextEval.employee_id,
          manager_id: nextEval.manager_id,
          period_id: nextEval.period_id,
          revision_number: nextEval.revision_number,
          status: nextEval.status,
          overall_score: nextEval.overall_score,
          classification: nextEval.classification,
          manager_feedback: nextEval.manager_feedback,
          submitted_at: nextEval.submitted_at,
          published_to_employee: false,
          updated_at: nowIso,
        },
        { onConflict: "employee_id,period_id" },
      );

      for (const it of finalItems) {
        await supabase.from("crm_kpi_evaluation_items" as any).upsert(
          {
            id: it.id,
            evaluation_id: evalId,
            assignment_id: it.assignment_id,
            metric_id: it.metric_id,
            metric_snapshot: it.metric_snapshot,
            target_snapshot: it.target_snapshot,
            weight_snapshot: it.weight_snapshot,
            actual_value: it.actual_value,
            normalized_score: it.normalized_score,
            is_na: it.is_na,
            na_reason: it.na_reason || null,
            manager_comment: it.manager_comment || null,
            evidence_note: it.evidence_note || null,
            updated_at: nowIso,
          },
          { onConflict: "evaluation_id,metric_id" },
        );
      }

      if (targetStatus === "submitted") {
        await supabase.from("crm_kpi_review_actions" as any).insert({
          evaluation_id: evalId,
          revision_number: nextRevision,
          reviewer_id: currentProfileId || null,
          action: "submitted",
          reason: "Submitted by manager for admin review",
        });
      }
    }

    updateState((prev) => {
      const exists = prev.evaluations.some((e) => e.id === evalId);
      return {
        ...prev,
        evaluations: exists
          ? prev.evaluations.map((e) => (e.id === evalId ? nextEval : e))
          : [nextEval, ...prev.evaluations],
      };
    });

    toast.success(
      targetStatus === "submitted"
        ? isAr
          ? "تم إرسال التقييم لمراجعة واعتماد مدير النظام"
          : "Evaluation submitted for Admin Review"
        : isAr
          ? "تم حفظ المسودة بنجاح"
          : "Evaluation draft saved",
    );
  };

  const stMeta = EVAL_STATUS_META[evalStatus];

  return (
    <div className="mt-5 space-y-5 animate-in fade-in duration-300">
      {/* Top Bar: Employee & Cycle Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold text-foreground">
              {isAr ? "تقييم مؤشرات الأداء المعينة للفريق" : "Evaluate Assigned KPIs"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {isAr
                ? "قيّم أداء أعضاء فريقك وأضف الملاحظات وأرسلها لاعتماد مدير النظام"
                : "Assess authorized team members, add comments, and submit for Admin approval."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={activeEmpId}
            onChange={(e) => setEmpId(e.target.value)}
            className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold"
          >
            {salesStaff.length === 0 ? (
              <option value="">{isAr ? "لا يوجد أعضاء فريق" : "No team members"}</option>
            ) : (
              salesStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {isAr && s.full_name_ar ? s.full_name_ar : s.full_name_en}
                </option>
              ))
            )}
          </select>

          <select
            value={activePeriodId}
            onChange={(e) => setPeriodId(e.target.value)}
            className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold"
          >
            {state.periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.status})
              </option>
            ))}
          </select>
        </div>
      </div>

      {draftItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
          <h3 className="mt-3 font-display text-base font-bold text-foreground">
            {isAr ? "لا توجد مؤشرات معينة لهذا الموظف في هذه الفترة" : "No KPI Metrics Assigned Yet"}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {isAr
              ? "يجب على مدير النظام إنشاء وتعيين مؤشرات الأداء لهذا الموظف في هذه الدورة أولاً."
              : "An Admin must assign KPI metrics to this employee for the selected evaluation period first."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Left: Assigned KPIs Evaluation Form */}
          <div className="lg:col-span-2 space-y-4">
            {draftItems.map((it) => {
              const m = it.metric_snapshot;
              return (
                <div key={it.metric_id} className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-foreground">{m.name}</h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">{m.short_bio}</p>
                    </div>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${stMeta.badge}`}>
                      {isAr ? stMeta.ar : stMeta.en}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 rounded-xl bg-secondary/35 p-3 text-xs sm:grid-cols-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">
                        {isAr ? "فترة التقييم" : "Evaluation Period"}
                      </span>
                      <div className="mt-0.5 font-semibold text-foreground">{activePeriod?.name}</div>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">
                        {isAr ? "نوع القيمة" : "Value Type"}
                      </span>
                      <div className="mt-0.5 capitalize font-semibold text-foreground">{m.value_type}</div>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">
                        {isAr ? "الهدف / الوزن" : "Target / Weight"}
                      </span>
                      <div className="mt-0.5 font-mono font-bold text-orange-600">
                        {it.target_snapshot}{m.value_type === "percentage" ? "%" : ""} · {it.weight_snapshot}%
                      </div>
                    </div>
                  </div>

                  {/* Dynamic Input Control */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 items-end">
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-foreground">
                          {isAr ? "إدخال التقييم *" : "Evaluation Input *"}
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={isLocked}
                            checked={it.is_na}
                            onChange={(e) => updateItem(it.metric_id, { is_na: e.target.checked })}
                            className="accent-orange-500"
                          />
                          N/A
                        </label>
                      </div>

                      {it.is_na ? (
                        <input
                          disabled={isLocked}
                          value={it.na_reason || ""}
                          onChange={(e) => updateItem(it.metric_id, { na_reason: e.target.value })}
                          placeholder={isAr ? "سبب عدم الانطباق (إلزامي)..." : "Mandatory N/A reason..."}
                          className="mt-1.5 h-9 w-full rounded-xl border border-amber-500/40 bg-amber-500/5 px-3 text-xs"
                        />
                      ) : m.value_type === "scale" ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {[1, 2, 3, 4, 5].map((num) => {
                            const selected = it.actual_value === num;
                            return (
                              <button
                                type="button"
                                key={num}
                                disabled={isLocked}
                                onClick={() => updateItem(it.metric_id, { actual_value: num })}
                                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                                  selected
                                    ? "border-orange-500 bg-orange-500 text-white shadow-xs"
                                    : "border-border bg-background hover:bg-secondary/40"
                                }`}
                              >
                                {num} {m.scale_labels?.[String(num)] ? `· ${m.scale_labels[String(num)]}` : ""}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="relative mt-1.5">
                          <input
                            type="number"
                            disabled={isLocked}
                            step={m.value_type === "count" ? "1" : "0.1"}
                            min={m.min_value}
                            max={m.max_value}
                            value={it.actual_value ?? ""}
                            onChange={(e) =>
                              updateItem(it.metric_id, {
                                actual_value: e.target.value === "" ? null : Number(e.target.value),
                              })
                            }
                            placeholder={isAr ? "أدخل القيمة المحققة..." : "Enter actual achieved value..."}
                            className="h-9 w-full rounded-xl border border-border bg-background px-3 pe-12 font-mono text-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
                          />
                          <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground">
                            {m.value_type === "percentage" ? "%" : m.unit || ""}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-border/70 bg-secondary/30 p-3 text-end">
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">
                        {isAr ? "نسبة الإنجاز" : "Achievement"}
                      </div>
                      <div className="mt-0.5 font-display text-lg font-extrabold text-orange-600">
                        {it.is_na ? "N/A" : it.normalized_score !== null ? `${it.normalized_score}%` : "—"}
                      </div>
                    </div>
                  </div>

                  {/* Comments & Evidence */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="text-[11px] font-bold text-muted-foreground">
                        {isAr ? "تعليق المدير" : "Manager Comment"} {m.require_comment ? "*" : ""}
                      </label>
                      <textarea
                        rows={2}
                        disabled={isLocked}
                        value={it.manager_comment || ""}
                        onChange={(e) => updateItem(it.metric_id, { manager_comment: e.target.value })}
                        placeholder={isAr ? "ملاحظات الأداء..." : "Add performance context..."}
                        className="mt-1 w-full rounded-xl border border-border bg-background p-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-muted-foreground">
                        {isAr ? "مرجع / إثبات" : "Evidence / Reference"} {m.require_evidence ? "*" : ""}
                      </label>
                      <textarea
                        rows={2}
                        disabled={isLocked}
                        value={it.evidence_note || ""}
                        onChange={(e) => updateItem(it.metric_id, { evidence_note: e.target.value })}
                        placeholder={isAr ? "رابط أو مرجع سجل CRM..." : "CRM record ID or supporting link..."}
                        className="mt-1 w-full rounded-xl border border-border bg-background p-2 text-xs"
                      />
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Overall Feedback & Actions */}
            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm space-y-4">
              <div>
                <label className="text-xs font-bold text-foreground">
                  {isAr ? "التقييم العام وملاحظات المدير للموظف" : "Overall Manager Feedback"}
                </label>
                <textarea
                  rows={2}
                  disabled={isLocked}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder={isAr ? "ملخص الأداء والتوصيات..." : "Overall summary and coaching feedback..."}
                  className="mt-1 w-full rounded-xl border border-border bg-background p-2.5 text-xs"
                />
              </div>

              {!isLocked && (
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    onClick={() => persistEvaluation("draft")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-4 py-2 text-xs font-bold hover:bg-secondary"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {isAr ? "حفظ مسودة" : "Save Draft"}
                  </button>
                  <button
                    onClick={() => persistEvaluation("submitted")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {isAr ? "إرسال لمراجعة مدير النظام" : "Submit for Admin Review"}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar: Evaluation Status & Summary */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
              <h3 className="font-display text-sm font-bold text-foreground">
                {isAr ? "حالة التقييم وسير العمل" : "Evaluation Status & Workflow"}
              </h3>
              <div className="mt-4 space-y-3.5 text-xs">
                {[
                  {
                    label: isAr ? "تم الإنشاء والتعيين" : "Created by Admin",
                    done: true,
                    icon: Layers,
                  },
                  {
                    label: isAr ? "تقييم المدير" : "Evaluated by Manager",
                    done: ["submitted", "under_review", "approved"].includes(evalStatus),
                    active: ["not_started", "draft", "returned"].includes(evalStatus),
                    icon: Clock,
                  },
                  {
                    label: isAr ? "مراجعة مدير النظام" : "Pending Admin Review",
                    done: evalStatus === "approved",
                    active: ["submitted", "under_review"].includes(evalStatus),
                    icon: ShieldCheck,
                  },
                  {
                    label: isAr ? "معتمد ومنشور للموظف" : "Approved for Employee",
                    done: evalStatus === "approved",
                    icon: UserCheck,
                  },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <div key={step.label} className="flex items-center gap-3">
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                          step.done
                            ? "bg-emerald-500/15 text-emerald-600"
                            : step.active
                              ? "bg-orange-500/15 text-orange-600"
                              : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {step.done ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-3.5 w-3.5" />}
                      </div>
                      <span className={step.done || step.active ? "font-bold text-foreground" : "text-muted-foreground"}>
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm space-y-3">
              <h3 className="font-display text-sm font-bold text-foreground">
                {isAr ? "ملخص النتيجة المؤقتة" : "Provisional KPI Summary"}
              </h3>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{isAr ? "النتيجة الإجمالية" : "Overall Score"}</span>
                <span className="font-display text-xl font-extrabold text-orange-600">
                  {overallScore !== null ? `${overallScore}%` : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{isAr ? "التصنيف" : "Classification"}</span>
                <span className="font-bold text-foreground">{classification || "—"}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{isAr ? "عدد المؤشرات" : "Assigned Metrics"}</span>
                <span className="font-mono font-bold">{draftItems.length}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
