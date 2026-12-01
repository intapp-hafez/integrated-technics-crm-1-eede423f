import { useState } from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, AlertTriangle, Save, Calendar, MapPin, Phone, Mail, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fmtMoney } from "@/lib/mock-data";
import { toast } from "sonner";

/* ============================================================================
   1. SALES TARGETS TAB (Mockup 2: H1/H2 Donut, Key Results, Target Editor)
   ============================================================================ */
export function SalesTargetsTab({
  isAr,
  salesStaff,
  h1Target,
  h2Target,
  h1Pct,
  h2Pct,
  wonValue,
  pipelineValue,
  onSaved,
}: {
  isAr: boolean;
  salesStaff: any[];
  h1Target: number;
  h2Target: number;
  h1Pct: number;
  h2Pct: number;
  wonValue: number;
  pipelineValue: number;
  onSaved: () => void;
}) {
  const [edits, setEdits] = useState<
    Record<string, { q1: string; q2: string; q3: string; q4: string }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const annualTotal = h1Target + h2Target;
  const forecast = wonValue + pipelineValue * 0.25;
  const achievementPct = annualTotal > 0 ? Math.round((wonValue / annualTotal) * 100) : 0;

  const h1h2Data = [
    { name: isAr ? "النصف الأول H1 (يناير–يونيو)" : "H1 (Jan–Jun)", value: h1Target || 1, color: "#0ea5e9" },
    { name: isAr ? "النصف الثاني H2 (يوليو–ديسمبر)" : "H2 (Jul–Dec)", value: h2Target || 1, color: "#f97316" },
  ];

  const keyResultsData = [
    { name: isAr ? "المستهدف" : "Target", value: annualTotal, fill: "#2563eb" },
    { name: isAr ? "المحقق الفعلي" : "Actual", value: wonValue, fill: "#f97316" },
    { name: isAr ? "التوقع" : "Forecast", value: forecast, fill: "#10b981" },
  ];

  const handleEdit = (id: string, emp: any, field: "q1" | "q2" | "q3" | "q4", val: string) => {
    setEdits((prev) => {
      const base = prev[id] || {
        q1: String(Number(emp.q1_target || 0)),
        q2: String(Number(emp.q2_target || 0)),
        q3: String(Number(emp.q3_target || 0)),
        q4: String(Number(emp.q4_target || 0)),
      };
      return { ...prev, [id]: { ...base, [field]: val } };
    });
  };

  const handleSaveTargets = async (emp: any) => {
    const row = edits[emp.id];
    if (!row) return;
    const q1 = Number(row.q1) || 0;
    const q2 = Number(row.q2) || 0;
    const q3 = Number(row.q3) || 0;
    const q4 = Number(row.q4) || 0;
    const annual = q1 + q2 + q3 + q4;

    setSavingId(emp.id);
    const { error } = await supabase
      .from("profiles")
      .update({
        q1_target: q1,
        q2_target: q2,
        q3_target: q3,
        q4_target: q4,
        annual_target: annual,
      } as any)
      .eq("id", emp.id);
    setSavingId(null);

    if (error) {
      toast.error(isAr ? "حدث خطأ أثناء الحفظ" : "Failed to save targets");
    } else {
      toast.success(isAr ? "تم تحديث أهداف الموظف" : "Employee seasonality targets saved");
      setEdits((prev) => {
        const next = { ...prev };
        delete next[emp.id];
        return next;
      });
      onSaved();
    }
  };

  return (
    <div className="mt-6 space-y-6 animate-in fade-in duration-300">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Annual Target Allocation (H1 / H2) Donut */}
        <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-foreground">
                {isAr ? "توزيع الهدف السنوي (H1 / H2)" : "Annual Target Allocation (H1 / H2)"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {isAr
                  ? "موزع حسب موسمية الأعمال (ليس 50% / 50% تلقائياً)"
                  : "Set by plan (not assumed 50% / 50%) — based on seasonality"}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
            <div className="relative h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={h1h2Data}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {h1h2Data.map((d, i) => (
                      <Cell key={i} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: any) => fmtMoney(Number(val))} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-base font-extrabold text-foreground">
                  {fmtMoney(annualTotal)}
                </span>
                <span className="text-[10px] font-semibold text-muted-foreground">
                  {isAr ? "الهدف السنوي" : "Annual Target"}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3">
                <div className="flex items-center justify-between text-xs font-bold text-sky-600">
                  <span>{isAr ? "النصف الأول H1" : "H1 (Jan – Jun)"}</span>
                  <span>{h1Pct}%</span>
                </div>
                <div className="mt-1 font-mono text-sm font-extrabold text-foreground">
                  {fmtMoney(h1Target)}
                </div>
              </div>
              <div className="rounded-xl border border-orange-500/25 bg-orange-500/5 p-3">
                <div className="flex items-center justify-between text-xs font-bold text-orange-600">
                  <span>{isAr ? "النصف الثاني H2" : "H2 (Jul – Dec)"}</span>
                  <span>{h2Pct}%</span>
                </div>
                <div className="mt-1 font-mono text-sm font-extrabold text-foreground">
                  {fmtMoney(h2Target)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Key Results (Target vs Actual vs Forecast) */}
        <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-foreground">
                {isAr ? "النتائج الرئيسية (المستهدف مقابل الفعلي والتوقع)" : "Key Results (Target vs. Actual vs. Forecast)"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {isAr ? "مقارنة الإنجاز الفعلي مع التوقعات المرجحة" : "Actual closed won vs. weighted forecast"}
              </p>
            </div>
            <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-600">
              {achievementPct}% {isAr ? "من الهدف" : "of Target"}
            </span>
          </div>

          <div className="mt-4 h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={keyResultsData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => (v >= 1_000_000 ? `$${(v / 1_000_000).toFixed(1)}M` : `$${(v / 1000).toFixed(0)}k`)}
                />
                <Tooltip formatter={(val: any) => fmtMoney(Number(val))} />
                <Bar dataKey="value" radius={[10, 10, 0, 0]} maxBarSize={64}>
                  {keyResultsData.map((d, i) => (
                    <Cell key={i} fill={d.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Seasonality Target Management Table */}
      <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm overflow-x-auto">
        <div className="mb-4">
          <h3 className="font-display text-base font-bold text-foreground">
            {isAr ? "إدارة أهداف الموظفين حسب الموسمية (Q1–Q4)" : "Employee Seasonality Target Management (Q1–Q4)"}
          </h3>
          <p className="text-xs text-muted-foreground">
            {isAr
              ? "تعديل أهداف الأرباع الأربعة لكل موظف وحساب تقسيم H1 / H2 تلقائياً"
              : "Adjust quarterly targets per rep; Annual & H1/H2 seasonality split recalculate automatically"}
          </p>
        </div>

        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase text-muted-foreground">
              <th className="py-2.5 ps-3 pe-2 text-start">{isAr ? "الموظف" : "Employee"}</th>
              <th className="py-2.5 px-2 text-end">Q1</th>
              <th className="py-2.5 px-2 text-end">Q2</th>
              <th className="py-2.5 px-2 text-end">Q3</th>
              <th className="py-2.5 px-2 text-end">Q4</th>
              <th className="py-2.5 px-2 text-end">{isAr ? "السنوي" : "Annual"}</th>
              <th className="py-2.5 px-2 text-center">H1 / H2</th>
              <th className="py-2.5 ps-2 pe-3 text-end">{isAr ? "حفظ" : "Save"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {salesStaff
              .filter((emp) => emp.role !== "manager")
              .map((emp) => {
              const ed = edits[emp.id];
              const q1 = Number(ed ? ed.q1 : emp.q1_target || 0);
              const q2 = Number(ed ? ed.q2 : emp.q2_target || 0);
              const q3 = Number(ed ? ed.q3 : emp.q3_target || 0);
              const q4 = Number(ed ? ed.q4 : emp.q4_target || 0);
              const sum = q1 + q2 + q3 + q4 || Number(emp.annual_target || 0);
              const empH1Pct = sum > 0 ? Math.round(((q1 + q2) / sum) * 100) : 50;
              return (
                <tr key={emp.id} className="hover:bg-secondary/30">
                  <td className="py-2.5 ps-3 pe-2 font-bold text-foreground">
                    {isAr && emp.full_name_ar ? emp.full_name_ar : emp.full_name_en}
                  </td>
                  {(["q1", "q2", "q3", "q4"] as const).map((qKey) => (
                    <td key={qKey} className="py-2 px-2 text-end">
                      <input
                        type="number"
                        value={ed ? ed[qKey] : String(Number(emp[`${qKey}_target`] || 0))}
                        onChange={(e) => handleEdit(emp.id, emp, qKey, e.target.value)}
                        className="h-8 w-24 rounded-lg border border-border bg-background px-2 text-end font-mono text-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
                      />
                    </td>
                  ))}
                  <td className="py-2 px-2 text-end font-mono font-bold text-foreground">
                    {fmtMoney(sum)}
                  </td>
                  <td className="py-2 px-2 text-center font-mono text-[11px] text-muted-foreground">
                    {empH1Pct}% / {100 - empH1Pct}%
                  </td>
                  <td className="py-2 ps-2 pe-3 text-end">
                    <button
                      disabled={!ed || savingId === emp.id}
                      onClick={() => handleSaveTargets(emp)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-orange-500 px-2.5 text-[11px] font-bold text-white disabled:opacity-40"
                    >
                      <Save className="h-3 w-3" />
                      {savingId === emp.id ? "..." : isAr ? "حفظ" : "Save"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
   2. WEEKLY PRODUCTIVITY TAB (Mockup 4: Output Donut + Monthly Combo Trend)
   ============================================================================ */
export function WeeklyProductivityTab({
  isAr,
  activities,
  leads,
  employeeRows,
}: {
  isAr: boolean;
  activities: any[];
  leads: any[];
  employeeRows: any[];
}) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
  const sevenDaysDate = sevenDaysAgo.slice(0, 10);
  const todayDate = new Date().toISOString().slice(0, 10);

  const weekActsRaw = activities.filter(
    (a) =>
      a.created_at >= sevenDaysAgo ||
      (a.due_date && a.due_date >= sevenDaysDate && a.due_date <= todayDate),
  );
  const usingPeriodFallback = weekActsRaw.length === 0 && activities.length > 0;
  const weekActs = usingPeriodFallback ? activities : weekActsRaw;

  const normType = (t?: string) => (t || "").toLowerCase();
  const meetingsCount = weekActs.filter((a) => normType(a.type) === "meeting").length;
  const visitsCount = weekActs.filter((a) =>
    ["site visit", "visit", "inspection"].includes(normType(a.type)),
  ).length;
  const callsEmailsCount = weekActs.filter(
    (a) =>
      normType(a.type) !== "meeting" &&
      !["site visit", "visit", "inspection"].includes(normType(a.type)),
  ).length;
  const totalWeekActs = weekActs.length;

  const donutData = [
    { name: isAr ? "اجتماعات فعالة" : "Effective Meetings", value: meetingsCount, color: "#0ea5e9" },
    { name: isAr ? "زيارات ميدانية" : "Site Visits", value: visitsCount, color: "#f97316" },
    { name: isAr ? "مكالمات / أنشطة ERP" : "Calls & ERP Activities", value: callsEmailsCount, color: "#10b981" },
  ];

  // Monthly Trend (last 6 months): CRM Inputs (bars) & Conversion Rate % (line)
  const monthlyCombo = Array.from({ length: 6 }).map((_, idx) => {
    const d = new Date();
    d.setMonth(d.getMonth() - (5 - idx), 1);
    const mStart = new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
    const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString();
    const label = d.toLocaleDateString(isAr ? "ar-EG" : "en-US", { month: "short" });

    const mActs = activities.filter((a) => a.created_at >= mStart && a.created_at < mEnd).length;
    const mLeads = leads.filter((l) => l.created_at >= mStart && l.created_at < mEnd);
    const qual = mLeads.filter((l) => ["qualified", "proposal", "negotiation", "won"].includes(l.status)).length;
    const won = mLeads.filter((l) => l.status === "won").length;
    const conv = qual > 0 ? Number(((won / qual) * 100).toFixed(1)) : 0;

    return {
      label,
      crmInputs: mActs + mLeads.length,
      conversion: conv,
    };
  });

  return (
    <div className="mt-6 space-y-6 animate-in fade-in duration-300">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Customer-Facing Output (This Week) Donut */}
        <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
          <h3 className="font-display text-base font-bold text-foreground">
            {usingPeriodFallback
              ? isAr
                ? "المخرجات الموجهة للعملاء (الفترة)"
                : "Customer-Facing Output (Period)"
              : isAr
                ? "المخرجات الموجهة للعملاء (هذا الأسبوع)"
                : "Customer-Facing Output (This Week)"}
          </h3>
          <p className="text-xs text-muted-foreground">
            {isAr ? "اجتماعات فعالة، زيارات ميدانية، وأنشطة CRM" : "Effective meetings, site visits & ERP activities"}
          </p>

          <div className="relative mt-4 h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={totalWeekActs > 0 ? donutData : [{ name: "None", value: 1, color: "#e2e8f0" }]}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {(totalWeekActs > 0 ? donutData : [{ color: "#e2e8f0" }]).map((d, i) => (
                    <Cell key={i} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-2xl font-extrabold text-foreground">{totalWeekActs}</span>
              <span className="text-[11px] font-medium text-muted-foreground">
                {isAr ? "نشاط" : "Activities"}
              </span>
            </div>
          </div>

          <div className="mt-3 space-y-2 text-xs">
            {[
              { icon: Calendar, label: donutData[0].name, val: meetingsCount, color: "text-sky-600" },
              { icon: MapPin, label: donutData[1].name, val: visitsCount, color: "text-orange-600" },
              { icon: Phone, label: donutData[2].name, val: callsEmailsCount, color: "text-emerald-600" },
            ].map((item) => {
              const Icon = item.icon;
              const pct = totalWeekActs > 0 ? Math.round((item.val / totalWeekActs) * 100) : 0;
              return (
                <div key={item.label} className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Icon className={`h-3.5 w-3.5 ${item.color}`} />
                    {item.label}
                  </span>
                  <span className="font-mono font-bold text-muted-foreground">
                    {item.val} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Monthly Trend — Conversion & CRM Inputs Combo Chart */}
        <div className="lg:col-span-2 rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-foreground">
                {isAr ? "الاتجاه الشهري — التحويل وإدخالات CRM" : "Monthly Trend — Conversion & CRM Inputs"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {isAr ? "الأعمدة: عدد إدخالات CRM · الخط: معدل التحويل %" : "Bars: CRM Inputs Count · Line: Conversion Rate (%)"}
              </p>
            </div>
          </div>

          <div className="mt-4 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyCombo} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip />
                <Bar
                  yAxisId="left"
                  dataKey="crmInputs"
                  name={isAr ? "إدخالات CRM" : "CRM Inputs"}
                  fill="#3b82f6"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={44}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="conversion"
                  name={isAr ? "معدل التحويل %" : "Conversion %"}
                  stroke="#f97316"
                  strokeWidth={3}
                  dot={{ r: 4, fill: "#f97316" }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Per-Employee Weekly CRM & Productivity Table */}
      <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm overflow-x-auto">
        <h3 className="font-display text-base font-bold text-foreground">
          {isAr ? "التزام إدخالات CRM والإنتاجية الأسبوعية للموظفين" : "Employee Weekly Productivity & CRM Compliance (Min. 20 / wk)"}
        </h3>
        <table className="mt-4 w-full text-start text-xs">
          <thead>
            <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase text-muted-foreground">
              <th className="py-2.5 ps-3 text-start">{isAr ? "الموظف" : "Employee"}</th>
              <th className="py-2.5 px-3 text-end">{isAr ? "مخرجات العملاء (7 أيام)" : "Customer-Facing (7d)"}</th>
              <th className="py-2.5 px-3 text-end">{isAr ? "إجمالي إدخالات CRM" : "Total CRM Inputs (7d)"}</th>
              <th className="py-2.5 px-3 text-end">{isAr ? "الهدف الأسبوعي" : "Weekly Min."}</th>
              <th className="py-2.5 pe-3 text-end">{isAr ? "الحالة" : "Compliance"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {employeeRows.map((r) => (
              <tr key={r.emp.id} className="hover:bg-secondary/30">
                <td className="py-3 ps-3 font-bold text-foreground">
                  {isAr && r.emp.full_name_ar ? r.emp.full_name_ar : r.emp.full_name_en}
                </td>
                <td className="py-3 px-3 text-end font-mono">{r.customerFacing}</td>
                <td className="py-3 px-3 text-end font-mono font-bold">{r.crmInputs}</td>
                <td className="py-3 px-3 text-end font-mono text-muted-foreground">≥ 20</td>
                <td className="py-3 pe-3 text-end">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      r.crmInputs >= 20
                        ? "bg-emerald-500/15 text-emerald-600"
                        : "bg-amber-500/15 text-amber-600"
                    }`}
                  >
                    {r.crmInputs >= 20
                      ? isAr
                        ? "ملتزم"
                        : "Compliant"
                      : isAr
                        ? "أقل من الحد"
                        : "Below Min"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
   3. PIPELINE & CONVERSION TAB (Mockups 3, 4, 5)
   ============================================================================ */
export function PipelineConversionTab({
  isAr,
  sectorRows,
  leads,
  conversionRate,
  qualifiedCount,
  proposalCount,
  wonCount,
}: {
  isAr: boolean;
  sectorRows: any[];
  leads: any[];
  conversionRate: number;
  qualifiedCount: number;
  proposalCount: number;
  wonCount: number;
}) {
  const stageDefs = [
    { key: "new", en: "New Leads", ar: "عملاء جدد" },
    { key: "contacted", en: "Contacted", ar: "تم التواصل" },
    { key: "qualified", en: "Qualified Opportunities", ar: "فرص مؤهلة" },
    { key: "proposal", en: "Proposals / Quotes", ar: "عروض أسعار" },
    { key: "negotiation", en: "Negotiation", ar: "تفاوض" },
    { key: "won", en: "Won Sales Orders", ar: "أوامر بيع (فوز)" },
  ];

  const totalCount = leads.length || 1;
  const stageRows = stageDefs.map((st) => {
    const items = leads.filter((l) => l.status === st.key);
    const val = items.reduce((s, l) => s + Number(l.value || 0), 0);
    return {
      ...st,
      count: items.length,
      value: val,
      pct: Number(((items.length / totalCount) * 100).toFixed(1)),
    };
  });

  const convDonut = [
    { name: isAr ? "تم التحويل" : "Converted", value: Math.min(conversionRate, 100), color: "#f97316" },
    { name: isAr ? "المتبقي" : "Remaining", value: Math.max(100 - conversionRate, 0), color: "#e2e8f0" },
  ];

  return (
    <div className="mt-6 space-y-6 animate-in fade-in duration-300">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Pipeline vs Target by Sector */}
        <div className="lg:col-span-2 rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
          <h3 className="font-display text-base font-bold text-foreground">
            {isAr ? "خط الأنابيب مقابل المستهدف حسب القطاع" : "Pipeline vs. Target by Sector (Coverage ≥ 4×)"}
          </h3>
          <p className="text-xs text-muted-foreground">
            {isAr ? "مقارنة قيمة الفرص الحالية بالمستهدف لكل قطاع" : "Pipeline value vs. assigned target across sectors"}
          </p>
          <div className="mt-4 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sectorRows} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="sector" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => (v >= 1_000_000 ? `$${(v / 1_000_000).toFixed(1)}M` : `$${(v / 1000).toFixed(0)}k`)}
                />
                <Tooltip formatter={(val: any) => fmtMoney(Number(val))} />
                <Bar dataKey="pipeline" name={isAr ? "خط الأنابيب" : "Pipeline Value"} fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                <Bar dataKey="target" name={isAr ? "المستهدف" : "Assigned Target"} fill="#f97316" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Conversion Rate Donut Card (Mockup 3) */}
        <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
          <h3 className="font-display text-base font-bold text-foreground">
            {isAr ? "معدل التحويل" : "Conversion Rate"}
          </h3>
          <p className="text-xs text-muted-foreground">
            {isAr ? "الحد الأدنى ≥ 15% من الفرص المؤهلة" : "Min. ≥ 15% Qualified → Won Order"}
          </p>

          <div className="relative mt-3 h-[170px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={convDonut}
                  dataKey="value"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={72}
                  startAngle={90}
                  endAngle={-270}
                >
                  {convDonut.map((d, i) => (
                    <Cell key={i} fill={d.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-2xl font-extrabold text-foreground">{conversionRate}%</span>
              <span className="text-[11px] font-semibold text-muted-foreground">≥ 15%</span>
            </div>
          </div>

          <div className="mt-2 space-y-1.5 border-t border-border/60 pt-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{isAr ? "فرص مؤهلة" : "Qualified Opportunities"}</span>
              <span className="font-mono font-bold">{qualifiedCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{isAr ? "عروض أسعار / تفاوض" : "Proposals & Negotiation"}</span>
              <span className="font-mono font-bold">{proposalCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{isAr ? "أوامر بيع (فوز)" : "Sales Orders (Won)"}</span>
              <span className="font-mono font-bold text-emerald-600">{wonCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Pipeline by Stage Table (Mockup 5) */}
      <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm overflow-x-auto">
        <h3 className="font-display text-base font-bold text-foreground">
          {isAr ? "خط الأنابيب حسب المرحلة" : "Pipeline by Stage"}
        </h3>
        <table className="mt-4 w-full text-start text-xs">
          <thead>
            <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase text-muted-foreground">
              <th className="py-2.5 ps-3 text-start">{isAr ? "المرحلة" : "Stage"}</th>
              <th className="py-2.5 px-3 text-end">{isAr ? "عدد الفرص" : "# Opportunities"}</th>
              <th className="py-2.5 px-3 text-end">{isAr ? "القيمة" : "Value"}</th>
              <th className="py-2.5 pe-3 text-end">{isAr ? "النسبة" : "Share %"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {stageRows.map((s) => (
              <tr key={s.key} className="hover:bg-secondary/30">
                <td className="py-3 ps-3 font-bold text-foreground">{isAr ? s.ar : s.en}</td>
                <td className="py-3 px-3 text-end font-mono">{s.count}</td>
                <td className="py-3 px-3 text-end font-mono font-semibold">{fmtMoney(s.value)}</td>
                <td className="py-3 pe-3 text-end font-mono text-muted-foreground">{s.pct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
