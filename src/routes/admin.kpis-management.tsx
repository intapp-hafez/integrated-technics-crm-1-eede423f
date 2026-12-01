import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, useEffect } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { fmtMoney } from "@/lib/mock-data";
import { formatDate } from "@/lib/utils";
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
} from "recharts";
import {
  Target,
  Layers,
  Building2,
  Zap,
  Sparkles,
  GraduationCap,
  Database,
  TrendingUp,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertTriangle,
  Award,
  Users,
  ShieldCheck,
  Clock,
  ArrowRight,
  Search,
  Save,
  Star,
  Calendar,
  MapPin,
  Phone,
  Mail,
} from "lucide-react";

export const Route = createFileRoute("/admin/kpis-management")({
  component: KPIsManagementPage,
  head: () => ({ meta: [{ title: "KPIs Management · INT-CRM" }] }),
});

type PeriodKey = "full_year" | "h1" | "h2" | "q1" | "q2" | "q3" | "q4";
type TabKey = "overview" | "scorecard" | "general" | "director";

interface GeneralEvalRecord {
  behavior: number;
  appearance: number;
  deadlines: number;
  teamwork: number;
  policy: number;
  responsiveness: number;
  initiative: number;
  notes?: string;
}

interface DirectorEvalRecord {
  rating: 1 | 2 | 3 | 4 | 5;
  notes: string;
  updatedAt: string;
}

const EVAL_STORAGE_KEY = "int_crm_kpi_evaluations_v1";

function getPeriodBounds(period: PeriodKey, year: number): { start: Date; end: Date; labelEn: string; labelAr: string } {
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

function getTargetForPeriod(profile: any, period: PeriodKey): number {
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
  if (period === "h1") return (q1 + q2) || annual * 0.5;
  if (period === "h2") return (q3 + q4) || annual * 0.5;
  return annual;
}

function scoreToRating(scorePct: number): 1 | 2 | 3 | 4 | 5 {
  if (scorePct >= 100) return 5;
  if (scorePct >= 90) return 4;
  if (scorePct >= 75) return 3;
  if (scorePct >= 60) return 2;
  return 1;
}

const RATING_META: Record<
  1 | 2 | 3 | 4 | 5,
  { titleEn: string; titleAr: string; range: string; descEn: string; descAr: string; color: string; bg: string; border: string }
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

function KPIsManagementPage() {
  const { lang, dir } = useI18n();
  const { profile: currentProfile } = useAuth();
  const isAr = lang === "ar";
  const currentYear = new Date().getFullYear();

  const [tab, setTab] = useState<TabKey>("overview");
  const [period, setPeriod] = useState<PeriodKey>("full_year");
  const [sectorFilter, setSectorFilter] = useState<string>("all");
  const [employeeFilter, setEmployeeFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEmpId, setSelectedEmpId] = useState<string>("");

  const [evalStore, setEvalStore] = useState<{
    general: Record<string, GeneralEvalRecord>;
    director: Record<string, DirectorEvalRecord>;
  }>({ general: {}, director: {} });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(EVAL_STORAGE_KEY);
      if (raw) setEvalStore(JSON.parse(raw));
    } catch {
      // ignore invalid storage
    }
  }, []);

  const persistEvals = (next: typeof evalStore) => {
    setEvalStore(next);
    try {
      localStorage.setItem(EVAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["admin-kpis-management"],
    queryFn: async () => {
      const [leadsRes, projectsRes, activitiesRes, profilesRes, rolesRes, attendanceRes] =
        await Promise.all([
          supabase
            .from("leads")
            .select("id, title_en, title_ar, value, status, owner_id, project_id, created_at, updated_at"),
          supabase
            .from("projects")
            .select("id, name_en, name_ar, category_en, category_ar, client_id, client_name, budget, offered_value, manager_id, created_at"),
          supabase
            .from("activities")
            .select("id, title_en, title_ar, type, status, approval_status, owner_id, due_date, created_at"),
          supabase
            .from("profiles")
            .select(
              "id, user_id, full_name_en, full_name_ar, title_en, title_ar, department_en, department_ar, avatar_url, active, annual_target, q1_target, q2_target, q3_target, q4_target, target_value, weekly_meetings_target, monthly_activities_target, skills",
            ),
          supabase.from("user_roles").select("user_id, role"),
          supabase
            .from("attendance")
            .select("id, profile_id, date, status")
            .gte("date", `${currentYear}-01-01`),
        ]);

      return {
        leads: leadsRes.data ?? [],
        projects: projectsRes.data ?? [],
        activities: activitiesRes.data ?? [],
        profiles: profilesRes.data ?? [],
        roles: rolesRes.data ?? [],
        attendance: attendanceRes.data ?? [],
      };
    },
    staleTime: 60_000,
  });

  const bounds = useMemo(() => getPeriodBounds(period, currentYear), [period, currentYear]);

  // Non-admin active staff
  const salesStaff = useMemo(() => {
    if (!data) return [];
    const roleMap = new Map<string, string>();
    for (const r of data.roles) roleMap.set(r.user_id, r.role);

    return data.profiles.filter((p) => {
      const role = roleMap.get(p.user_id);
      return p.active !== false && role !== "admin";
    });
  }, [data]);

  useEffect(() => {
    if (!selectedEmpId && salesStaff.length > 0) {
      setSelectedEmpId(salesStaff[0].id);
    }
  }, [salesStaff, selectedEmpId]);

  const sectors = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    for (const p of data.projects) {
      if (p.category_en) set.add(p.category_en);
    }
    return Array.from(set).sort();
  }, [data]);

  const computed = useMemo(() => {
    if (!data) {
      return {
        totalTarget: 0,
        h1Target: 0,
        h2Target: 0,
        h1Pct: 50,
        h2Pct: 50,
        pipelineValue: 0,
        wonValue: 0,
        coverage: 0,
        newAccountsCount: 0,
        weeklyProductivity: 0,
        weeklyCrmInputs: 0,
        crmCompliancePct: 100,
        conversionRate: 0,
        npiCount: 0,
        ldRate: 0,
        qualifiedCount: 0,
        proposalCount: 0,
        wonCount: 0,
        totalLeadsCount: 0,
        sectorRows: [] as any[],
        employeeRows: [] as any[],
        recentActivities: [] as any[],
      };
    }

    const startIso = bounds.start.toISOString();
    const endIso = bounds.end.toISOString();

    const projectById = new Map(data.projects.map((p) => [p.id, p]));

    const filteredProfiles =
      employeeFilter === "all"
        ? salesStaff
        : salesStaff.filter((p) => p.id === employeeFilter);

    const filteredProfileIds = new Set(filteredProfiles.map((p) => p.id));

    const filteredProjects = data.projects.filter((p) => {
      if (sectorFilter !== "all" && p.category_en !== sectorFilter) return false;
      if (employeeFilter !== "all" && p.manager_id && p.manager_id !== employeeFilter) return false;
      return true;
    });

    const filteredLeads = data.leads.filter((l) => {
      if (l.created_at < startIso || l.created_at >= endIso) return false;
      if (employeeFilter !== "all" && l.owner_id !== employeeFilter) return false;
      if (sectorFilter !== "all") {
        const proj = l.project_id ? projectById.get(l.project_id) : null;
        if (!proj || proj.category_en !== sectorFilter) return false;
      }
      return true;
    });

    const filteredActivities = data.activities.filter((a) => {
      if (a.created_at < startIso || a.created_at >= endIso) return false;
      if (employeeFilter !== "all" && a.owner_id !== employeeFilter) return false;
      return true;
    });

    // Targets
    let totalTarget = 0;
    let h1Target = 0;
    let h2Target = 0;
    for (const p of filteredProfiles) {
      totalTarget += getTargetForPeriod(p, period);
      h1Target += getTargetForPeriod(p, "h1");
      h2Target += getTargetForPeriod(p, "h2");
    }
    const hTotal = h1Target + h2Target;
    const h1Pct = hTotal > 0 ? Math.round((h1Target / hTotal) * 100) : 50;
    const h2Pct = hTotal > 0 ? 100 - h1Pct : 50;

    // Pipeline & Won
    const openLeads = filteredLeads.filter((l) => l.status !== "lost");
    const pipelineValue = openLeads.reduce((s, l) => s + Number(l.value || 0), 0);
    const wonLeads = filteredLeads.filter((l) => l.status === "won");
    const wonValue = wonLeads.reduce((s, l) => s + Number(l.value || 0), 0);
    const coverage = totalTarget > 0 ? Number((pipelineValue / totalTarget).toFixed(2)) : 0;

    // Conversion: Qualified/Proposal/Negotiation/Won -> Won
    const qualifiedPool = filteredLeads.filter((l) =>
      ["qualified", "proposal", "negotiation", "won"].includes(l.status),
    );
    const conversionRate =
      qualifiedPool.length > 0
        ? Number(((wonLeads.length / qualifiedPool.length) * 100).toFixed(1))
        : 0;

    // New Accounts in period
    const newAccountsCount = filteredProjects.filter(
      (p) => p.created_at >= startIso && p.created_at < endIso,
    ).length;

    // Weekly Productivity & CRM Inputs (last 7 days)
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
    const recentWeekActivities = data.activities.filter(
      (a) =>
        a.created_at >= sevenDaysAgo &&
        (employeeFilter === "all" || a.owner_id === employeeFilter),
    );
    const customerFacingWeek = recentWeekActivities.filter((a) =>
      ["meeting", "visit"].includes(a.type),
    ).length;
    const recentWeekLeads = data.leads.filter(
      (l) =>
        l.created_at >= sevenDaysAgo &&
        (employeeFilter === "all" || l.owner_id === employeeFilter),
    ).length;
    const weeklyCrmInputs = recentWeekActivities.length + recentWeekLeads;
    const completedOrApproved = filteredActivities.filter(
      (a) => a.status === "completed" || a.approval_status === "approved",
    ).length;
    const crmCompliancePct =
      filteredActivities.length > 0
        ? Math.round((completedOrApproved / filteredActivities.length) * 100)
        : 100;

    // NPI / Horizontal Growth: leads linked to existing projects created before period start
    const npiCount = filteredLeads.filter((l) => {
      if (!l.project_id) return false;
      const proj = projectById.get(l.project_id);
      return proj && proj.created_at < startIso;
    }).length;

    // L&D: percentage of staff with >= 1 skill/certification recorded
    const staffWithSkills = filteredProfiles.filter(
      (p) => Array.isArray(p.skills) && p.skills.length > 0,
    ).length;
    const ldRate =
      filteredProfiles.length > 0
        ? Math.round((staffWithSkills / filteredProfiles.length) * 100)
        : 0;

    // Sector Performance
    const sectorMap = new Map<
      string,
      { sector: string; target: number; pipeline: number; won: number; newAccounts: number; qualified: number; wonCount: number }
    >();

    for (const sName of sectors) {
      sectorMap.set(sName, {
        sector: sName,
        target: 0,
        pipeline: 0,
        won: 0,
        newAccounts: 0,
        qualified: 0,
        wonCount: 0,
      });
    }

    for (const p of filteredProjects) {
      const sName = p.category_en || "General";
      if (!sectorMap.has(sName)) {
        sectorMap.set(sName, {
          sector: sName,
          target: 0,
          pipeline: 0,
          won: 0,
          newAccounts: 0,
          qualified: 0,
          wonCount: 0,
        });
      }
      const row = sectorMap.get(sName)!;
      if (p.created_at >= startIso && p.created_at < endIso) row.newAccounts += 1;
      row.target += Number(p.budget || p.offered_value || 0);
    }

    for (const l of filteredLeads) {
      const proj = l.project_id ? projectById.get(l.project_id) : null;
      const sName = proj?.category_en || "General";
      if (!sectorMap.has(sName)) {
        sectorMap.set(sName, {
          sector: sName,
          target: 0,
          pipeline: 0,
          won: 0,
          newAccounts: 0,
          qualified: 0,
          wonCount: 0,
        });
      }
      const row = sectorMap.get(sName)!;
      if (l.status !== "lost") row.pipeline += Number(l.value || 0);
      if (l.status === "won") {
        row.won += Number(l.value || 0);
        row.wonCount += 1;
      }
      if (["qualified", "proposal", "negotiation", "won"].includes(l.status)) {
        row.qualified += 1;
      }
    }

    const sectorRows = Array.from(sectorMap.values())
      .filter((r) => r.pipeline > 0 || r.target > 0 || r.newAccounts > 0)
      .map((r) => {
        const cov = r.target > 0 ? Number((r.pipeline / r.target).toFixed(2)) : r.pipeline > 0 ? 4 : 0;
        const conv = r.qualified > 0 ? Number(((r.wonCount / r.qualified) * 100).toFixed(1)) : 0;
        return { ...r, coverage: cov, conversion: conv };
      })
      .sort((a, b) => b.pipeline - a.pipeline);

    // Employee Scorecard Rows
    const employeeRows = salesStaff
      .filter((p) => filteredProfileIds.has(p.id) || employeeFilter === "all")
      .map((emp) => {
        const empTarget = getTargetForPeriod(emp, period);
        const empLeads = data.leads.filter(
          (l) => l.owner_id === emp.id && l.created_at >= startIso && l.created_at < endIso,
        );
        const empPipeline = empLeads
          .filter((l) => l.status !== "lost")
          .reduce((s, l) => s + Number(l.value || 0), 0);
        const empWon = empLeads
          .filter((l) => l.status === "won")
          .reduce((s, l) => s + Number(l.value || 0), 0);
        const empWonCount = empLeads.filter((l) => l.status === "won").length;
        const empQualCount = empLeads.filter((l) =>
          ["qualified", "proposal", "negotiation", "won"].includes(l.status),
        ).length;
        const empConv =
          empQualCount > 0 ? Number(((empWonCount / empQualCount) * 100).toFixed(1)) : 0;
        const empCov = empTarget > 0 ? Number((empPipeline / empTarget).toFixed(2)) : 0;

        const empWeekActs = data.activities.filter(
          (a) => a.owner_id === emp.id && a.created_at >= sevenDaysAgo,
        );
        const empWeekLeads = data.leads.filter(
          (l) => l.owner_id === emp.id && l.created_at >= sevenDaysAgo,
        );
        const empCrmInputs = empWeekActs.length + empWeekLeads.length;
        const empCustFacing = empWeekActs.filter((a) => ["meeting", "visit"].includes(a.type)).length;

        const empAtt = data.attendance.filter((at) => at.profile_id === emp.id);
        const presentAtt = empAtt.filter((at) => at.status === "present").length;
        const attendanceRate =
          empAtt.length > 0 ? Math.round((presentAtt / empAtt.length) * 100) : 100;

        // Weighted composite score (0 - 110)
        const covScore = empTarget > 0 ? Math.min((empCov / 4) * 100, 110) : empPipeline > 0 ? 100 : 0;
        const convScore = Math.min((empConv / 15) * 100, 110);
        const crmScore = Math.min((empCrmInputs / 20) * 100, 110);
        const overallScore = Math.round(
          covScore * 0.35 + convScore * 0.25 + crmScore * 0.2 + attendanceRate * 0.2,
        );

        const dirEval = evalStore.director[`${emp.id}_${period}`];
        const rating = dirEval?.rating || scoreToRating(overallScore);

        return {
          emp,
          target: empTarget,
          pipeline: empPipeline,
          won: empWon,
          coverage: empCov,
          conversion: empConv,
          crmInputs: empCrmInputs,
          customerFacing: empCustFacing,
          attendanceRate,
          overallScore,
          rating,
        };
      })
      .sort((a, b) => b.overallScore - a.overallScore);

    const recentActivities = [...filteredActivities]
      .sort((a, b) => (b.created_at > a.created_at ? 1 : -1))
      .slice(0, 6);

    return {
      totalTarget,
      h1Target,
      h2Target,
      h1Pct,
      h2Pct,
      pipelineValue,
      wonValue,
      coverage,
      newAccountsCount,
      weeklyProductivity: customerFacingWeek,
      weeklyCrmInputs,
      crmCompliancePct,
      conversionRate,
      npiCount,
      ldRate,
      qualifiedCount: qualifiedPool.length,
      proposalCount: filteredLeads.filter((l) => ["proposal", "negotiation", "won"].includes(l.status)).length,
      wonCount: wonLeads.length,
      totalLeadsCount: filteredLeads.length,
      sectorRows,
      employeeRows,
      recentActivities,
    };
  }, [data, bounds, period, sectorFilter, employeeFilter, salesStaff, sectors, evalStore]);

  const pipelineChartData = useMemo(() => {
    return [
      {
        name: isAr ? "المستهدف" : "Assigned Target",
        value: computed.totalTarget,
        fill: "#f97316",
      },
      {
        name: isAr ? "قيمة الفرص" : "Pipeline Value",
        value: computed.pipelineValue,
        fill: "#0ea5e9",
      },
      {
        name: isAr ? "المبيعات المغلقة" : "Won Orders",
        value: computed.wonValue,
        fill: "#10b981",
      },
    ];
  }, [computed, isAr]);

  const handleExportCsv = () => {
    const headers = [
      "Employee",
      "Department",
      "Target",
      "Pipeline",
      "Coverage",
      "Won Revenue",
      "Conversion %",
      "Weekly CRM Inputs",
      "Attendance %",
      "Score %",
      "Rating (1-5)",
    ];
    const rows = computed.employeeRows.map((r) => [
      `"${r.emp.full_name_en}"`,
      `"${r.emp.department_en || ""}"`,
      r.target,
      r.pipeline,
      `${r.coverage}x`,
      r.won,
      `${r.conversion}%`,
      r.crmInputs,
      `${r.attendanceRate}%`,
      `${r.overallScore}%`,
      `${r.rating}/5`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kpis-management-${period}-${currentYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(isAr ? "تم تصدير تقرير المؤشرات" : "KPIs scorecard exported");
  };

  const selectedEmployeeRow = useMemo(() => {
    return (
      computed.employeeRows.find((r) => r.emp.id === selectedEmpId) ||
      computed.employeeRows[0] ||
      null
    );
  }, [computed.employeeRows, selectedEmpId]);

  const currentGeneralKey = `${selectedEmpId}_${period}`;
  const currentGeneral: GeneralEvalRecord = evalStore.general[currentGeneralKey] || {
    behavior: 95,
    appearance: 95,
    deadlines: 90,
    teamwork: 92,
    policy: 100,
    responsiveness: 90,
    initiative: 90,
    notes: "",
  };

  const currentDirector: DirectorEvalRecord = evalStore.director[currentGeneralKey] || {
    rating: selectedEmployeeRow?.rating || 3,
    notes: "",
    updatedAt: new Date().toISOString(),
  };

  const user = {
    name: isAr && currentProfile?.full_name_ar ? currentProfile.full_name_ar : currentProfile?.full_name_en || "Admin",
    role: isAr ? "مدير المبيعات / النظام" : "Sales Director / Admin",
    initials: (currentProfile?.full_name_en || "AD")
      .split(" ")
      .map((s) => s[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
  };

  const filteredScorecardRows = useMemo(() => {
    if (!searchQuery.trim()) return computed.employeeRows;
    const q = searchQuery.toLowerCase();
    return computed.employeeRows.filter(
      (r) =>
        r.emp.full_name_en.toLowerCase().includes(q) ||
        (r.emp.full_name_ar || "").toLowerCase().includes(q) ||
        (r.emp.department_en || "").toLowerCase().includes(q),
    );
  }, [computed.employeeRows, searchQuery]);

  const actIconMap: Record<string, typeof Phone> = {
    call: Phone,
    meeting: Calendar,
    visit: MapPin,
    email: Mail,
  };

  return (
    <AppShell panel="admin" user={user} pageTitle={isAr ? "إدارة مؤشرات الأداء" : "KPIs Management"}>
      {/* Header & Global Filters */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">
                {isAr ? "إدارة مؤشرات الأداء" : "KPIs Management"}
              </h1>
              <p className="text-xs text-muted-foreground">
                {isAr
                  ? "بطاقة الأداء المتوازن لصحة خط الأنابيب، واكتساب العملاء، والتنفيذ، والتحويل"
                  : "Balanced scorecard for pipeline health, customer acquisition, execution, and conversion"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodKey)}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
          >
            <option value="full_year">{isAr ? `السنة الكاملة ${currentYear}` : `Full Year ${currentYear}`}</option>
            <option value="h1">{isAr ? `النصف الأول (H1 ${currentYear})` : `H1 (Jan–Jun ${currentYear})`}</option>
            <option value="h2">{isAr ? `النصف الثاني (H2 ${currentYear})` : `H2 (Jul–Dec ${currentYear})`}</option>
            <option value="q1">Q1 {currentYear}</option>
            <option value="q2">Q2 {currentYear}</option>
            <option value="q3">Q3 {currentYear}</option>
            <option value="q4">Q4 {currentYear}</option>
          </select>

          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
          >
            <option value="all">{isAr ? "كل القطاعات" : "All Sectors"}</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
          >
            <option value="all">{isAr ? "كل الموظفين" : "All Employees"}</option>
            {salesStaff.map((p) => (
              <option key={p.id} value={p.id}>
                {isAr && p.full_name_ar ? p.full_name_ar : p.full_name_en}
              </option>
            ))}
          </select>

          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-secondary"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            {isAr ? "تحديث" : "Refresh"}
          </button>

          <button
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 text-xs font-bold text-white shadow-sm shadow-orange-500/25 transition-all hover:opacity-95"
          >
            <Download className="h-3.5 w-3.5" />
            {isAr ? "تصدير CSV" : "Export CSV"}
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-secondary/70 p-1">
          {(
            [
              { key: "overview", en: "KPI Scorecard", ar: "لوحة المؤشرات", icon: Target },
              { key: "scorecard", en: "Employee Scorecard", ar: "بطاقة أداء الموظفين", icon: Users },
              { key: "general", en: "General Performance", ar: "الأداء العام والسلوك", icon: ShieldCheck },
              { key: "director", en: "Director Evaluation", ar: "تقييم مدير المبيعات", icon: Award },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                  active
                    ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {isAr ? item.ar : item.en}
              </button>
            );
          })}
        </div>

        <Link
          to="/admin/kpis"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 hover:underline dark:text-orange-400"
        >
          {isAr ? "إعداد أوزان المؤشرات ←" : "Configure KPI Weights →"}
        </Link>
      </div>

      {isLoading ? (
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-secondary/70" />
          ))}
        </div>
      ) : (
        <>
          {/* TAB 1: SCORECARD OVERVIEW */}
          {tab === "overview" && (
            <div className="mt-6 space-y-6 animate-in fade-in duration-300">
              {/* 8 Core Sales Performance KPI Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                  label={isAr ? "تغطية خط الأنابيب" : "Pipeline Coverage"}
                  value={`${computed.coverage}×`}
                  icon={Layers}
                  watermark={Layers}
                  accent="primary"
                  subText={
                    <span className="inline-flex items-center gap-1.5">
                      {computed.coverage >= 4 ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-white" />
                      )}
                      {isAr ? "الحد الأدنى ≥ 4× مقابل المستهدف" : "Min. 4× (Pipeline value vs. target)"}
                    </span>
                  }
                />

                <KpiCard
                  label={isAr ? "توزيع الهدف H1 / H2" : "H1 / H2 Target"}
                  value={`H1: ${computed.h1Pct}% | H2: ${computed.h2Pct}%`}
                  icon={Target}
                  watermark={Target}
                  accent="info"
                  subText={
                    isAr
                      ? `الإجمالي السنوي: ${fmtMoney(computed.h1Target + computed.h2Target)}`
                      : `Allocated by seasonality · Total ${fmtMoney(computed.h1Target + computed.h2Target)}`
                  }
                />

                <KpiCard
                  label={isAr ? "حسابات جديدة" : "New Accounts"}
                  value={String(computed.newAccountsCount)}
                  icon={Building2}
                  watermark={Building2}
                  accent="success"
                  subText={
                    isAr
                      ? `الحسابات والمشاريع المضافة (${bounds.labelAr})`
                      : `Accounts added in ${bounds.labelEn}`
                  }
                />

                <KpiCard
                  label={isAr ? "الإنتاجية الأسبوعية" : "Weekly Productivity"}
                  value={String(computed.weeklyProductivity)}
                  icon={Zap}
                  watermark={Zap}
                  accent="warning"
                  subText={
                    isAr
                      ? "الاجتماعات الفعالة والزيارات الميدانية (آخر 7 أيام)"
                      : "Effective meetings & site visits (last 7d)"
                  }
                />

                <KpiCard
                  label={isAr ? "النمو الأفقي والمنتجات الجديدة (NPI)" : "NPI / Horizontal Growth"}
                  value={String(computed.npiCount)}
                  icon={Sparkles}
                  watermark={Sparkles}
                  accent="purple"
                  subText={
                    isAr
                      ? "حلول جديدة لعملاء حاليين في الفترة"
                      : "New solutions pitched to existing clients"
                  }
                />

                <KpiCard
                  label={isAr ? "التعلم والتطوير" : "Learning & Development"}
                  value={`${computed.ldRate}%`}
                  icon={GraduationCap}
                  watermark={GraduationCap}
                  accent="success"
                  subText={
                    isAr
                      ? "المعرفة بالمنتج والشهادات ومهارات الفريق"
                      : "Product knowledge, certifications & skills"
                  }
                />

                <KpiCard
                  label={isAr ? "إدخالات CRM والالتزام" : "CRM & Reporting"}
                  value={`${computed.weeklyCrmInputs} / wk`}
                  icon={Database}
                  watermark={Database}
                  accent="info"
                  subText={
                    isAr
                      ? `الهدف ≥ 20/أسبوع · الالتزام ${computed.crmCompliancePct}%`
                      : `Min. 20/week · ${computed.crmCompliancePct}% completion compliance`
                  }
                />

                <KpiCard
                  label={isAr ? "معدل التحويل" : "Conversion Rate"}
                  value={`${computed.conversionRate}%`}
                  icon={TrendingUp}
                  watermark={TrendingUp}
                  accent={computed.conversionRate >= 15 ? "primary" : "danger"}
                  subText={
                    isAr
                      ? "الحد الأدنى ≥ 15% (فرصة مؤهلة ← أمر بيع)"
                      : "Min. 15% (Qualified / Quote → Won Order)"
                  }
                />
              </div>

              {/* Pipeline vs Target + Sales Pipeline Funnel */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="lg:col-span-2 rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-foreground">
                        {isAr ? "خط الأنابيب مقابل المستهدف" : "Pipeline vs. Assigned Target"}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {bounds.labelEn} ·{" "}
                        {isAr ? "نسبة التغطية الحالية:" : "Current Coverage:"}{" "}
                        <span className="font-mono font-bold text-orange-600 dark:text-orange-400">
                          {computed.coverage}×
                        </span>
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                        computed.coverage >= 4
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {computed.coverage >= 4 ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {isAr ? "فوق الحد الأدنى (≥ 4×)" : "Above Minimum (≥ 4×)"}
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {isAr ? "أقل من 4× المطلوب" : "Below 4× Minimum"}
                        </>
                      )}
                    </span>
                  </div>

                  <div className="mt-5 h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={pipelineChartData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                        <XAxis
                          dataKey="name"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                          tickFormatter={(val) => {
                            if (val === 0) return "0";
                            if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
                            return `$${(val / 1_000).toFixed(0)}k`;
                          }}
                        />
                        <Tooltip
                          formatter={(val: any) => [fmtMoney(Number(val)), isAr ? "القيمة" : "Value"]}
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid hsl(var(--border))",
                            backgroundColor: "hsl(var(--background))",
                          }}
                        />
                        <Bar dataKey="value" radius={[10, 10, 0, 0]} maxBarSize={72}>
                          {pipelineChartData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Sales Pipeline Funnel */}
                <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                  <h3 className="font-display text-base font-bold text-foreground">
                    {isAr ? "مسار تحويل المبيعات" : "Sales Pipeline Funnel"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr ? "تدفق الفرص ومعدل التحويل (الهدف ≥ 15%)" : "Opportunity flow & conversion (Target ≥ 15%)"}
                  </p>

                  <div className="mt-5 space-y-3">
                    {[
                      {
                        label: isAr ? "إجمالي العملاء المحتملين" : "Total Leads",
                        count: computed.totalLeadsCount,
                        color: "from-sky-500 to-blue-600",
                        pct: 100,
                      },
                      {
                        label: isAr ? "فرص مؤهلة" : "Qualified Opportunities",
                        count: computed.qualifiedCount,
                        color: "from-indigo-500 to-violet-600",
                        pct:
                          computed.totalLeadsCount > 0
                            ? Math.round((computed.qualifiedCount / computed.totalLeadsCount) * 100)
                            : 0,
                      },
                      {
                        label: isAr ? "عروض أسعار / تفاوض" : "Proposals & Negotiation",
                        count: computed.proposalCount,
                        color: "from-amber-500 to-orange-500",
                        pct:
                          computed.totalLeadsCount > 0
                            ? Math.round((computed.proposalCount / computed.totalLeadsCount) * 100)
                            : 0,
                      },
                      {
                        label: isAr ? "أوامر بيع مغلقة (فوز)" : "Won Sales Orders",
                        count: computed.wonCount,
                        color: "from-emerald-500 to-green-600",
                        pct:
                          computed.totalLeadsCount > 0
                            ? Math.round((computed.wonCount / computed.totalLeadsCount) * 100)
                            : 0,
                      },
                    ].map((stage) => (
                      <div key={stage.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-foreground">{stage.label}</span>
                          <span className="font-mono text-muted-foreground">
                            {stage.count} ({stage.pct}%)
                          </span>
                        </div>
                        <div className="h-3 w-full overflow-hidden rounded-full bg-secondary">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${stage.color} transition-all duration-500`}
                            style={{ width: `${Math.max(stage.pct, stage.count > 0 ? 8 : 0)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 flex items-center justify-between rounded-xl border border-border/70 bg-secondary/40 px-3.5 py-2.5">
                    <span className="text-xs font-semibold text-muted-foreground">
                      {isAr ? "التحويل (مؤهل ← فوز)" : "Conversion (Qualified → Won)"}
                    </span>
                    <span
                      className={`font-mono text-sm font-extrabold ${
                        computed.conversionRate >= 15
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {computed.conversionRate}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Healthy Pipeline Rhythm Strip */}
              <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-foreground">
                    {isAr ? "إيقاع خط الأنابيب الصحي" : "Healthy Pipeline Rhythm"}
                  </h3>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {isAr ? "نموذج تشغيل المبيعات" : "Integrated Technics Sales Operating Model"}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                  {[
                    {
                      step: isAr ? "المستهدف" : "TARGET",
                      sub: isAr ? "الهدف السنوي حسب القطاع" : "Annual target by sector",
                      color: "bg-sky-500/10 text-sky-600 border-sky-500/25",
                    },
                    {
                      step: "4×",
                      sub: isAr ? "الحد الأدنى لتغطية الفرص" : "Pipeline coverage minimum",
                      color: "bg-orange-500/10 text-orange-600 border-orange-500/25",
                    },
                    {
                      step: isAr ? "النشاط" : "ACTIVITY",
                      sub: isAr ? "اجتماعات العملاء وأنشطة ERP" : "Customer meetings + ERP activities",
                      color: "bg-teal-500/10 text-teal-600 border-teal-500/25",
                    },
                    {
                      step: "NPI",
                      sub: isAr ? "البيع المتقاطع والحلول الجديدة" : "Cross-sell + new solutions",
                      color: "bg-purple-500/10 text-purple-600 border-purple-500/25",
                    },
                    {
                      step: isAr ? "أمر البيع" : "ORDER",
                      sub: isAr ? "التحويل إلى أمر بيع فعلي" : "Conversion to sales order",
                      color: "bg-emerald-500/10 text-emerald-600 border-emerald-500/25",
                    },
                  ].map((item, idx) => (
                    <div key={item.step} className="relative flex items-center gap-2">
                      <div className={`flex-1 rounded-xl border p-3 ${item.color}`}>
                        <div className="font-display text-sm font-extrabold">{item.step}</div>
                        <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                          {item.sub}
                        </div>
                      </div>
                      {idx < 4 && (
                        <ArrowRight className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block rtl:rotate-180" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Sector Performance + Recent Activities */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="lg:col-span-2 rounded-2xl border border-border/70 bg-card p-6 shadow-sm overflow-x-auto">
                  <h3 className="font-display text-base font-bold text-foreground">
                    {isAr ? "الأداء حسب القطاع" : "Performance by Sector"}
                  </h3>
                  <table className="mt-4 w-full text-start text-xs">
                    <thead>
                      <tr className="border-b border-border text-[11px] font-bold uppercase text-muted-foreground">
                        <th className="py-2.5 pe-3 text-start">{isAr ? "القطاع" : "Sector"}</th>
                        <th className="py-2.5 px-3 text-end">{isAr ? "المستهدف" : "Target"}</th>
                        <th className="py-2.5 px-3 text-end">{isAr ? "خط الأنابيب" : "Pipeline"}</th>
                        <th className="py-2.5 px-3 text-end">{isAr ? "التغطية" : "Coverage"}</th>
                        <th className="py-2.5 px-3 text-end">{isAr ? "التحويل" : "Conversion"}</th>
                        <th className="py-2.5 ps-3 text-end">{isAr ? "الحالة" : "Status"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {computed.sectorRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-muted-foreground">
                            {isAr ? "لا توجد بيانات قطاعات للفترة المحددة" : "No sector data for selected period"}
                          </td>
                        </tr>
                      ) : (
                        computed.sectorRows.map((row) => (
                          <tr key={row.sector} className="hover:bg-secondary/40">
                            <td className="py-3 pe-3 font-semibold text-foreground">{row.sector}</td>
                            <td className="py-3 px-3 text-end font-mono">{fmtMoney(row.target)}</td>
                            <td className="py-3 px-3 text-end font-mono">{fmtMoney(row.pipeline)}</td>
                            <td
                              className={`py-3 px-3 text-end font-mono font-bold ${
                                row.coverage >= 4 ? "text-emerald-600" : "text-amber-600"
                              }`}
                            >
                              {row.coverage}×
                            </td>
                            <td className="py-3 px-3 text-end font-mono">{row.conversion}%</td>
                            <td className="py-3 ps-3 text-end">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  row.coverage >= 4
                                    ? "bg-emerald-500/15 text-emerald-600"
                                    : "bg-amber-500/15 text-amber-600"
                                }`}
                              >
                                {row.coverage >= 4
                                  ? isAr
                                    ? "على المسار"
                                    : "On Track"
                                  : isAr
                                    ? "يحتاج متابعة"
                                    : "At Risk"}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Recent Activities */}
                <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-foreground">
                      {isAr ? "أحدث الأنشطة البيعية" : "Recent Sales Activities"}
                    </h3>
                    <Link
                      to="/admin/activities"
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      {isAr ? "عرض الكل" : "View All"}
                    </Link>
                  </div>
                  <div className="mt-4 space-y-3">
                    {computed.recentActivities.length === 0 ? (
                      <p className="py-8 text-center text-xs text-muted-foreground">
                        {isAr ? "لا توجد أنشطة حديثة" : "No recent activities"}
                      </p>
                    ) : (
                      computed.recentActivities.map((act) => {
                        const Icon = actIconMap[act.type] || Calendar;
                        return (
                          <div
                            key={act.id}
                            className="flex items-start gap-3 rounded-xl border border-border/60 bg-secondary/25 p-3"
                          >
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500/10 text-orange-600">
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-foreground">
                                {isAr && act.title_ar ? act.title_ar : act.title_en}
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {formatDate(act.due_date || act.created_at)} · {act.type}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: EMPLOYEE SCORECARD */}
          {tab === "scorecard" && (
            <div className="mt-6 space-y-4 animate-in fade-in duration-300">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-sm">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isAr ? "بحث باسم الموظف أو القسم..." : "Search employee or department..."}
                    className="h-9 w-full rounded-xl border border-border bg-card ps-9 pe-3 text-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
                  />
                </div>
                <span className="text-xs text-muted-foreground">
                  {filteredScorecardRows.length} {isAr ? "موظف" : "employees"}
                </span>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-border/70 bg-card shadow-sm">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase text-muted-foreground">
                      <th className="py-3 ps-4 pe-3 text-start">{isAr ? "الموظف" : "Employee"}</th>
                      <th className="py-3 px-3 text-end">{isAr ? "المستهدف" : "Target"}</th>
                      <th className="py-3 px-3 text-end">{isAr ? "خط الأنابيب" : "Pipeline"}</th>
                      <th className="py-3 px-3 text-end">{isAr ? "التغطية (≥4×)" : "Coverage"}</th>
                      <th className="py-3 px-3 text-end">{isAr ? "المبيعات المغلقة" : "Won"}</th>
                      <th className="py-3 px-3 text-end">{isAr ? "التحويل (≥15%)" : "Conv."}</th>
                      <th className="py-3 px-3 text-end">{isAr ? "إدخالات CRM/أسبوع" : "CRM / wk"}</th>
                      <th className="py-3 px-3 text-end">{isAr ? "الحضور" : "Attend."}</th>
                      <th className="py-3 px-3 text-end">{isAr ? "النتيجة" : "Score"}</th>
                      <th className="py-3 ps-3 pe-4 text-end">{isAr ? "التقييم" : "Rating"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {filteredScorecardRows.map((row) => {
                      const rMeta = RATING_META[row.rating];
                      return (
                        <tr key={row.emp.id} className="hover:bg-secondary/30">
                          <td className="py-3 ps-4 pe-3">
                            <div className="font-bold text-foreground">
                              {isAr && row.emp.full_name_ar ? row.emp.full_name_ar : row.emp.full_name_en}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {isAr && row.emp.department_ar ? row.emp.department_ar : row.emp.department_en || "Sales"}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-end font-mono">{fmtMoney(row.target)}</td>
                          <td className="py-3 px-3 text-end font-mono">{fmtMoney(row.pipeline)}</td>
                          <td
                            className={`py-3 px-3 text-end font-mono font-bold ${
                              row.coverage >= 4 ? "text-emerald-600" : "text-amber-600"
                            }`}
                          >
                            {row.coverage}×
                          </td>
                          <td className="py-3 px-3 text-end font-mono font-semibold text-emerald-600">
                            {fmtMoney(row.won)}
                          </td>
                          <td
                            className={`py-3 px-3 text-end font-mono font-bold ${
                              row.conversion >= 15 ? "text-emerald-600" : "text-rose-600"
                            }`}
                          >
                            {row.conversion}%
                          </td>
                          <td
                            className={`py-3 px-3 text-end font-mono font-bold ${
                              row.crmInputs >= 20 ? "text-emerald-600" : "text-amber-600"
                            }`}
                          >
                            {row.crmInputs}
                          </td>
                          <td className="py-3 px-3 text-end font-mono">{row.attendanceRate}%</td>
                          <td className="py-3 px-3 text-end font-mono font-extrabold">
                            {row.overallScore}%
                          </td>
                          <td className="py-3 ps-3 pe-4 text-end">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${rMeta.bg} ${rMeta.color} ${rMeta.border}`}
                            >
                              {row.rating}/5 · {isAr ? rMeta.titleAr : rMeta.titleEn}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: GENERAL PERFORMANCE & CONDUCT */}
          {tab === "general" && (
            <div className="mt-6 space-y-5 animate-in fade-in duration-300">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
                <div>
                  <h3 className="font-display text-base font-bold text-foreground">
                    {isAr ? "مؤشرات الأداء العام والسلوك المهني" : "General Performance KPIs (Evaluated by Sector Manager)"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr
                      ? "تقييم شهري ومراجعة ربع سنوية لمعايير الانضباط والاحترافية"
                      : "Monthly Sector Manager scoring & quarterly review across 8 conduct standards"}
                  </p>
                </div>

                <select
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold"
                >
                  {salesStaff.map((p) => (
                    <option key={p.id} value={p.id}>
                      {isAr && p.full_name_ar ? p.full_name_ar : p.full_name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {/* Auto Attendance Card */}
                <div className="rounded-2xl border border-sky-500/30 bg-card p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="rounded-lg bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-600">
                      ≥ 95% {isAr ? "في الموعد" : "on time"}
                    </span>
                    <Clock className="h-4 w-4 text-sky-500" />
                  </div>
                  <h4 className="mt-3 text-xs font-extrabold uppercase tracking-wide text-foreground">
                    {isAr ? "الحضور والالتزام بالوقت" : "Attendance & Punctuality"}
                  </h4>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {isAr ? "محسوب تلقائياً من سجل الحضور" : "Auto-calculated from attendance records"}
                  </p>
                  <div className="mt-3 font-display text-2xl font-extrabold text-sky-600">
                    {selectedEmployeeRow?.attendanceRate ?? 100}%
                  </div>
                </div>

                {(
                  [
                    {
                      field: "behavior",
                      badge: isAr ? "دائماً" : "Always",
                      titleEn: "Behavior & Professionalism",
                      titleAr: "السلوك والاحترافية",
                      descEn: "Respectful, ethical conduct with clients & team",
                      descAr: "التعامل الأخلاقي والمهني مع العملاء والزملاء",
                    },
                    {
                      field: "appearance",
                      badge: isAr ? "يومياً" : "Daily",
                      titleEn: "Appearance",
                      titleAr: "المظهر العام",
                      descEn: "Professional dress code internally & at client sites",
                      descAr: "الالتزام بالزي المهني داخل الشركة وفي المواقع",
                    },
                    {
                      field: "deadlines",
                      badge: "100%",
                      titleEn: "Meeting Deadlines",
                      titleAr: "الالتزام بالمواعيد النهائية",
                      descEn: "Reports, quotations & follow-ups delivered on time",
                      descAr: "تسليم التقارير والعروض والمتابعات في موعدها",
                    },
                    {
                      field: "teamwork",
                      badge: isAr ? "نشط" : "Active",
                      titleEn: "Teamwork & Communication",
                      titleAr: "العمل الجماعي والتواصل",
                      descEn: "Timely responses & support across sales/tech/ops",
                      descAr: "الاستجابة السريعة والدعم بين الفرق",
                    },
                    {
                      field: "policy",
                      badge: isAr ? "كامل" : "Full",
                      titleEn: "Policy Compliance",
                      titleAr: "الامتثال للسياسات",
                      descEn: "Company policies, HSE rules, expense & approvals",
                      descAr: "سياسات الشركة والسلامة وإجراءات الموافقة",
                    },
                    {
                      field: "responsiveness",
                      badge: "≤ 24h",
                      titleEn: "Customer Responsiveness",
                      titleAr: "سرعة الاستجابة للعملاء",
                      descEn: "Acknowledge customer requests within 1 working day",
                      descAr: "الرد على طلبات العملاء خلال يوم عمل واحد",
                    },
                    {
                      field: "initiative",
                      badge: isAr ? "استباقي" : "Proactive",
                      titleEn: "Initiative & Ownership",
                      titleAr: "المبادرة وتحمل المسؤولية",
                      descEn: "Takes ownership of client issues through resolution",
                      descAr: "تبني مشاكل العملاء ومتابعتها حتى الحل",
                    },
                  ] as const
                ).map((item) => {
                  const val = currentGeneral[item.field];
                  return (
                    <div key={item.field} className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="rounded-lg bg-orange-500/10 px-2.5 py-1 text-[11px] font-bold text-orange-600">
                          {item.badge}
                        </span>
                        <span className="font-mono text-sm font-extrabold text-foreground">{val}%</span>
                      </div>
                      <h4 className="mt-3 text-xs font-extrabold uppercase tracking-wide text-foreground">
                        {isAr ? item.titleAr : item.titleEn}
                      </h4>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {isAr ? item.descAr : item.descEn}
                      </p>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={val}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value);
                          persistEvals({
                            ...evalStore,
                            general: {
                              ...evalStore.general,
                              [currentGeneralKey]: { ...currentGeneral, [item.field]: nextVal },
                            },
                          });
                        }}
                        className="mt-3 w-full accent-orange-500"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end">
                <button
                  onClick={() => toast.success(isAr ? "تم حفظ تقييم الأداء العام" : "General performance evaluation saved")}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm"
                >
                  <Save className="h-4 w-4" />
                  {isAr ? "حفظ التقييم" : "Save Evaluation"}
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: DIRECTOR EVALUATION */}
          {tab === "director" && (
            <div className="mt-6 space-y-6 animate-in fade-in duration-300">
              {/* 5-Tier Scale Reference */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                {([1, 2, 3, 4, 5] as const).map((level) => {
                  const meta = RATING_META[level];
                  const isSelected = currentDirector.rating === level;
                  return (
                    <button
                      key={level}
                      onClick={() =>
                        persistEvals({
                          ...evalStore,
                          director: {
                            ...evalStore.director,
                            [currentGeneralKey]: {
                              ...currentDirector,
                              rating: level,
                              updatedAt: new Date().toISOString(),
                            },
                          },
                        })
                      }
                      className={`rounded-2xl border p-4 text-start transition-all ${
                        isSelected
                          ? `${meta.bg} ${meta.border} ring-2 ring-orange-500/40 shadow-md`
                          : "border-border/70 bg-card hover:bg-secondary/40"
                      }`}
                    >
                      <div className={`font-display text-2xl font-extrabold ${meta.color}`}>
                        {level} <span className="text-sm font-semibold text-muted-foreground">/ 5</span>
                      </div>
                      <div className="mt-1 text-xs font-bold text-foreground">
                        {isAr ? meta.titleAr : meta.titleEn}
                      </div>
                      <div className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.bg} ${meta.color}`}>
                        {meta.range}
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                        {isAr ? meta.descAr : meta.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Employee Director Review Form */}
              <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-4">
                  <div>
                    <h3 className="font-display text-base font-bold text-foreground">
                      {isAr ? "اعتماد التقييم النهائي لمدير المبيعات" : "Sales Director Final Evaluation"}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {isAr
                        ? "يجمع بين نتائج المبيعات، ومؤشرات الأداء العام، والعمل الجماعي، والتقدير القيادي"
                        : "Combines Sales Performance, General KPIs, Teamwork & Leadership, and Director Assessment"}
                    </p>
                  </div>

                  <select
                    value={selectedEmpId}
                    onChange={(e) => setSelectedEmpId(e.target.value)}
                    className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold"
                  >
                    {salesStaff.map((p) => (
                      <option key={p.id} value={p.id}>
                        {isAr && p.full_name_ar ? p.full_name_ar : p.full_name_en}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedEmployeeRow && (
                  <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-4">
                    <div className="rounded-xl bg-secondary/40 p-4">
                      <div className="text-[11px] font-bold uppercase text-muted-foreground">
                        {isAr ? "أداء المبيعات المحسوب" : "Computed KPI Score"}
                      </div>
                      <div className="mt-1 font-display text-2xl font-extrabold text-foreground">
                        {selectedEmployeeRow.overallScore}%
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {isAr ? "تغطية" : "Coverage"}: {selectedEmployeeRow.coverage}× · {isAr ? "تحويل" : "Conv"}: {selectedEmployeeRow.conversion}%
                      </div>
                    </div>

                    <div className="rounded-xl bg-secondary/40 p-4">
                      <div className="text-[11px] font-bold uppercase text-muted-foreground">
                        {isAr ? "معدل المؤشرات العامة" : "General KPIs Avg"}
                      </div>
                      <div className="mt-1 font-display text-2xl font-extrabold text-foreground">
                        {Math.round(
                          (selectedEmployeeRow.attendanceRate +
                            currentGeneral.behavior +
                            currentGeneral.appearance +
                            currentGeneral.deadlines +
                            currentGeneral.teamwork +
                            currentGeneral.policy +
                            currentGeneral.responsiveness +
                            currentGeneral.initiative) /
                            8,
                        )}
                        %
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {isAr ? "الحضور" : "Attendance"}: {selectedEmployeeRow.attendanceRate}%
                      </div>
                    </div>

                    <div className="lg:col-span-2 flex flex-col justify-between rounded-xl bg-secondary/40 p-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase text-muted-foreground">
                            {isAr ? "التقييم النهائي المعتمد" : "Final Director Rating"}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-orange-600">
                            <Star className="h-3.5 w-3.5 fill-orange-500 text-orange-500" />
                            {currentDirector.rating} / 5
                          </span>
                        </div>
                        <textarea
                          rows={2}
                          value={currentDirector.notes}
                          onChange={(e) =>
                            persistEvals({
                              ...evalStore,
                              director: {
                                ...evalStore.director,
                                [currentGeneralKey]: {
                                  ...currentDirector,
                                  notes: e.target.value,
                                  updatedAt: new Date().toISOString(),
                                },
                              },
                            })
                          }
                          placeholder={
                            isAr
                              ? "ملاحظات مدير المبيعات حول المبادرة وملكية النتائج والنمو..."
                              : "Director remarks on initiative, ownership, customer feedback & growth..."
                          }
                          className="mt-2 w-full rounded-lg border border-border bg-background p-2.5 text-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30"
                        />
                      </div>
                      <div className="mt-3 flex justify-end">
                        <button
                          onClick={() =>
                            toast.success(
                              isAr ? "تم اعتماد وحفظ تقييم مدير المبيعات" : "Director evaluation saved",
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {isAr ? "اعتماد التقييم" : "Save Final Rating"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
