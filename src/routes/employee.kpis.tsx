import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useKpiEngine } from "@/lib/kpi-engine";
import { formatDate } from "@/lib/utils";
import { Target, CheckCircle2, TrendingUp, Calendar, Award } from "lucide-react";

export const Route = createFileRoute("/employee/kpis")({
  component: EmployeeMyKpisPage,
  head: () => ({ meta: [{ title: "My KPIs · INT-CRM" }] }),
});

function EmployeeMyKpisPage() {
  const { lang } = useI18n();
  const { profile } = useAuth();
  const { state, loading } = useKpiEngine();
  const isAr = lang === "ar";

  // Section 10: Strictly approved & published results ONLY for the logged-in employee
  const approvedEvaluations = useMemo(() => {
    if (!profile?.id) return [];
    return state.evaluations.filter(
      (ev) =>
        ev.employee_id === profile.id &&
        ev.published_to_employee === true &&
        (ev.status === "approved" || ev.status === "archived"),
    );
  }, [state.evaluations, profile?.id]);

  const [selectedEvalId, setSelectedEvalId] = useState("");
  const activeEval =
    approvedEvaluations.find((e) => e.id === selectedEvalId) || approvedEvaluations[0] || null;

  const periodMap = useMemo(() => new Map(state.periods.map((p) => [p.id, p])), [state.periods]);
  const activePeriod = activeEval ? periodMap.get(activeEval.period_id) : null;

  const user = {
    name: isAr && profile?.full_name_ar ? profile.full_name_ar : profile?.full_name_en || "Employee",
    role: isAr ? "موظف مبيعات" : "Sales Representative",
    initials: (profile?.full_name_en || "EM")
      .split(" ")
      .map((s) => s[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
  };

  return (
    <AppShell panel="employee" user={user} pageTitle={isAr ? "مؤشرات أدائي" : "My KPIs"}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm">
            <Target className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">
              {isAr ? "مؤشرات أدائي" : "My KPIs"}
            </h1>
            <p className="text-xs text-muted-foreground">
              {isAr
                ? "نتائج مؤشرات الأداء المعتمدة والمنشورة من الإدارة"
                : "Your approved Key Performance Indicators (KPIs) and final results."}
            </p>
          </div>
        </div>

        {activeEval && (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              {isAr ? "معتمد من الإدارة" : "Approved by Admin"}
              {activeEval.approved_at ? ` · ${formatDate(activeEval.approved_at)}` : ""}
            </span>

            {approvedEvaluations.length > 1 && (
              <select
                value={activeEval.id}
                onChange={(e) => setSelectedEvalId(e.target.value)}
                className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-semibold"
              >
                {approvedEvaluations.map((ev) => {
                  const p = periodMap.get(ev.period_id);
                  return (
                    <option key={ev.id} value={ev.id}>
                      {p?.name || ev.period_id}
                    </option>
                  );
                })}
              </select>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-secondary/70" />
          ))}
        </div>
      ) : !activeEval ? (
        <div className="mt-8 rounded-2xl border border-dashed border-border bg-card p-12 text-center">
          <Target className="mx-auto h-9 w-9 text-muted-foreground/60" />
          <h3 className="mt-3 font-display text-base font-bold text-foreground">
            {isAr ? "لا توجد نتائج مؤشرات معتمدة متاحة" : "No approved KPI results available."}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {isAr
              ? "ستظهر نتائج تقييمك هنا فور اعتمادها ونشرها من مدير النظام."
              : "Your KPI evaluation results will appear here once reviewed and approved by an Administrator."}
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-6 animate-in fade-in duration-300">
          {/* 4 Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-xs flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/10 text-orange-600">
                <Target className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">{isAr ? "إجمالي المؤشرات" : "Total KPIs"}</div>
                <div className="font-display text-2xl font-extrabold">{activeEval.items.length}</div>
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-xs flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">{isAr ? "المؤشرات المعتمدة" : "Approved KPIs"}</div>
                <div className="font-display text-2xl font-extrabold text-emerald-600">
                  {activeEval.items.filter((i) => !i.is_na).length}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-xs flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">{isAr ? "النتيجة الإجمالية" : "Overall Score"}</div>
                <div className="font-display text-2xl font-extrabold text-orange-600">
                  {activeEval.overall_score ?? 0}%
                </div>
                <div className="text-[11px] font-semibold text-muted-foreground">
                  {activeEval.classification || ""}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-xs flex items-center gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600">
                <Calendar className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">{isAr ? "فترة التقييم" : "Evaluation Period"}</div>
                <div className="font-display text-sm font-extrabold text-foreground">
                  {activePeriod?.name || activeEval.period_id}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {activePeriod ? `${activePeriod.start_date} → ${activePeriod.end_date}` : ""}
                </div>
              </div>
            </div>
          </div>

          {/* Approved KPIs Table */}
          <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm overflow-x-auto">
            <h3 className="font-display text-base font-bold text-foreground">
              {isAr ? "تفاصيل المؤشرات المعتمدة" : "Approved KPIs"}
            </h3>
            <table className="mt-4 w-full text-start text-xs">
              <thead>
                <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase text-muted-foreground">
                  <th className="py-2.5 ps-3 text-start">#</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? "المؤشر" : "Metric Name"}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? "الوصف" : "Short Bio"}</th>
                  <th className="py-2.5 px-3 text-end">{isAr ? "الفعلي / المستهدف" : "Actual / Target"}</th>
                  <th className="py-2.5 px-3 text-center">{isAr ? "الحالة" : "Approval Status"}</th>
                  <th className="py-2.5 pe-3 text-end">{isAr ? "التقدم" : "Progress"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {activeEval.items.map((it, idx) => {
                  const pct = it.is_na ? 0 : Math.min(100, Math.round(it.normalized_score || 0));
                  return (
                    <tr key={it.id} className="hover:bg-secondary/30">
                      <td className="py-3 ps-3 font-mono text-muted-foreground">{idx + 1}</td>
                      <td className="py-3 px-3 font-bold text-foreground">{it.metric_snapshot?.name}</td>
                      <td className="py-3 px-3 max-w-xs text-muted-foreground">{it.metric_snapshot?.short_bio}</td>
                      <td className="py-3 px-3 text-end font-mono font-bold">
                        {it.is_na ? "N/A" : `${it.actual_value ?? 0} / ${it.target_snapshot}`}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600">
                          <CheckCircle2 className="h-3 w-3" />
                          {isAr ? "معتمد" : "Approved"}
                        </span>
                      </td>
                      <td className="py-3 pe-3">
                        <div className="ms-auto w-32">
                          <div className="flex justify-between text-[11px] font-bold">
                            <span>{it.is_na ? "N/A" : `${pct}%`}</span>
                          </div>
                          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-secondary">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {activeEval.manager_feedback && (
            <div className="rounded-2xl border border-orange-500/25 bg-orange-500/5 p-5">
              <div className="flex items-center gap-2 text-xs font-bold text-orange-600">
                <Award className="h-4 w-4" />
                {isAr ? "ملاحظات المدير المعتمدة" : "Manager Feedback"}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-foreground">
                {activeEval.manager_feedback}
              </p>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
