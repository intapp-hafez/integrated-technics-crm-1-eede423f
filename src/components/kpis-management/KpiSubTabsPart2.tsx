import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GraduationCap, CheckCircle2, Clock, AlertTriangle, Save, Building2, Sparkles } from "lucide-react";
import { fmtMoney } from "@/lib/mock-data";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";
import type { KpiEvalStore, LearningRecord } from "./types";

/* ============================================================================
   4. NPI & NEW ACCOUNTS TAB (Mockup 6: Quarterly Trend New Accounts vs NPI)
   ============================================================================ */
export function NpiNewAccountsTab({
  isAr,
  projects,
  leads,
  year,
}: {
  isAr: boolean;
  projects: any[];
  leads: any[];
  year: number;
}) {
  const projectById = new Map(projects.map((p) => [p.id, p]));

  const quarterlyData = [0, 1, 2, 3].map((qIdx) => {
    const qStart = new Date(year, qIdx * 3, 1).toISOString();
    const qEnd = new Date(year, qIdx * 3 + 3, 1).toISOString();

    const newAccounts = projects.filter((p) => p.created_at >= qStart && p.created_at < qEnd).length;
    const npiLeads = leads.filter((l) => {
      if (l.created_at < qStart || l.created_at >= qEnd || !l.project_id) return false;
      const proj = projectById.get(l.project_id);
      return proj && proj.created_at < qStart;
    }).length;

    return {
      quarter: `Q${qIdx + 1} - ${year}`,
      newAccounts,
      npiSolutions: npiLeads,
    };
  });

  const recentAccounts = [...projects]
    .sort((a, b) => (b.created_at > a.created_at ? 1 : -1))
    .slice(0, 8);

  return (
    <div className="mt-6 space-y-6 animate-in fade-in duration-300">
      <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-foreground">
              {isAr ? "الاتجاه ربع السنوي — الحسابات الجديدة والنمو الأفقي (NPI)" : "Quarterly Performance Trend — New Accounts vs. NPI"}
            </h3>
            <p className="text-xs text-muted-foreground">
              {isAr
                ? "المعاملات من الحسابات الجديدة والحلول الجديدة المباعة للعملاء الحاليين"
                : "New accounts onboarded vs. new product solutions pitched to existing clients"}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
              {isAr ? "حسابات جديدة" : "New Accounts"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
              {isAr ? "حلول جديدة (NPI)" : "NPI Solutions"}
            </span>
          </div>
        </div>

        <div className="mt-5 h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={quarterlyData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="quarter" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="newAccounts" name={isAr ? "حسابات جديدة" : "New Accounts"} fill="#3b82f6" radius={[8, 8, 0, 0]} maxBarSize={44} />
              <Bar dataKey="npiSolutions" name={isAr ? "حلول جديدة (NPI)" : "NPI Solutions"} fill="#f97316" radius={[8, 8, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent Accounts & NPI Opportunities */}
      <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm overflow-x-auto">
        <h3 className="font-display text-base font-bold text-foreground">
          {isAr ? "أحدث الحسابات والمشاريع المضافة" : "Recent Accounts & Horizontal Growth Opportunities"}
        </h3>
        <table className="mt-4 w-full text-start text-xs">
          <thead>
            <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase text-muted-foreground">
              <th className="py-2.5 ps-3 text-start">{isAr ? "الحساب / المشروع" : "Account / Project"}</th>
              <th className="py-2.5 px-3 text-start">{isAr ? "القطاع" : "Sector"}</th>
              <th className="py-2.5 px-3 text-end">{isAr ? "القيمة / الميزانية" : "Budget / Value"}</th>
              <th className="py-2.5 px-3 text-end">{isAr ? "عدد الفرص (NPI)" : "Linked Leads"}</th>
              <th className="py-2.5 pe-3 text-end">{isAr ? "تاريخ الإضافة" : "Added"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {recentAccounts.map((proj) => {
              const linkedLeads = leads.filter(
                (l) =>
                  l.project_id === proj.id ||
                  (proj.client_id && l.client_id === proj.client_id),
              );
              const linkedValue = linkedLeads.reduce((s, l) => s + Number(l.value || 0), 0);
              const displayValue = Number(proj.budget || proj.offered_value || linkedValue || 0);
              const displaySector =
                (isAr ? proj.category_ar : proj.category_en) ||
                proj.category_en ||
                proj.account_type ||
                "—";
              return (
                <tr key={proj.id} className="hover:bg-secondary/30">
                  <td className="py-3 ps-3 font-bold text-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-teal-600" />
                      {isAr && proj.name_ar ? proj.name_ar : proj.name_en}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-muted-foreground">
                    {displaySector}
                  </td>
                  <td className="py-3 px-3 text-end font-mono">
                    {fmtMoney(displayValue)}
                  </td>
                  <td className="py-3 px-3 text-end font-mono font-bold text-purple-600">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="h-3 w-3" />
                      {linkedLeads.length}
                    </span>
                  </td>
                  <td className="py-3 pe-3 text-end text-muted-foreground">
                    {formatDate(proj.created_at)}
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
   5. LEARNING & DEVELOPMENT TAB (Product Knowledge, Certifications, Dev Areas)
   ============================================================================ */
export function LearningDevelopmentTab({
  isAr,
  salesStaff,
  evalStore,
  onPersist,
}: {
  isAr: boolean;
  salesStaff: any[];
  evalStore: KpiEvalStore;
  onPersist: (next: KpiEvalStore) => void;
}) {
  const getRecord = (emp: any): LearningRecord => {
    const existing = evalStore.learning?.[emp.id];
    if (existing) return existing;
    const skills: string[] = Array.isArray(emp.skills) ? emp.skills : [];
    return {
      productKnowledge: skills.length > 0 ? 85 : 50,
      certificationStatus: skills.length >= 2 ? "certified" : skills.length === 1 ? "in_progress" : "pending",
      certifications: skills,
      developmentAreas: "",
    };
  };

  const updateRecord = (empId: string, emp: any, patch: Partial<LearningRecord>) => {
    const cur = getRecord(emp);
    onPersist({
      ...evalStore,
      learning: {
        ...evalStore.learning,
        [empId]: { ...cur, ...patch },
      },
    });
  };

  return (
    <div className="mt-6 space-y-5 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-foreground">
              {isAr ? "التعلم والتطوير والشهادات المهنية" : "Learning & Development Tracker"}
            </h3>
            <p className="text-xs text-muted-foreground">
              {isAr
                ? "المعرفة بالمنتجات، شهادات المبيعات، ومجالات التطوير المطلوبة"
                : "Product knowledge, sales certification status, and individual development areas"}
            </p>
          </div>
        </div>
        <button
          onClick={() => toast.success(isAr ? "تم حفظ سجلات التعلم والتطوير" : "L&D records saved")}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm"
        >
          <Save className="h-3.5 w-3.5" />
          {isAr ? "حفظ التحديثات" : "Save Updates"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {salesStaff.map((emp) => {
          const rec = getRecord(emp);
          return (
            <div key={emp.id} className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-sm text-foreground">
                    {isAr && emp.full_name_ar ? emp.full_name_ar : emp.full_name_en}
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    {isAr && emp.department_ar ? emp.department_ar : emp.department_en || "Sales"}
                  </p>
                </div>
                <select
                  value={rec.certificationStatus}
                  onChange={(e) =>
                    updateRecord(emp.id, emp, {
                      certificationStatus: e.target.value as LearningRecord["certificationStatus"],
                    })
                  }
                  className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold"
                >
                  <option value="certified">{isAr ? "معتمد" : "Certified"}</option>
                  <option value="in_progress">{isAr ? "قيد التنفيذ" : "In Progress"}</option>
                  <option value="pending">{isAr ? "معلق" : "Pending"}</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-muted-foreground">
                    {isAr ? "المعرفة بالمنتجات" : "Product Knowledge"}
                  </span>
                  <span className="font-mono font-bold text-emerald-600">{rec.productKnowledge}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={rec.productKnowledge}
                  onChange={(e) => updateRecord(emp.id, emp, { productKnowledge: Number(e.target.value) })}
                  className="mt-1.5 w-full accent-emerald-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase text-muted-foreground">
                  {isAr ? "مجالات التطوير والشهادات" : "Development Areas & Notes"}
                </label>
                <input
                  value={rec.developmentAreas}
                  onChange={(e) => updateRecord(emp.id, emp, { developmentAreas: e.target.value })}
                  placeholder={isAr ? "مثال: شهادة ERP متقدمة، مهارات التفاوض..." : "e.g., ERP Technical Cert, Enterprise Negotiation..."}
                  className="mt-1 h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   6. QUARTERLY REVIEW TAB (Mockups 3 & 6: Overall KPI Status Donut + Overview Table)
   ============================================================================ */
export function QuarterlyReviewTab({
  isAr,
  periodLabel,
  computed,
}: {
  isAr: boolean;
  periodLabel: string;
  computed: any;
}) {
  const kpiRows = [
    {
      num: 1,
      nameEn: "Pipeline Coverage",
      nameAr: "تغطية خط الأنابيب",
      target: "≥ 4.0×",
      actual: `${computed.coverage}×`,
      variance: `${(computed.coverage - 4).toFixed(2)}×`,
      status: computed.coverage >= 4 ? "on_target" : computed.coverage >= 3 ? "at_risk" : "not_met",
    },
    {
      num: 2,
      nameEn: "H1 / H2 Seasonality Target",
      nameAr: "توزيع الهدف H1 / H2",
      target: fmtMoney(computed.totalTarget),
      actual: fmtMoney(computed.wonValue),
      variance: `${computed.totalTarget > 0 ? Math.round((computed.wonValue / computed.totalTarget) * 100) : 0}%`,
      status:
        computed.totalTarget > 0 && computed.wonValue >= computed.totalTarget * 0.75
          ? "on_target"
          : "in_progress",
    },
    {
      num: 3,
      nameEn: "New Accounts",
      nameAr: "حسابات جديدة",
      target: isAr ? "حسب الخطة" : "Per Plan",
      actual: String(computed.newAccountsCount),
      variance: computed.newAccountsCount > 0 ? `+${computed.newAccountsCount}` : "0",
      status: computed.newAccountsCount > 0 ? "on_target" : "in_progress",
    },
    {
      num: 4,
      nameEn: "Weekly Productivity",
      nameAr: "الإنتاجية الأسبوعية",
      target: isAr ? "أسبوعي" : "Weekly",
      actual: String(computed.weeklyProductivity),
      variance: "7d",
      status: computed.weeklyProductivity >= 5 ? "on_target" : "in_progress",
    },
    {
      num: 5,
      nameEn: "NPI / Horizontal Growth",
      nameAr: "النمو الأفقي (NPI)",
      target: isAr ? "مطلوب" : "Required",
      actual: String(computed.npiCount),
      variance: computed.npiCount > 0 ? `+${computed.npiCount}` : "0",
      status: computed.npiCount > 0 ? "on_target" : "at_risk",
    },
    {
      num: 6,
      nameEn: "Learning & Development",
      nameAr: "التعلم والتطوير",
      target: "100%",
      actual: `${computed.ldRate}%`,
      variance: `${computed.ldRate - 100}%`,
      status: computed.ldRate >= 80 ? "on_target" : computed.ldRate >= 50 ? "in_progress" : "at_risk",
    },
    {
      num: 7,
      nameEn: "CRM & Reporting",
      nameAr: "إدخالات CRM والالتزام",
      target: "≥ 20 / wk",
      actual: `${computed.weeklyCrmInputs} / wk`,
      variance: `${computed.weeklyCrmInputs - 20}`,
      status: computed.weeklyCrmInputs >= 20 ? "on_target" : computed.weeklyCrmInputs >= 12 ? "at_risk" : "not_met",
    },
    {
      num: 8,
      nameEn: "Conversion Rate",
      nameAr: "معدل التحويل",
      target: "≥ 15%",
      actual: `${computed.conversionRate}%`,
      variance: `${(computed.conversionRate - 15).toFixed(1)} pp`,
      status: computed.conversionRate >= 15 ? "on_target" : computed.conversionRate >= 10 ? "at_risk" : "not_met",
    },
  ];

  const onTargetCount = kpiRows.filter((r) => r.status === "on_target").length;
  const inProgressCount = kpiRows.filter((r) => r.status === "in_progress").length;
  const atRiskCount = kpiRows.filter((r) => r.status === "at_risk").length;
  const notMetCount = kpiRows.filter((r) => r.status === "not_met").length;

  const statusDonut = [
    { name: isAr ? "محقق للهدف" : "On Target", value: onTargetCount, color: "#10b981" },
    { name: isAr ? "قيد التنفيذ" : "In Progress", value: inProgressCount, color: "#3b82f6" },
    { name: isAr ? "في خطر" : "At Risk", value: atRiskCount, color: "#f59e0b" },
    { name: isAr ? "غير محقق" : "Not Met", value: notMetCount, color: "#ef4444" },
  ].filter((d) => d.value > 0);

  return (
    <div className="mt-6 space-y-6 animate-in fade-in duration-300">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Overall KPI Status Donut (Mockup 6) */}
        <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
          <h3 className="font-display text-base font-bold text-foreground">
            {isAr ? "الحالة العامة للمؤشرات" : "Overall KPI Status"}
          </h3>
          <p className="text-xs text-muted-foreground">{periodLabel}</p>

          <div className="relative mt-4 h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusDonut}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {statusDonut.map((d, i) => (
                    <Cell key={i} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-2xl font-extrabold text-foreground">8</span>
              <span className="text-[11px] font-semibold text-muted-foreground">KPIs</span>
            </div>
          </div>

          <div className="mt-2 space-y-1.5 text-xs">
            {[
              { label: isAr ? "محقق للهدف" : "On Target", count: onTargetCount, dot: "bg-emerald-500" },
              { label: isAr ? "قيد التنفيذ" : "In Progress", count: inProgressCount, dot: "bg-blue-500" },
              { label: isAr ? "في خطر" : "At Risk", count: atRiskCount, dot: "bg-amber-500" },
              { label: isAr ? "غير محقق" : "Not Met", count: notMetCount, dot: "bg-rose-500" },
            ].map((s) => (
              <div key={s.label} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-medium text-foreground">
                  <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} />
                  {s.label}
                </span>
                <span className="font-mono font-bold text-muted-foreground">
                  {s.count} ({Math.round((s.count / 8) * 100)}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* KPI Status Overview Table (Mockup 3) */}
        <div className="lg:col-span-2 rounded-2xl border border-border/70 bg-card p-6 shadow-sm overflow-x-auto">
          <h3 className="font-display text-base font-bold text-foreground">
            {isAr ? `ملخص حالة مؤشرات الأداء (${periodLabel})` : `KPI Status Overview (${periodLabel})`}
          </h3>
          <table className="mt-4 w-full text-start text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase text-muted-foreground">
                <th className="py-2.5 ps-3 text-start">#</th>
                <th className="py-2.5 px-3 text-start">{isAr ? "المؤشر" : "KPI Category"}</th>
                <th className="py-2.5 px-3 text-end">{isAr ? "المستهدف" : "Target"}</th>
                <th className="py-2.5 px-3 text-end">{isAr ? "الفعلي" : "Actual"}</th>
                <th className="py-2.5 px-3 text-end">{isAr ? "الفرق" : "Variance"}</th>
                <th className="py-2.5 pe-3 text-end">{isAr ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {kpiRows.map((row) => (
                <tr key={row.num} className="hover:bg-secondary/30">
                  <td className="py-3 ps-3 font-mono text-muted-foreground">{row.num}</td>
                  <td className="py-3 px-3 font-bold text-foreground">
                    {isAr ? row.nameAr : row.nameEn}
                  </td>
                  <td className="py-3 px-3 text-end font-mono text-muted-foreground">{row.target}</td>
                  <td className="py-3 px-3 text-end font-mono font-bold text-foreground">{row.actual}</td>
                  <td className="py-3 px-3 text-end font-mono">{row.variance}</td>
                  <td className="py-3 pe-3 text-end">
                    {row.status === "on_target" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600">
                        <CheckCircle2 className="h-3 w-3" />
                        {isAr ? "محقق" : "Met"}
                      </span>
                    )}
                    {row.status === "in_progress" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2.5 py-0.5 text-[10px] font-bold text-blue-600">
                        <Clock className="h-3 w-3" />
                        {isAr ? "قيد التنفيذ" : "In Progress"}
                      </span>
                    )}
                    {row.status === "at_risk" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-600">
                        <AlertTriangle className="h-3 w-3" />
                        {isAr ? "في خطر" : "At Risk"}
                      </span>
                    )}
                    {row.status === "not_met" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-600">
                        <AlertTriangle className="h-3 w-3" />
                        {isAr ? "غير محقق" : "Not Met"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
