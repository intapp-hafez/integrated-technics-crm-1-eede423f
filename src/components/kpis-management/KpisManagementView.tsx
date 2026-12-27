import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, useEffect } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { MetricMicroCard } from "@/components/kpis-management/MetricMicroCard";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { fmtMoney } from "@/lib/mock-data";
import { formatDate } from "@/lib/utils";
import {
  Area,
  AreaChart,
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
  Activity as ActivityIcon,
  GitBranch,
  ClipboardCheck,
  BarChart3,
  BookOpen,
  FileText,
  Filter,
  UserPlus,
  Pencil,
  Check,
  X,
} from "lucide-react";
import {
  type PeriodKey,
  type KpiTabKey,
  type GeneralEvalRecord,
  type DirectorEvalRecord,
  type KpiEvalStore,
  RATING_META,
  getPeriodBounds,
  getTargetForPeriod,
  scoreToRating,
} from "@/components/kpis-management/types";
import {
  SalesTargetsTab,
  WeeklyProductivityTab,
  PipelineConversionTab,
} from "@/components/kpis-management/KpiSubTabsPart1";
import {
  NpiNewAccountsTab,
  LearningDevelopmentTab,
  QuarterlyReviewTab,
} from "@/components/kpis-management/KpiSubTabsPart2";
import { AdminKpiEnginePanel } from "@/components/kpi-engine/AdminKpiEnginePanel";
import { ManagerKpiEvaluatePanel } from "@/components/kpi-engine/ManagerKpiEvaluatePanel";
import { KpiSystemGuidePanel } from "@/components/kpis-management/KpiSystemGuidePanel";

const EVAL_STORAGE_KEY = "int_crm_kpi_evaluations_v1";

export function KpisManagementView({ mode = "admin" }: { mode?: "admin" | "manager" }) {
  const { lang } = useI18n();
  const { profile: currentProfile } = useAuth();
  const isAr = lang === "ar";
  const isManagerMode = mode === "manager";
  const currentYear = new Date().getFullYear();

  const [workspace, setWorkspace] = useState<"engine" | "scorecard" | "guide">("engine");
  const [tab, setTab] = useState<KpiTabKey>("overview");
  const [period, setPeriod] = useState<PeriodKey>("full_year");
  const [sectorFilter, setSectorFilter] = useState<string>("all");
  const [employeeFilter, setEmployeeFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEmpId, setSelectedEmpId] = useState<string>("");

  const [evalStore, setEvalStore] = useState<KpiEvalStore>({
    general: {},
    director: {},
    learning: {},
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(EVAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setEvalStore({
          general: parsed.general || {},
          director: parsed.director || {},
          learning: parsed.learning || {},
        });
      }
    } catch {
      // ignore invalid storage
    }
  }, []);

  const persistEvals = (next: KpiEvalStore) => {
    setEvalStore(next);
    try {
      localStorage.setItem(EVAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["kpis-management", mode, currentProfile?.id],
    queryFn: async () => {
      const [leadsRes, projectsRes, activitiesRes, profilesRes, rolesRes, attendanceRes, evalsRes] =
        await Promise.all([
          supabase
            .from("leads")
            .select("id, company_en, company_ar, value, status, owner_id, project_id, client_id, created_at, updated_at")
            .order("created_at", { ascending: false })
            .limit(5000),
          supabase
            .from("projects")
            .select("id, name_en, name_ar, category_en, category_ar, account_type, client_id, client_name, budget, offered_value, manager_id, created_at")
            .order("created_at", { ascending: false })
            .limit(5000),
          supabase
            .from("activities")
            .select("id, title_en, title_ar, type, status, approval_status, owner_id, due_date, created_at")
            .order("created_at", { ascending: false })
            .limit(5000),
          supabase
            .from("profiles")
            .select(
              "id, user_id, manager_id, full_name_en, full_name_ar, title_en, title_ar, department_en, department_ar, avatar_url, active, annual_target, q1_target, q2_target, q3_target, q4_target, target_value, weekly_meetings_target, monthly_activities_target, skills",
            ),
          supabase.from("user_roles").select("user_id, role"),
          supabase
            .from("attendance")
            .select("id, profile_id, date, status")
            .gte("date", `${currentYear}-01-01`),
          supabase
            .from("kpi_evaluations" as any)
            .select("*")
            .eq("year", currentYear),
        ]);

      return {
        leads: leadsRes.data ?? [],
        projects: projectsRes.data ?? [],
        activities: activitiesRes.data ?? [],
        profiles: profilesRes.data ?? [],
        roles: rolesRes.data ?? [],
        attendance: attendanceRes.data ?? [],
        kpiEvaluations: Array.isArray(evalsRes.data) ? evalsRes.data : [],
      };
    },
    staleTime: 60_000,
  });

  // Editable rating scale percentage ranges (persisted in system_settings + localStorage)
  const [ratingRanges, setRatingRanges] = useState<Record<1 | 2 | 3 | 4 | 5, string>>(() => {
    const defaults: Record<1 | 2 | 3 | 4 | 5, string> = {
      1: RATING_META[1].range,
      2: RATING_META[2].range,
      3: RATING_META[3].range,
      4: RATING_META[4].range,
      5: RATING_META[5].range,
    };
    try {
      const raw = localStorage.getItem("int-crm:rating_ranges");
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...defaults, ...parsed };
      }
    } catch {}
    return defaults;
  });
  const [editingRangeLevel, setEditingRangeLevel] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [editingRangeVal, setEditingRangeVal] = useState("");

  useEffect(() => {
    let active = true;
    (supabase as any)
      .from("system_settings")
      .select("value")
      .eq("key", "crm_rating_ranges")
      .maybeSingle()
      .then(({ data: res }: any) => {
        if (!active || !res?.value || typeof res.value !== "object") return;
        setRatingRanges((prev) => {
          const next = { ...prev, ...res.value };
          try {
            localStorage.setItem("int-crm:rating_ranges", JSON.stringify(next));
          } catch {}
          return next;
        });
      });
    return () => {
      active = false;
    };
  }, []);

  const saveRatingRange = async (level: 1 | 2 | 3 | 4 | 5) => {
    const trimmed = editingRangeVal.trim();
    if (!trimmed) {
      setEditingRangeLevel(null);
      return;
    }
    const next = { ...ratingRanges, [level]: trimmed };
    setRatingRanges(next);
    setEditingRangeLevel(null);
    try {
      localStorage.setItem("int-crm:rating_ranges", JSON.stringify(next));
    } catch {}
    const { error } = await (supabase as any).from("system_settings").upsert(
      {
        key: "crm_rating_ranges",
        value: next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" },
    );
    if (error) {
      console.error("[kpi] save rating range failed:", error);
      toast.error(
        isAr
          ? `فشل حفظ النسبة في قاعدة البيانات: ${error.message}`
          : `Failed to save percentage range: ${error.message}`,
      );
      return;
    }
    toast.success(isAr ? "تم تحديث نطاق النسبة المئوية" : "Rating percentage updated");
  };

  // Merge DB kpi_evaluations into evalStore when loaded
  useEffect(() => {
    if (!data?.kpiEvaluations || data.kpiEvaluations.length === 0) return;
    setEvalStore((prev) => {
      const nextGeneral = { ...prev.general };
      const nextDirector = { ...prev.director };
      const nextLearning = { ...prev.learning };

      for (const row of data.kpiEvaluations as any[]) {
        const key = `${row.employee_id}_${row.period}`;
        if (row.general_scores && Object.keys(row.general_scores).length > 0) {
          nextGeneral[key] = row.general_scores;
        }
        if (row.director_rating) {
          nextDirector[key] = {
            rating: row.director_rating,
            notes: row.director_notes || "",
            updatedAt: row.updated_at || new Date().toISOString(),
          };
        }
        if (row.learning_data && Object.keys(row.learning_data).length > 0) {
          nextLearning[row.employee_id] = row.learning_data;
        }
      }
      return { general: nextGeneral, director: nextDirector, learning: nextLearning };
    });
  }, [data?.kpiEvaluations]);

  const upsertEvaluationDb = async (
    empId: string,
    periodKey: string,
    payload: {
      general_scores?: GeneralEvalRecord;
      learning_data?: any;
      director_rating?: number;
      director_notes?: string;
    },
  ) => {
    if (!empId) return;
    try {
      const row: any = {
        employee_id: empId,
        period: periodKey,
        year: currentYear,
        updated_at: new Date().toISOString(),
      };
      if (payload.general_scores !== undefined) {
        row.general_scores = payload.general_scores;
        if (currentProfile?.id) row.evaluated_by = currentProfile.id;
      }
      if (payload.learning_data !== undefined) {
        row.learning_data = payload.learning_data;
        if (currentProfile?.id) row.evaluated_by = currentProfile.id;
      }
      if (payload.director_rating !== undefined) {
        row.director_rating = payload.director_rating;
        row.director_notes = payload.director_notes ?? "";
        if (currentProfile?.id) row.director_evaluated_by = currentProfile.id;
      }
      await supabase
        .from("kpi_evaluations" as any)
        .upsert(row, { onConflict: "employee_id,period,year" });
    } catch {
      // fallback to localStorage already persisted
    }
  };

  const bounds = useMemo(() => getPeriodBounds(period, currentYear), [period, currentYear]);

  const salesStaff = useMemo(() => {
    if (!data) return [];
    const roleMap = new Map<string, string>();
    for (const r of data.roles) roleMap.set(r.user_id, r.role);

    return data.profiles
      .filter((p) => {
        const role = roleMap.get(p.user_id);
        if (p.active === false || role === "admin" || role === "superadmin" || role === "manager") return false;
        if (isManagerMode && currentProfile?.id) {
          return p.manager_id === currentProfile.id;
        }
        return true;
      })
      .map((p) => ({
        ...p,
        role: roleMap.get(p.user_id) || "employee",
      }));
  }, [data, isManagerMode, currentProfile?.id]);

  useEffect(() => {
    if (!selectedEmpId && salesStaff.length > 0) {
      setSelectedEmpId(salesStaff[0].id);
    }
  }, [salesStaff, selectedEmpId]);

  const teamIds = useMemo(() => new Set(salesStaff.map((p) => p.id)), [salesStaff]);

  const scopedData = useMemo(() => {
    if (!data) return { leads: [], activities: [], projects: [] };
    if (!isManagerMode) {
      return { leads: data.leads, activities: data.activities, projects: data.projects };
    }
    const leads = data.leads.filter((l) => l.owner_id && teamIds.has(l.owner_id));
    const activities = data.activities.filter((a) => a.owner_id && teamIds.has(a.owner_id));
    const teamProjectIds = new Set(leads.map((l) => l.project_id).filter(Boolean));
    const projects = data.projects.filter(
      (p) =>
        p.manager_id === currentProfile?.id ||
        (p.manager_id && teamIds.has(p.manager_id)) ||
        teamProjectIds.has(p.id),
    );
    return { leads, activities, projects };
  }, [data, isManagerMode, teamIds, currentProfile?.id]);

  const sectors = useMemo(() => {
    const set = new Set<string>();
    for (const p of scopedData.projects) {
      if (p.category_en) set.add(p.category_en);
    }
    return Array.from(set).sort();
  }, [scopedData.projects]);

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
        meetingsCount: 0,
        filteredLeads: [] as any[],
        filteredActivities: [] as any[],
        filteredProjects: [] as any[],
        conversionTrend: [] as any[],
        sectorRows: [] as any[],
        employeeRows: [] as any[],
        recentActivities: [] as any[],
      };
    }

    const startIso = bounds.start.toISOString();
    const endIso = bounds.end.toISOString();
    const projectById = new Map(scopedData.projects.map((p) => [p.id, p]));

    const filteredProfiles =
      employeeFilter === "all"
        ? salesStaff
        : salesStaff.filter((p) => p.id === employeeFilter);
    const filteredProfileIds = new Set(filteredProfiles.map((p) => p.id));

    const filteredProjects = scopedData.projects.filter((p) => {
      if (sectorFilter !== "all" && p.category_en !== sectorFilter) return false;
      if (employeeFilter !== "all" && p.manager_id && p.manager_id !== employeeFilter) return false;
      return true;
    });

    const filteredLeads = scopedData.leads.filter((l) => {
      if (l.created_at < startIso || l.created_at >= endIso) return false;
      if (employeeFilter !== "all" && l.owner_id !== employeeFilter) return false;
      if (sectorFilter !== "all") {
        const proj = l.project_id ? projectById.get(l.project_id) : null;
        if (!proj || proj.category_en !== sectorFilter) return false;
      }
      return true;
    });

    const filteredActivities = scopedData.activities.filter((a) => {
      if (a.created_at < startIso || a.created_at >= endIso) return false;
      if (employeeFilter !== "all" && a.owner_id !== employeeFilter) return false;
      return true;
    });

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

    const openLeads = filteredLeads.filter((l) => l.status !== "lost");
    const pipelineValue = openLeads.reduce((s, l) => s + Number(l.value || 0), 0);
    const wonLeads = filteredLeads.filter((l) => l.status === "won");
    const wonValue = wonLeads.reduce((s, l) => s + Number(l.value || 0), 0);
    const coverage = totalTarget > 0 ? Number((pipelineValue / totalTarget).toFixed(2)) : 0;

    const qualifiedPool = filteredLeads.filter((l) =>
      ["qualified", "proposal", "negotiation", "won"].includes(l.status),
    );
    const conversionRate =
      qualifiedPool.length > 0
        ? Number(((wonLeads.length / qualifiedPool.length) * 100).toFixed(1))
        : 0;

    const newAccountsCount = filteredProjects.filter(
      (p) => p.created_at >= startIso && p.created_at < endIso,
    ).length;

    const isCustomerFacing = (t?: string) => {
      const s = (t || "").toLowerCase();
      return s === "meeting" || s === "site visit" || s === "visit" || s === "inspection";
    };

    const sevenDaysAgoDate = new Date(Date.now() - 7 * 86400_000);
    const sevenDaysAgo = sevenDaysAgoDate.toISOString();
    const sevenDaysDate = sevenDaysAgo.slice(0, 10);
    const todayDate = new Date().toISOString().slice(0, 10);

    const isInLast7Days = (a: any) =>
      a.created_at >= sevenDaysAgo ||
      (a.due_date && a.due_date >= sevenDaysDate && a.due_date <= todayDate);

    const recentWeekActivities = scopedData.activities.filter(
      (a) =>
        isInLast7Days(a) &&
        (employeeFilter === "all" || a.owner_id === employeeFilter),
    );
    const customerFacingWeek = recentWeekActivities.filter((a) =>
      isCustomerFacing(a.type),
    ).length;
    const recentWeekLeads = scopedData.leads.filter(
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

    const npiCount = filteredLeads.filter((l) => {
      if (!l.project_id) return false;
      const proj = projectById.get(l.project_id);
      return proj && proj.created_at < startIso;
    }).length;

    const staffWithSkills = filteredProfiles.filter(
      (p) =>
        (Array.isArray(p.skills) && p.skills.length > 0) ||
        evalStore.learning[p.id]?.certificationStatus === "certified",
    ).length;
    const ldRate =
      filteredProfiles.length > 0
        ? Math.round((staffWithSkills / filteredProfiles.length) * 100)
        : 0;

    // 6-month conversion trend (Mockup 1)
    const conversionTrend = Array.from({ length: 6 }).map((_, idx) => {
      const d = new Date();
      d.setMonth(d.getMonth() - (5 - idx), 1);
      const mStart = new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
      const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString();
      const label = d.toLocaleDateString(isAr ? "ar-EG" : "en-US", { month: "short" });
      const mLeads = scopedData.leads.filter((l) => l.created_at >= mStart && l.created_at < mEnd);
      const mQual = mLeads.filter((l) =>
        ["qualified", "proposal", "negotiation", "won"].includes(l.status),
      ).length;
      const mWon = mLeads.filter((l) => l.status === "won").length;
      const rate = mQual > 0 ? Number(((mWon / mQual) * 100).toFixed(1)) : 0;
      return { label, rate };
    });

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
          (a) => a.owner_id === emp.id && isInLast7Days(a),
        );
        const empWeekLeads = data.leads.filter(
          (l) => l.owner_id === emp.id && l.created_at >= sevenDaysAgo,
        );
        const empCrmInputs = empWeekActs.length + empWeekLeads.length;
        const empCustFacing = empWeekActs.filter((a) => isCustomerFacing(a.type)).length;

        const empAtt = data.attendance.filter((at) => at.profile_id === emp.id);
        const presentAtt = empAtt.filter((at) => at.status === "present").length;
        const attendanceRate =
          empAtt.length > 0 ? Math.round((presentAtt / empAtt.length) * 100) : 100;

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
      meetingsCount: filteredActivities.filter((a) => isCustomerFacing(a.type)).length,
      filteredLeads,
      filteredActivities,
      filteredProjects,
      conversionTrend,
      sectorRows,
      employeeRows,
      recentActivities,
    };
  }, [data, bounds, period, sectorFilter, employeeFilter, salesStaff, sectors, evalStore, isAr]);

  const pipelineChartData = useMemo(() => {
    return [
      { name: isAr ? "المستهدف" : "Assigned Target", value: computed.totalTarget, fill: "#f97316" },
      { name: isAr ? "قيمة الفرص" : "Pipeline Value", value: computed.pipelineValue, fill: "#0ea5e9" },
      { name: isAr ? "المبيعات المغلقة" : "Won Orders", value: computed.wonValue, fill: "#10b981" },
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
    name: isAr && currentProfile?.full_name_ar ? currentProfile.full_name_ar : currentProfile?.full_name_en || (isManagerMode ? "Manager" : "Admin"),
    role: isManagerMode
      ? isAr
        ? "مدير القطاع / المبيعات"
        : "Sector Manager"
      : isAr
        ? "مدير المبيعات / النظام"
        : "Sales Director / Admin",
    initials: (currentProfile?.full_name_en || (isManagerMode ? "MG" : "AD"))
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
    "site visit": MapPin,
    inspection: MapPin,
    email: Mail,
  };

  const navTabs: { key: KpiTabKey; en: string; ar: string; icon: typeof Target }[] = [
    { key: "overview", en: "KPI Dashboard", ar: "لوحة المؤشرات", icon: Target },
    { key: "targets", en: "Sales Targets", ar: "أهداف المبيعات", icon: BarChart3 },
    { key: "scorecard", en: "Employee Scorecard", ar: "بطاقة الموظفين", icon: Users },
    { key: "productivity", en: "Weekly Productivity", ar: "الإنتاجية الأسبوعية", icon: ActivityIcon },
    { key: "pipeline", en: "Pipeline & Conversion", ar: "خط الأنابيب والتحويل", icon: GitBranch },
    { key: "npi", en: "NPI & New Accounts", ar: "الحسابات الجديدة و NPI", icon: Sparkles },
    { key: "learning", en: "Learning & Dev", ar: "التعلم والتطوير", icon: GraduationCap },
    { key: "general", en: "General Performance", ar: "الأداء العام", icon: ShieldCheck },
    { key: "quarterly", en: "Quarterly Review", ar: "المراجعة الربع سنوية", icon: ClipboardCheck },
    { key: "director", en: "Director Evaluation", ar: "تقييم المدير", icon: Award },
  ];

  return (
    <AppShell panel={mode} user={user} pageTitle={isAr ? "إدارة مؤشرات الأداء" : "KPIs Management"}>
      {/* Row 1: Title + Workspace Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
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

        <div className="inline-flex shrink-0 self-start sm:self-auto rounded-xl border border-border bg-secondary/70 p-0.5">
          <button
            onClick={() => setWorkspace("engine")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
              workspace === "engine"
                ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {isManagerMode
              ? isAr
                ? "تقييم مؤشرات الفريق"
                : "Evaluate Team KPIs"
              : isAr
                ? "محرك المؤشرات والاعتمادات"
                : "KPI Metrics & Approvals"}
          </button>
          <button
            onClick={() => setWorkspace("scorecard")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
              workspace === "scorecard"
                ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {isAr ? "بطاقة أداء المبيعات" : "Sales Scorecard"}
          </button>
          <button
            onClick={() => setWorkspace("guide")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
              workspace === "guide"
                ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{isAr ? "دليل النظام والقياس" : "System Guide"}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Filters & Actions Toolbar (for Sales Scorecard) */}
      {workspace === "scorecard" && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/60 bg-card/60 px-3.5 py-2.5">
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
          </div>

          <div className="flex items-center gap-2">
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
      )}

      {workspace === "guide" ? (
        <div className="mt-5">
          <KpiSystemGuidePanel isAr={isAr} />
        </div>
      ) : workspace === "engine" ? (
        isManagerMode ? (
          <ManagerKpiEvaluatePanel
            isAr={isAr}
            salesStaff={salesStaff}
            currentProfileId={currentProfile?.id}
          />
        ) : (
          <AdminKpiEnginePanel
            isAr={isAr}
            salesStaff={salesStaff}
            currentProfileId={currentProfile?.id}
          />
        )
      ) : (
        <>
          {/* 10 Sub-Navigation Tabs matching kpis-plan */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
            <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-secondary/70 p-1">
              {navTabs.map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => setTab(item.key)}
                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-all ${
                      active
                        ? "bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {isAr ? item.ar : item.en}
                  </button>
                );
              })}
            </div>
          </div>

      {isLoading ? (
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-secondary/70" />
          ))}
        </div>
      ) : (
        <>
          {/* 1. KPI DASHBOARD OVERVIEW */}
          {tab === "overview" && (
            <div className="mt-6 space-y-6 animate-in fade-in duration-300">
              {/* 8 Soft Pastel KPI Cards with Micro-Charts */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
                <MetricMicroCard
                  label={isAr ? "تغطية خط الأنابيب" : "Pipeline Coverage"}
                  value={`${computed.coverage}×`}
                  icon={Layers}
                  subIcon={computed.coverage >= 4 ? CheckCircle2 : AlertTriangle}
                  accent="orange"
                  visual="sparkline"
                  infoTooltip={isAr ? "الحد الأدنى ≥ 4× مقابل المستهدف" : "Minimum pipeline value vs. assigned target"}
                  subText={
                    isAr ? "الحد الأدنى ≥ 4× مقابل المستهدف" : "Min. 4× (Pipeline value vs. target)"
                  }
                />

                <MetricMicroCard
                  label={isAr ? "توزيع الهدف H1 / H2" : "H1 / H2 Target"}
                  value={`H1: ${computed.h1Pct}%`}
                  secondaryValue={`H2: ${computed.h2Pct}%`}
                  icon={Target}
                  subIcon={Database}
                  accent="blue"
                  visual="donut"
                  visualPct={computed.h1Pct}
                  subText={
                    isAr
                      ? `موزع حسب الموسمية · الإجمالي ${fmtMoney(computed.h1Target + computed.h2Target)}`
                      : `Allocated by seasonality · Total ${fmtMoney(computed.h1Target + computed.h2Target)}`
                  }
                />

                <MetricMicroCard
                  label={isAr ? "حسابات جديدة" : "New Accounts"}
                  value={String(computed.newAccountsCount)}
                  icon={UserPlus}
                  subIcon={FileText}
                  accent="green"
                  visual="bars"
                  subText={
                    isAr
                      ? `الحسابات المضافة (${bounds.labelAr})`
                      : `Accounts added in ${bounds.labelEn}`
                  }
                />

                <MetricMicroCard
                  label={isAr ? "الإنتاجية الأسبوعية" : "Weekly Productivity"}
                  value={String(computed.weeklyProductivity)}
                  icon={Zap}
                  subIcon={Calendar}
                  accent="amber"
                  visual="bars"
                  subText={
                    isAr
                      ? "الاجتماعات الفعالة والزيارات (7 أيام)"
                      : "Effective meetings & site visits (7d)"
                  }
                />

                <MetricMicroCard
                  label={isAr ? "النمو الأفقي (NPI)" : "NPI / Horizontal Growth"}
                  value={String(computed.npiCount)}
                  icon={Layers}
                  subIcon={FileText}
                  accent="purple"
                  visual="sparkline"
                  subText={
                    isAr
                      ? "حلول جديدة لعملاء حاليين في الفترة"
                      : "New solutions pitched to existing clients"
                  }
                />

                <MetricMicroCard
                  label={isAr ? "التعلم والتطوير" : "Learning & Development"}
                  value={`${computed.ldRate}%`}
                  icon={GraduationCap}
                  subIcon={BookOpen}
                  accent="green"
                  visual="progress"
                  visualPct={computed.ldRate}
                  subText={
                    isAr
                      ? "المعرفة بالمنتج والشهادات ومهارات الفريق"
                      : "Product knowledge, certifications & skills"
                  }
                />

                <MetricMicroCard
                  label={isAr ? "إدخالات CRM والالتزام" : "CRM & Reporting"}
                  value={`${computed.weeklyCrmInputs} / wk`}
                  icon={Database}
                  subIcon={ShieldCheck}
                  accent="blue"
                  visual="bars"
                  subText={
                    isAr
                      ? `الهدف ≥ 20/أسبوع · الالتزام ${computed.crmCompliancePct}%`
                      : `Min. 20/week · ${computed.crmCompliancePct}% compliance`
                  }
                />

                <MetricMicroCard
                  label={isAr ? "معدل التحويل" : "Conversion Rate"}
                  value={`${computed.conversionRate}%`}
                  icon={Filter}
                  subIcon={Target}
                  accent="rose"
                  visual="donut"
                  visualPct={computed.conversionRate}
                  subText={
                    isAr
                      ? "الحد الأدنى ≥ 15% (مؤهل ← أمر بيع)"
                      : "Min. 15% (Qualified / Quote → Order)"
                  }
                />
              </div>

              {/* Pipeline vs Target + Conversion Rate Trend (Mockup 1) + Quick Summary (Mockup 3) */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-foreground">
                        {isAr ? "خط الأنابيب مقابل المستهدف" : "Pipeline vs. Target"}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {isAr ? "التغطية:" : "Coverage:"}{" "}
                        <span className="font-mono font-bold text-orange-600">{computed.coverage}×</span>
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        computed.coverage >= 4
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-amber-500/15 text-amber-600"
                      }`}
                    >
                      {computed.coverage >= 4 ? "≥ 4× Met" : "< 4×"}
                    </span>
                  </div>
                  <div className="mt-4 h-[210px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={pipelineChartData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11 }}
                          tickFormatter={(v) => (v >= 1_000_000 ? `$${(v / 1_000_000).toFixed(1)}M` : `$${(v / 1000).toFixed(0)}k`)}
                        />
                        <Tooltip formatter={(val: any) => fmtMoney(Number(val))} />
                        <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={56}>
                          {pipelineChartData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Conversion Rate Trend (Mockup 1) */}
                <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-foreground">
                        {isAr ? "اتجاه معدل التحويل" : "Conversion Rate Trend"}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {isAr ? "آخر 6 أشهر (الهدف ≥ 15%)" : "Last 6 months (Target ≥ 15%)"}
                      </p>
                    </div>
                    <span className="font-display text-lg font-extrabold text-orange-600">
                      {computed.conversionRate}%
                    </span>
                  </div>
                  <div className="mt-4 h-[210px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={computed.conversionTrend} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="convGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
                        <Tooltip formatter={(val: any) => [`${val}%`, isAr ? "التحويل" : "Conversion"]} />
                        <Area
                          type="monotone"
                          dataKey="rate"
                          stroke="#f97316"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#convGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Quick Summary Card (Mockup 3) */}
                <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                  <h3 className="font-display text-base font-bold text-foreground">
                    {isAr ? `ملخص سريع (${bounds.labelAr})` : `Quick Summary (${bounds.labelEn})`}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr ? "أهم الأرقام التشغيلية للفترة" : "Key operational figures for period"}
                  </p>
                  <div className="mt-4 space-y-3 text-xs">
                    {[
                      { label: isAr ? "إجمالي الإيرادات (فوز)" : "Total Revenue (Won)", val: fmtMoney(computed.wonValue), cls: "text-emerald-600" },
                      { label: isAr ? "إجمالي خط الأنابيب" : "Total Pipeline", val: fmtMoney(computed.pipelineValue), cls: "text-sky-600" },
                      { label: isAr ? "الفرص النشطة" : "Active Opportunities", val: String(computed.totalLeadsCount), cls: "text-orange-600" },
                      { label: isAr ? "حسابات جديدة" : "New Accounts", val: String(computed.newAccountsCount), cls: "text-teal-600" },
                      { label: isAr ? "اجتماعات وزيارات العملاء" : "Customer Meetings & Visits", val: String(computed.meetingsCount), cls: "text-purple-600" },
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between rounded-xl bg-secondary/40 px-3.5 py-2.5">
                        <span className="font-medium text-muted-foreground">{row.label}</span>
                        <span className={`font-mono text-sm font-extrabold ${row.cls}`}>{row.val}</span>
                      </div>
                    ))}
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
                    { step: isAr ? "المستهدف" : "TARGET", sub: isAr ? "الهدف السنوي حسب القطاع" : "Annual target by sector", color: "bg-sky-500/10 text-sky-600 border-sky-500/25" },
                    { step: "4×", sub: isAr ? "الحد الأدنى لتغطية الفرص" : "Pipeline coverage minimum", color: "bg-orange-500/10 text-orange-600 border-orange-500/25" },
                    { step: isAr ? "النشاط" : "ACTIVITY", sub: isAr ? "اجتماعات العملاء وأنشطة ERP" : "Customer meetings + ERP activities", color: "bg-teal-500/10 text-teal-600 border-teal-500/25" },
                    { step: "NPI", sub: isAr ? "البيع المتقاطع والحلول الجديدة" : "Cross-sell + new solutions", color: "bg-purple-500/10 text-purple-600 border-purple-500/25" },
                    { step: isAr ? "أمر البيع" : "ORDER", sub: isAr ? "التحويل إلى أمر بيع فعلي" : "Conversion to sales order", color: "bg-emerald-500/10 text-emerald-600 border-emerald-500/25" },
                  ].map((item, idx) => (
                    <div key={item.step} className="relative flex items-center gap-2">
                      <div className={`flex-1 rounded-xl border p-3 ${item.color}`}>
                        <div className="font-display text-sm font-extrabold">{item.step}</div>
                        <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">{item.sub}</div>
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
                            <td className={`py-3 px-3 text-end font-mono font-bold ${row.coverage >= 4 ? "text-emerald-600" : "text-amber-600"}`}>
                              {row.coverage}×
                            </td>
                            <td className="py-3 px-3 text-end font-mono">{row.conversion}%</td>
                            <td className="py-3 ps-3 text-end">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  row.coverage >= 4 ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"
                                }`}
                              >
                                {row.coverage >= 4 ? (isAr ? "على المسار" : "On Track") : isAr ? "يحتاج متابعة" : "At Risk"}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-foreground">
                      {isAr ? "أحدث الأنشطة البيعية" : "Recent Sales Activities"}
                    </h3>
                    <Link to="/admin/activities" className="text-xs font-semibold text-orange-600 hover:underline">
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
                        const Icon = actIconMap[(act.type || "").toLowerCase()] || Calendar;
                        return (
                          <div key={act.id} className="flex items-start gap-3 rounded-xl border border-border/60 bg-secondary/25 p-3">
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

          {/* 2. SALES TARGETS */}
          {tab === "targets" && (
            <SalesTargetsTab
              isAr={isAr}
              salesStaff={salesStaff}
              h1Target={computed.h1Target}
              h2Target={computed.h2Target}
              h1Pct={computed.h1Pct}
              h2Pct={computed.h2Pct}
              wonValue={computed.wonValue}
              pipelineValue={computed.pipelineValue}
              onSaved={() => refetch()}
            />
          )}

          {/* 3. EMPLOYEE SCORECARD */}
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
                          <td className={`py-3 px-3 text-end font-mono font-bold ${row.coverage >= 4 ? "text-emerald-600" : "text-amber-600"}`}>
                            {row.coverage}×
                          </td>
                          <td className="py-3 px-3 text-end font-mono font-semibold text-emerald-600">
                            {fmtMoney(row.won)}
                          </td>
                          <td className={`py-3 px-3 text-end font-mono font-bold ${row.conversion >= 15 ? "text-emerald-600" : "text-rose-600"}`}>
                            {row.conversion}%
                          </td>
                          <td className={`py-3 px-3 text-end font-mono font-bold ${row.crmInputs >= 20 ? "text-emerald-600" : "text-amber-600"}`}>
                            {row.crmInputs}
                          </td>
                          <td className="py-3 px-3 text-end font-mono">{row.attendanceRate}%</td>
                          <td className="py-3 px-3 text-end font-mono font-extrabold">{row.overallScore}%</td>
                          <td className="py-3 ps-3 pe-4 text-end">
                            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${rMeta.bg} ${rMeta.color} ${rMeta.border}`}>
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

          {/* 4. WEEKLY PRODUCTIVITY */}
          {tab === "productivity" && (
            <WeeklyProductivityTab
              isAr={isAr}
              activities={computed.filteredActivities}
              leads={computed.filteredLeads}
              employeeRows={computed.employeeRows}
            />
          )}

          {/* 5. PIPELINE & CONVERSION */}
          {tab === "pipeline" && (
            <PipelineConversionTab
              isAr={isAr}
              sectorRows={computed.sectorRows}
              leads={computed.filteredLeads}
              conversionRate={computed.conversionRate}
              qualifiedCount={computed.qualifiedCount}
              proposalCount={computed.proposalCount}
              wonCount={computed.wonCount}
            />
          )}

          {/* 6. NPI & NEW ACCOUNTS */}
          {tab === "npi" && (
            <NpiNewAccountsTab
              isAr={isAr}
              projects={computed.filteredProjects}
              leads={scopedData.leads}
              year={currentYear}
            />
          )}

          {/* 7. LEARNING & DEVELOPMENT */}
          {tab === "learning" && (
            <LearningDevelopmentTab
              isAr={isAr}
              salesStaff={salesStaff}
              evalStore={evalStore}
              onPersist={(next) => {
                persistEvals(next);
                for (const emp of salesStaff) {
                  if (next.learning[emp.id]) {
                    upsertEvaluationDb(emp.id, period, { learning_data: next.learning[emp.id] });
                  }
                }
              }}
            />
          )}

          {/* 8. GENERAL PERFORMANCE & CONDUCT */}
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
                    { field: "behavior", badge: isAr ? "دائماً" : "Always", titleEn: "Behavior & Professionalism", titleAr: "السلوك والاحترافية", descEn: "Respectful, ethical conduct with clients & team", descAr: "التعامل الأخلاقي والمهني مع العملاء والزملاء" },
                    { field: "appearance", badge: isAr ? "يومياً" : "Daily", titleEn: "Appearance", titleAr: "المظهر العام", descEn: "Professional dress code internally & at client sites", descAr: "الالتزام بالزي المهني داخل الشركة وفي المواقع" },
                    { field: "deadlines", badge: "100%", titleEn: "Meeting Deadlines", titleAr: "الالتزام بالمواعيد النهائية", descEn: "Reports, quotations & follow-ups delivered on time", descAr: "تسليم التقارير والعروض والمتابعات في موعدها" },
                    { field: "teamwork", badge: isAr ? "نشط" : "Active", titleEn: "Teamwork & Communication", titleAr: "العمل الجماعي والتواصل", descEn: "Timely responses & support across sales/tech/ops", descAr: "الاستجابة السريعة والدعم بين الفرق" },
                    { field: "policy", badge: isAr ? "كامل" : "Full", titleEn: "Policy Compliance", titleAr: "الامتثال للسياسات", descEn: "Company policies, HSE rules, expense & approvals", descAr: "سياسات الشركة والسلامة وإجراءات الموافقة" },
                    { field: "responsiveness", badge: "≤ 24h", titleEn: "Customer Responsiveness", titleAr: "سرعة الاستجابة للعملاء", descEn: "Acknowledge customer requests within 1 working day", descAr: "الرد على طلبات العملاء خلال يوم عمل واحد" },
                    { field: "initiative", badge: isAr ? "استباقي" : "Proactive", titleEn: "Initiative & Ownership", titleAr: "المبادرة وتحمل المسؤولية", descEn: "Takes ownership of client issues through resolution", descAr: "تبني مشاكل العملاء ومتابعتها حتى الحل" },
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
                  onClick={async () => {
                    await upsertEvaluationDb(selectedEmpId, period, { general_scores: currentGeneral });
                    toast.success(isAr ? "تم حفظ تقييم الأداء العام" : "General performance evaluation saved");
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm"
                >
                  <Save className="h-4 w-4" />
                  {isAr ? "حفظ التقييم" : "Save Evaluation"}
                </button>
              </div>
            </div>
          )}

          {/* 9. QUARTERLY REVIEW */}
          {tab === "quarterly" && (
            <QuarterlyReviewTab
              isAr={isAr}
              periodLabel={isAr ? bounds.labelAr : bounds.labelEn}
              computed={computed}
            />
          )}

          {/* 10. DIRECTOR EVALUATION */}
          {tab === "director" && (
            <div className="mt-6 space-y-6 animate-in fade-in duration-300">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                {([1, 2, 3, 4, 5] as const).map((level) => {
                  const meta = RATING_META[level];
                  const isSelected = currentDirector.rating === level;
                  return (
                    <button
                      key={level}
                      disabled={isManagerMode}
                      onClick={() =>
                        !isManagerMode &&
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
                      } ${isManagerMode ? "cursor-default" : ""}`}
                    >
                      <div className={`font-display text-2xl font-extrabold ${meta.color}`}>
                        {level} <span className="text-sm font-semibold text-muted-foreground">/ 5</span>
                      </div>
                      <div className="mt-1 text-xs font-bold text-foreground">
                        {isAr ? meta.titleAr : meta.titleEn}
                      </div>
                      {editingRangeLevel === level ? (
                        <div
                          className="mt-1 flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            autoFocus
                            value={editingRangeVal}
                            onChange={(e) => setEditingRangeVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void saveRatingRange(level);
                              } else if (e.key === "Escape") {
                                setEditingRangeLevel(null);
                              }
                            }}
                            className="h-6 w-20 rounded-md border border-orange-500/50 bg-background px-1.5 text-[10px] font-bold text-foreground focus:outline-hidden focus:ring-1 focus:ring-orange-500/40"
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void saveRatingRange(level);
                            }}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
                            title={isAr ? "حفظ" : "Save"}
                          >
                            <Check className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingRangeLevel(null);
                            }}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-secondary"
                            title={isAr ? "إلغاء" : "Cancel"}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="mt-1 flex items-center gap-1">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.bg} ${meta.color}`}>
                            {ratingRanges[level] ?? meta.range}
                          </span>
                          {!isManagerMode && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingRangeLevel(level);
                                setEditingRangeVal(ratingRanges[level] ?? meta.range);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setEditingRangeLevel(level);
                                  setEditingRangeVal(ratingRanges[level] ?? meta.range);
                                }
                              }}
                              title={isAr ? "تعديل النسبة المئوية" : "Edit percentage range"}
                              className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground/70 hover:bg-secondary hover:text-foreground transition"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </div>
                      )}
                      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                        {isAr ? meta.descAr : meta.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-4">
                  <div>
                    <h3 className="font-display text-base font-bold text-foreground">
                      {isAr ? "اعتماد التقييم النهائي (مدير النظام / المبيعات)" : "Admin / Sales Director Final Evaluation"}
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
                          readOnly={isManagerMode}
                          value={currentDirector.notes}
                          onChange={(e) =>
                            !isManagerMode &&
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
                          className="mt-2 w-full rounded-lg border border-border bg-background p-2.5 text-xs focus:outline-hidden focus:ring-2 focus:ring-orange-500/30 read-only:opacity-75"
                        />
                      </div>
                      <div className="mt-3 flex justify-end">
                        {isManagerMode ? (
                          <span className="text-[11px] font-semibold text-muted-foreground">
                            {isAr ? "للقراءة فقط · يعتمد من مدير النظام / مدير المبيعات" : "Read-only · Approved by Admin / Sales Director"}
                          </span>
                        ) : (
                          <button
                            onClick={async () => {
                              await upsertEvaluationDb(selectedEmpId, period, {
                                director_rating: currentDirector.rating,
                                director_notes: currentDirector.notes,
                              });
                              toast.success(
                                isAr ? "تم اعتماد وحفظ تقييم مدير المبيعات" : "Director evaluation saved",
                              );
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {isAr ? "اعتماد التقييم" : "Save Final Rating"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
        </>
      )}
    </AppShell>
  );
}
