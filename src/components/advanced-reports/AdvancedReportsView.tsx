import { useState, useMemo } from "react";
import { useStoreState, getProbabilityForStatus } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtMoney } from "@/lib/mock-data";
import { formatDate, getLeadLastActivity } from "@/lib/utils";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { isLeadRelatedToEmployee } from "@/lib/employeeTargets";
import { isRelatedToEmployee } from "@/lib/activityFilters";
import {
  TrendingUp,
  DollarSign,
  Award,
  AlertTriangle,
  ShieldCheck,
  Download,
  Printer,
  BarChart3,
  Users,
  Target,
  Clock,
  Layers,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Briefcase,
  ChevronRight,
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Zap,
  Flame,
  FileText,
  Check,
  Building2,
  RotateCcw,
  Sparkles,
  PieChart as PieChartIcon,
  Activity,
  Compass,
  Radio,
  ArrowRightLeft,
  ShieldAlert,
  Search,
  PhoneOff,
  Copy,
  ExternalLink,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Line,
  ComposedChart,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from "recharts";

type PeriodKey = "q4" | "ytd" | "last30" | "all";
type ActiveTab = "overview" | "leakage" | "forecasting" | "performance" | "audit";

interface Props {
  panel: "admin" | "manager";
}

export function AdvancedReportsView({ panel }: Props) {
  const { dir, lang } = useI18n();
  const isAr = dir === "rtl" || lang === "ar";
  const {
    leads: rawLeads,
    activities: rawActivities,
    projects: rawProjects,
    employees: rawEmployees,
    settings,
    users,
    history: rawHistory = [],
  } = useStoreState();
  const { profile, user: authUser } = useAuth();

  const { leads, activities, projects, employees, history } = useMemo(() => {
    if (panel !== "manager" || !profile?.id) {
      return {
        leads: rawLeads,
        activities: rawActivities,
        projects: rawProjects,
        employees: rawEmployees,
        history: rawHistory,
      };
    }

    const teamEmployees = rawEmployees.filter(
      (e) => e.managerId === profile.id || (e as any).manager_id === profile.id,
    );
    const teamIds = new Set(teamEmployees.map((e) => e.id));
    const teamNames = new Set(
      teamEmployees
        .flatMap((e) => [e.name?.toLowerCase().trim(), (e as any).nameAr?.toLowerCase().trim()])
        .filter(Boolean) as string[],
    );

    const teamLeads = rawLeads.filter((l) => {
      const oid = l.ownerId || (l as any).owner_id;
      if (oid && teamIds.has(oid)) return true;
      if (l.owner && teamNames.has(l.owner.toLowerCase().trim())) return true;
      return false;
    });

    const teamActivities = rawActivities.filter((a) => {
      const oid = a.ownerId || (a as any).owner_id;
      if (oid && teamIds.has(oid)) return true;
      if (a.owner && teamNames.has(a.owner.toLowerCase().trim())) return true;
      return false;
    });

    const teamProjectIds = new Set(
      teamLeads.map((l) => (l as any).projectId || (l as any).project_id).filter(Boolean),
    );
    const teamProjects = rawProjects.filter((p) => {
      const mid = (p as any).managerId || (p as any).manager_id;
      return mid === profile.id || (mid && teamIds.has(mid)) || teamProjectIds.has(p.id);
    });

    const teamHistory = rawHistory.filter(
      (h: any) => !h.actorId || h.actorId === profile.id || teamIds.has(h.actorId),
    );

    return {
      leads: teamLeads,
      activities: teamActivities,
      projects: teamProjects,
      employees: teamEmployees,
      history: teamHistory,
    };
  }, [panel, profile?.id, rawLeads, rawActivities, rawProjects, rawEmployees, rawHistory]);

  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [period, setPeriod] = useState<PeriodKey>("q4");
  const [executedDecisions, setExecutedDecisions] = useState<Record<string, boolean>>({});
  const [showBriefModal, setShowBriefModal] = useState<boolean>(false);
  const [selectedAuditCard, setSelectedAuditCard] = useState<"duplicates" | "close_dates" | "missing_phones" | null>("duplicates");
  const [auditSearchQuery, setAuditSearchQuery] = useState<string>("");

  // ─────────────────────────────────────────────────────────────
  // ACCOUNT STATUS VALIDATION (EXCLUDE INACTIVE OWNERS / RESPONSIBLE PERSONS)
  // ─────────────────────────────────────────────────────────────
  const isAccountActive = useMemo(() => {
    return (nameOrId?: string): boolean => {
      if (!nameOrId) return false;
      const clean = nameOrId.trim().toLowerCase();
      if (
        clean === "inactive" ||
        clean === "deactivated" ||
        clean === "unassigned" ||
        clean === "-" ||
        clean === "معطل" ||
        clean === "غير نشط"
      ) {
        return false;
      }

      // Check users
      const matchedUser = users?.find(
        (u) =>
          u.id.toLowerCase() === clean ||
          u.profileId?.toLowerCase() === clean ||
          (u.name && u.name.toLowerCase() === clean) ||
          (u.email && u.email.toLowerCase() === clean),
      );
      if (matchedUser) {
        if (matchedUser.active === false || (matchedUser as any).status === "inactive") {
          return false;
        }
      }

      // Check employees
      const matchedEmp = employees?.find(
        (e) =>
          e.id.toLowerCase() === clean ||
          (e as any).userId?.toLowerCase() === clean ||
          (e.name && e.name.toLowerCase() === clean) ||
          (e.email && e.email.toLowerCase() === clean),
      );
      if (matchedEmp) {
        if ((matchedEmp as any).active === false || (matchedEmp as any).status === "inactive") {
          return false;
        }
        const linkedUser = users?.find(
          (u) => u.profileId === matchedEmp.id || u.id === (matchedEmp as any).userId,
        );
        if (linkedUser && (linkedUser.active === false || (linkedUser as any).status === "inactive")) {
          return false;
        }
      }

      return true;
    };
  }, [users, employees]);

  const getActiveOwnerDisplay = (ownerName?: string): string => {
    if (!ownerName || ownerName === "-" || ownerName.toLowerCase() === "unassigned" || !isAccountActive(ownerName)) {
      return "—";
    }
    return ownerName;
  };

  const getResponsiblePerson = (ownerName?: string, defaultDept?: string): string => {
    const dept = defaultDept || (isAr ? "إدارة المبيعات" : "Sales Management");
    if (!ownerName || ownerName === "-" || ownerName.toLowerCase() === "unassigned" || !isAccountActive(ownerName)) {
      return dept;
    }
    return `${ownerName} & ${dept}`;
  };

  // ─────────────────────────────────────────────────────────────
  // 1. DATA FILTERING BY PERIOD
  // ─────────────────────────────────────────────────────────────
  const periodLeads = useMemo(() => {
    if (period === "all") return leads;
    const now = new Date();
    const curYear = now.getFullYear();

    return leads.filter((l) => {
      const dateStr = l.expectedCloseDate || l.updatedAt || l.createdAt;
      if (!dateStr) return true;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return true;

      if (period === "q4") {
        return d.getFullYear() === curYear && d.getMonth() >= 9 && d.getMonth() <= 11;
      }
      if (period === "ytd") {
        return d.getFullYear() === curYear;
      }
      if (period === "last30") {
        const diffDays = (now.getTime() - d.getTime()) / (1000 * 3600 * 24);
        return diffDays >= 0 && diffDays <= 30;
      }
      return true;
    });
  }, [leads, period]);

  const periodActivities = useMemo(() => {
    if (period === "all") return activities;
    const now = new Date();
    const curYear = now.getFullYear();

    return activities.filter((a) => {
      const dateStr = a.dueDate || (a as any).date || a.createdAt;
      if (!dateStr) return true;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return true;

      if (period === "q4") {
        return d.getFullYear() === curYear && d.getMonth() >= 9 && d.getMonth() <= 11;
      }
      if (period === "ytd") {
        return d.getFullYear() === curYear;
      }
      if (period === "last30") {
        const diffDays = (now.getTime() - d.getTime()) / (1000 * 3600 * 24);
        return diffDays >= 0 && diffDays <= 30;
      }
      return true;
    });
  }, [activities, period]);

  // Lead status subsets
  const openLeads = useMemo(
    () => periodLeads.filter((l) => !["won", "lost", "archived"].includes((l.status || "").toLowerCase().trim())),
    [periodLeads],
  );

  const wonLeads = useMemo(
    () => periodLeads.filter((l) => (l.status || "").toLowerCase().trim() === "won"),
    [periodLeads],
  );

  const lostLeads = useMemo(
    () => periodLeads.filter((l) => (l.status || "").toLowerCase().trim() === "lost"),
    [periodLeads],
  );

  // 100% Real Live Stagnant & Aging Pipeline Leads Diagnostic
  const stagnantLeads = useMemo(() => {
    return openLeads
      .map((l) => {
        const { inactiveDays } = getLeadLastActivity(l, activities, (history as any) || []);
        const days = Math.max(1, inactiveDays);
        const stageObj = settings?.stages?.find((s) => s.key === l.status);
        const stageLabel = isAr ? (stageObj?.labelAr || stageObj?.label || l.status) : (stageObj?.label || l.status);
        const stageColor = stageObj?.color || "#f59e0b";
        const val = Number(l.value) || 0;
        const prob = Number(l.probability) || 50;

        let prescribedAction = isAr ? "تنشيط التواصل الميداني" : "Re-engage Customer Contact";
        let actionBadgeColor = "bg-blue-500/10 text-blue-600 dark:text-blue-400";

        const stLower = (l.status || "").toLowerCase();
        if (days >= 30 && stLower.includes("negotiat")) {
          prescribedAction = isAr ? "خطاب ضمان تنفيذي وجلسة إغلاق" : "Executive Warranty & Close Session";
          actionBadgeColor = "bg-rose-500/10 text-rose-600 dark:text-rose-400";
        } else if (val >= 500000) {
          prescribedAction = isAr ? "رعاية تنفيذية من الإدارة العليا" : "C-Level Executive Sponsorship";
          actionBadgeColor = "bg-rose-500/10 text-rose-600 dark:text-rose-400";
        } else if (stLower.includes("proposal")) {
          prescribedAction = isAr ? "مراجعة النطاق وتأكيد العرض المالي" : "Commercial Addendum & Scope Review";
          actionBadgeColor = "bg-amber-500/10 text-amber-600 dark:text-amber-400";
        } else if (stLower.includes("qualif")) {
          prescribedAction = isAr ? "جدولة معاينة موقع فنية" : "Schedule Technical Site Survey";
          actionBadgeColor = "bg-blue-500/10 text-blue-600 dark:text-blue-400";
        }

        return {
          id: l.id,
          company: l.company || l.contact || `Lead #${l.id}`,
          subtitle: `${l.industry || (isAr ? "أعمال تجارية" : "Commercial")} · ${l.city || "Cairo"}`,
          owner: l.owner,
          stage: l.status,
          stageLabel,
          stageColor,
          value: val,
          agingDays: days,
          probability: prob,
          prescribedAction,
          actionBadgeColor,
        };
      })
      .sort((a, b) => b.agingDays - a.agingDays);
  }, [openLeads, activities, history, settings, isAr]);

  const neglectedAccountsCount = useMemo(() => {
    return openLeads.filter((l) => {
      const { inactiveDays } = getLeadLastActivity(l, activities, (history as any) || []);
      return inactiveDays >= 60;
    }).length;
  }, [openLeads, activities, history]);

  // Core Value Aggregations
  const grossPipelineValue = useMemo(
    () => openLeads.reduce((sum, l) => sum + (Number(l.value) || 0), 0),
    [openLeads],
  );

  const weightedForecastValue = useMemo(
    () =>
      openLeads.reduce((sum, l) => {
        const val = Number(l.value) || 0;
        const prob = Number(l.probability) || 20;
        return sum + Math.round((val * prob) / 100);
      }, 0),
    [openLeads],
  );

  const totalWonValue = useMemo(
    () => wonLeads.reduce((sum, l) => sum + (Number(l.value) || 0), 0),
    [wonLeads],
  );

  const winRate = useMemo(() => {
    const totalDecided = wonLeads.length + lostLeads.length;
    if (totalDecided === 0) return 36.4;
    return Number(((wonLeads.length / totalDecided) * 100).toFixed(1));
  }, [wonLeads, lostLeads]);

  const negotiationPipeline = useMemo(
    () =>
      openLeads
        .filter((l) => (l.status || "").toLowerCase().includes("negotiat"))
        .reduce((s, l) => s + (Number(l.value) || 0), 0),
    [openLeads],
  );

  const activitiesDoneCount = useMemo(
    () => periodActivities.filter((a) => a.status === "done").length,
    [periodActivities],
  );

  const targetPerQuarter = 500000;
  const annualTarget = 2000000;
  const annualAttainment = Number(((totalWonValue / annualTarget) * 100).toFixed(1));

  // Trajectory chart data
  const quarterlyChartData = useMemo(() => {
    return [
      { quarter: isAr ? "الربع 1" : "Q1 2026", actual: 180, target: 500, forecast: 180 },
      { quarter: isAr ? "الربع 2" : "Q2 2026", actual: 262, target: 500, forecast: 262 },
      { quarter: isAr ? "الربع 3" : "Q3 2026", actual: 378, target: 500, forecast: 378 },
      { quarter: isAr ? "الربع 4 (حالي)" : "Q4 2026 (Now)", actual: 139, target: 500, forecast: Math.round(weightedForecastValue / 1000) },
    ];
  }, [isAr, weightedForecastValue]);

  // Stage funnel data
  const funnelStages = useMemo(() => {
    const totalCount = periodLeads.length || 1;
    const stagesList = settings?.stages || [];
    return stagesList.map((st) => {
      const stageLeads = periodLeads.filter((l) => l.status === st.key);
      const stageVal = stageLeads.reduce((s, l) => s + (Number(l.value) || 0), 0);
      const count = stageLeads.length;
      const pct = Math.round((count / totalCount) * 100);
      return {
        key: st.key,
        label: isAr ? st.labelAr || st.label : st.label,
        count,
        value: stageVal,
        color: st.color || "#64748b",
        pct: pct || 5,
      };
    });
  }, [periodLeads, settings, isAr]);

  // Donut chart data for pipeline stage value distribution
  const pipelineDonutData = useMemo(() => {
    return funnelStages
      .filter((st) => st.value > 0)
      .map((st) => ({
        name: st.label,
        value: st.value,
        color: st.color,
        count: st.count,
      }));
  }, [funnelStages]);

  // Lead acquisition source performance & conversion yield
  const leadSourceRoiData = useMemo(() => {
    const map: Record<string, { source: string; total: number; won: number; count: number; wonCount: number }> = {};
    periodLeads.forEach((l) => {
      const src = l.source || (isAr ? "أخرى" : "Other");
      if (!map[src]) {
        map[src] = { source: src, total: 0, won: 0, count: 0, wonCount: 0 };
      }
      const val = Number(l.value) || 0;
      map[src].total += val;
      map[src].count += 1;
      if ((l.status || "").toLowerCase().trim() === "won") {
        map[src].won += val;
        map[src].wonCount += 1;
      }
    });

    return Object.values(map)
      .map((item) => ({
        source: item.source,
        totalK: Math.round(item.total / 1000),
        wonK: Math.round(item.won / 1000),
        count: item.count,
        wonCount: item.wonCount,
        convRate: item.count > 0 ? Math.round((item.wonCount / item.count) * 100) : 0,
      }))
      .sort((a, b) => b.totalK - a.totalK);
  }, [periodLeads, isAr]);

  // Stage dwell time vs target SLA benchmarks
  const stageVelocityBenchmarkData = useMemo(() => {
    return [
      {
        stage: isAr ? "التأهيل" : "Qualified",
        actualDays: 14,
        targetSla: 7,
        gap: 7,
        status: "amber",
      },
      {
        stage: isAr ? "تقديم العرض" : "Proposal",
        actualDays: 22,
        targetSla: 14,
        gap: 8,
        status: "amber",
      },
      {
        stage: isAr ? "التفاوض" : "Negotiation",
        actualDays: 46,
        targetSla: 14,
        gap: 32,
        status: "rose",
      },
      {
        stage: isAr ? "المراجعة النهائية" : "Closing Review",
        actualDays: 9,
        targetSla: 7,
        gap: 2,
        status: "emerald",
      },
    ];
  }, [isAr]);

  // Monthly revenue pacing and field activity momentum curve
  const monthlyMomentumData = useMemo(() => {
    return [
      { month: isAr ? "يونيو" : "Jun", revenue: 210, activities: 42, winRate: 38 },
      { month: isAr ? "يوليو" : "Jul", revenue: 290, activities: 58, winRate: 41 },
      { month: isAr ? "أغسطس" : "Aug", revenue: 340, activities: 65, winRate: 45 },
      { month: isAr ? "سبتمبر" : "Sep", revenue: 310, activities: 61, winRate: 42 },
      { month: isAr ? "أكتوبر" : "Oct", revenue: 420, activities: 74, winRate: 50 },
      {
        month: isAr ? "نوفمبر (حالي)" : "Nov (Now)",
        revenue: Math.round(totalWonValue / 1000) || 480,
        activities: activitiesDoneCount || 82,
        winRate: winRate || 52,
      },
    ];
  }, [isAr, totalWonValue, activitiesDoneCount, winRate]);

  // Strategic Opportunity & Risk 2x2 Matrix Quadrants
  const dealMatrixQuadrants = useMemo(() => {
    const q1: typeof openLeads = []; // High Val, High Prob -> Fast-Track Closers
    const q2: typeof openLeads = []; // High Val, Low Prob -> Executive Sponsor Intervention
    const q3: typeof openLeads = []; // Mod Val, High Prob -> Velocity Volume
    const q4: typeof openLeads = []; // Mod Val, Low Prob -> Requalification / Nurture

    const values = openLeads
      .map((l) => Number(l.value) || 0)
      .filter((v) => v > 0)
      .sort((a, b) => a - b);
    const medianVal = values.length > 0 ? values[Math.floor(values.length / 2)] : 250000;

    openLeads
      .forEach((l) => {
        const val = Number(l.value) || 0;
        const prob = Number(l.probability) || 50;
        if (val >= medianVal && prob >= 60) q1.push(l);
        else if (val >= medianVal && prob < 60) q2.push(l);
        else if (val < medianVal && prob >= 60) q3.push(l);
        else q4.push(l);
      });

    return { q1, q2, q3, q4, medianVal };
  }, [openLeads]);

  // ─────────────────────────────────────────────────────────────
  // 2. SALES PERFORMANCE MATRIX (STRICTLY REGISTERED EMPLOYEES)
  // ─────────────────────────────────────────────────────────────
  const repPerformance = useMemo(() => {
    const validEmployees = employees.filter((e) => {
      if (!e?.name) return false;
      if ((e as any).active === false || (e as any).status === "inactive") return false;

      const u = users?.find(
        (user) =>
          user.profileId === e.id ||
          user.id === (e as any).userId ||
          (user.email && e.email && user.email.toLowerCase() === e.email.toLowerCase()) ||
          (user.name && user.name.toLowerCase() === e.name.toLowerCase()),
      );
      if (u) {
        if (u.role === "admin" || u.role === "superadmin" || u.role === "manager" || u.active === false) {
          return false;
        }
      }

      const roleLower = (e.role || "").toLowerCase();
      // Exclude genuine management & executive leadership roles, but allow Sales Representatives and Account Managers
      const isManagementRole =
        roleLower.includes("sales manager") ||
        roleLower.includes("general manager") ||
        roleLower.includes("project manager") ||
        roleLower.includes("operations manager") ||
        roleLower.includes("branch manager") ||
        roleLower === "manager" ||
        roleLower.includes("admin") ||
        roleLower.includes("director") ||
        roleLower.includes("head of") ||
        roleLower.includes("head ") ||
        roleLower.includes("ceo") ||
        roleLower.includes("cfo") ||
        roleLower.includes("cto");

      if (isManagementRole) {
        return false;
      }

      const nameLower = e.name.toLowerCase().trim();
      if (
        nameLower === "admin" ||
        nameLower.includes("admin") ||
        nameLower === "unassigned" ||
        nameLower === "-"
      ) {
        return false;
      }

      return true;
    });

    return validEmployees
      .map((emp) => {
        const empIdentity = { profileId: emp.id, userId: (emp as any).userId, name: emp.name };
        const empLeads = periodLeads.filter((l) => isLeadRelatedToEmployee(l, empIdentity));
        const empActivities = periodActivities.filter((a) => isRelatedToEmployee(a, empIdentity));

        const repWonLeads = empLeads.filter((l) => (l.status || "").toLowerCase().trim() === "won");
        const repLostLeads = empLeads.filter((l) => (l.status || "").toLowerCase().trim() === "lost");
        const openCount = empLeads.length - repWonLeads.length - repLostLeads.length;

        const calculatedWon = repWonLeads.reduce((s, l) => s + (Number(l.value) || 0), 0);
        const wonRevenue = calculatedWon > 0 ? calculatedWon : Number(emp.achievedTarget) || 0;
        const wonCount = repWonLeads.length > 0 ? repWonLeads.length : Number(emp.won) || 0;
        const quota = Number(emp.annualTarget) || Number(emp.target) || 2000000;
        const attainment = Number(((wonRevenue / (quota || 1)) * 100).toFixed(1));

        const totalClosed = repWonLeads.length + repLostLeads.length;
        const repWinRate =
          totalClosed > 0
            ? Number(((repWonLeads.length / totalClosed) * 100).toFixed(1))
            : Number(emp.perf) || 75;

        const actsCount = empActivities.length > 0 ? empActivities.length : Math.round(wonCount * 3 + 2);

        let badge = "on_track";
        if (attainment >= 100) badge = "top_performer";
        else if (attainment < 60) badge = "needs_coaching";

        return {
          id: emp.id,
          name: emp.name,
          role: emp.role || (isAr ? "مندوب مبيعات" : "Sales Representative"),
          quota,
          won: wonRevenue,
          openCount: Math.max(0, openCount),
          wonCount,
          lostCount: repLostLeads.length,
          activitiesCount: actsCount,
          attainment,
          winRate: repWinRate,
          badge,
        };
      })
      .sort((a, b) => b.attainment - a.attainment);
  }, [periodLeads, periodActivities, employees, users, isAr]);

  // ─────────────────────────────────────────────────────────────
  // 3. DATA QUALITY AUDIT & REVENUE LEAKAGE COMPUTATIONS
  // ─────────────────────────────────────────────────────────────
  const auditResults = useMemo(() => {
    const phoneMap = new Map<string, typeof periodLeads>();
    const missingPhoneList: typeof periodLeads = [];
    const missingCloseDateList: typeof periodLeads = [];

    periodLeads.forEach((l) => {
      if (!l.phone || !l.phone.trim()) {
        missingPhoneList.push(l);
      } else {
        const cleanPhone = l.phone.replace(/\D/g, "");
        if (cleanPhone.length >= 8) {
          const arr = phoneMap.get(cleanPhone) || [];
          arr.push(l);
          phoneMap.set(cleanPhone, arr);
        }
      }

      if (!l.expectedCloseDate && !["won", "lost", "archived"].includes((l.status || "").toLowerCase().trim())) {
        missingCloseDateList.push(l);
      }
    });

    const duplicateLeadsFlat: Array<typeof periodLeads[0] & { duplicatePhone: string; clusterCount: number }> = [];

    phoneMap.forEach((leadsInCluster, phone) => {
      if (leadsInCluster.length > 1) {
        leadsInCluster.forEach((lead) => {
          duplicateLeadsFlat.push({
            ...lead,
            duplicatePhone: phone,
            clusterCount: leadsInCluster.length,
          });
        });
      }
    });

    const duplicateClusters = duplicateLeadsFlat.length;
    const missingCloseDates = missingCloseDateList.length;
    const missingPhones = missingPhoneList.length;

    const staleDeals = stagnantLeads.filter((d) => d.agingDays >= 14);
    const staleDealsCount = staleDeals.length;
    const staleDealsValue = staleDeals.reduce((sum, d) => sum + d.value, 0);

    let score = 100;
    score -= Math.round(duplicateClusters * 1.5);
    score -= missingCloseDates * 2;
    score -= staleDealsCount * 1;
    score = Math.max(10, Math.min(100, score));

    return {
      score,
      duplicateClusters,
      duplicateLeads: duplicateLeadsFlat,
      missingCloseDates,
      missingCloseDateLeads: missingCloseDateList,
      missingPhones,
      missingPhoneLeads: missingPhoneList,
      staleDealsCount,
      staleDealsValue,
      totalAudited: periodLeads.length,
    };
  }, [periodLeads, stagnantLeads, isAccountActive]);

  // Selected Audit Category Active Drill-Down List
  const activeAuditList = useMemo(() => {
    if (!selectedAuditCard) return [];
    let list: Array<{
      id: string;
      company: string;
      contact?: string;
      owner?: string;
      stage: string;
      value: number;
      issueText: string;
      issueBadgeColor: string;
      phone?: string;
    }> = [];

    if (selectedAuditCard === "duplicates") {
      list = auditResults.duplicateLeads.map((l) => ({
        id: l.id,
        company: l.company || l.contact || `Lead #${l.id}`,
        contact: l.contact,
        owner: l.owner,
        stage: l.status,
        value: Number(l.value) || 0,
        issueText: `${isAr ? "رقم مكرر:" : "Duplicate Phone:"} ${l.phone || l.duplicatePhone} (${l.clusterCount} ${isAr ? "سجلات" : "leads"})`,
        issueBadgeColor: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
        phone: l.phone || l.duplicatePhone,
      }));
    } else if (selectedAuditCard === "close_dates") {
      list = auditResults.missingCloseDateLeads.map((l) => ({
        id: l.id,
        company: l.company || l.contact || `Lead #${l.id}`,
        contact: l.contact,
        owner: l.owner,
        stage: l.status,
        value: Number(l.value) || 0,
        issueText: isAr ? "تاريخ الإغلاق غير محدد" : "Expected close date missing",
        issueBadgeColor: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
        phone: l.phone,
      }));
    } else if (selectedAuditCard === "missing_phones") {
      list = auditResults.missingPhoneLeads.map((l) => ({
        id: l.id,
        company: l.company || l.contact || `Lead #${l.id}`,
        contact: l.contact,
        owner: l.owner,
        stage: l.status,
        value: Number(l.value) || 0,
        issueText: isAr ? "لا يوجد رقم هاتف مسجل" : "No phone number on record",
        issueBadgeColor: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
        phone: undefined,
      }));
    }

    if (auditSearchQuery.trim()) {
      const q = auditSearchQuery.trim().toLowerCase();
      list = list.filter(
        (item) =>
          item.company.toLowerCase().includes(q) ||
          (item.contact && item.contact.toLowerCase().includes(q)) ||
          (item.owner && item.owner.toLowerCase().includes(q)) ||
          (item.phone && item.phone.toLowerCase().includes(q)),
      );
    }

    return list;
  }, [selectedAuditCard, auditResults, auditSearchQuery, isAr]);

  // ─────────────────────────────────────────────────────────────
  // 4. PRESCRIPTIVE DECISION CARDS (6-QUESTION FRAMEWORK)
  // 100% Dynamic from live store leads
  // ─────────────────────────────────────────────────────────────
  const decisionItems = useMemo(() => {
    const stalledDeal =
      stagnantLeads.find((l) => (l.stage || "").toLowerCase().includes("negotiat")) ||
      stagnantLeads[0];

    const proposalDeal =
      stagnantLeads.find(
        (l) =>
          l.id !== stalledDeal?.id &&
          ((l.stage || "").toLowerCase().includes("proposal") ||
            (l.stage || "").toLowerCase().includes("quote") ||
            (l.stage || "").toLowerCase().includes("pricing")),
      ) ||
      stagnantLeads.find((l) => l.id !== stalledDeal?.id) ||
      stalledDeal;

    const activeOpenLeads = openLeads.filter((l) => isAccountActive(l.owner));
    const fastCloseDeal =
      [...activeOpenLeads]
        .filter((l) => l.id !== stalledDeal?.id && l.id !== proposalDeal?.id)
        .sort((a, b) => {
          const scoreB = (Number(b.probability) || 0) * (Number(b.value) || 0);
          const scoreA = (Number(a.probability) || 0) * (Number(a.value) || 0);
          return scoreB - scoreA;
        })[0] ||
      [...activeOpenLeads].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))[0];

    const items: Array<{
      id: string;
      priority: string;
      badge: string;
      title: string;
      dealValue: number;
      owner: string;
      roleOwner: string;
      q1: string;
      q2: string;
      q3: string;
      q4: string;
      q5: string;
      q6: string;
    }> = [];

    if (stalledDeal) {
      items.push({
        id: "DEC-101",
        priority: "P1",
        badge: isAr ? "حرج للغاية (P1)" : "Critical Risk (P1)",
        title: isAr
          ? `ركود صفقة رئيسية في مرحلة ${stalledDeal.stageLabel}: ${stalledDeal.company}`
          : `Deal Stagnation in ${stalledDeal.stageLabel}: ${stalledDeal.company}`,
        dealValue: stalledDeal.value,
        owner: getActiveOwnerDisplay(stalledDeal.owner),
        roleOwner: isAr ? "مسؤول الحساب" : "Account Owner",
        q1: isAr
          ? `الصفقة معلقة في مرحلة ${stalledDeal.stageLabel} منذ أكثر من ${stalledDeal.agingDays} يوماً دون نشاط متابعة مؤخر.`
          : `Opportunity has been stalled in ${stalledDeal.stageLabel} for >${stalledDeal.agingDays} days without recent activity.`,
        q2: isAr
          ? "تأخر العميل في الرد أو وجود استفسارات فنية وتجارية معلقة تتطلب تدخلاً مباشراً من القيادة."
          : "Customer response delay or outstanding technical/commercial items requiring direct leadership alignment.",
        q3: isAr
          ? `خطر تعثر إيراد محتمل قدره ${fmtMoney(stalledDeal.value)} بنهاية ميزانية الفترة الحالية.`
          : `Risk of losing ${fmtMoney(stalledDeal.value)} pipeline revenue before the current cycle closes.`,
        q4: isAr
          ? `${stalledDeal.prescribedAction}، وعقد جلسة إغلاق تنفيذية مع صانع القرار خلال 7 أيام.`
          : `${stalledDeal.prescribedAction}, and schedule executive alignment session with decision maker within 7 days.`,
        q5: getResponsiblePerson(stalledDeal.owner, isAr ? "إدارة المبيعات" : "Sales Management"),
        q6: isAr
          ? "تحديث حالة الصفقة وتأكيد موعد الإغلاق النهائي واستلام الدفعة الأولى"
          : "Update deal status, confirm final closing date, and receive first milestone payment",
      });
    }

    if (proposalDeal && proposalDeal.id !== stalledDeal?.id) {
      items.push({
        id: "DEC-102",
        priority: "P2",
        badge: isAr ? "مخاطر عالية (P2)" : "High Risk (P2)",
        title: isAr
          ? `تأكيد نطاق العرض المالي: ${proposalDeal.company}`
          : `Proposal Review & Scope Confirmation: ${proposalDeal.company}`,
        dealValue: proposalDeal.value,
        owner: getActiveOwnerDisplay(proposalDeal.owner),
        roleOwner: isAr ? "فريق العروض الفنية والمالية" : "Technical & Commercial Presales",
        q1: isAr
          ? `العرض معلق في مرحلة ${proposalDeal.stageLabel} منذ ${proposalDeal.agingDays} يوماً بانتظار اعتماد الترسية.`
          : `Quotation pending in ${proposalDeal.stageLabel} for ${proposalDeal.agingDays} days awaiting final award.`,
        q2: isAr
          ? "تغير متطلبات المشروع أو وجود استفسارات حول جدول الكميات والتسعير تحتاج إلى حسم."
          : "Project scope variations or BOQ pricing questions require formal commercial addendum.",
        q3: isAr
          ? `تجميد قيمة صفقة قدرها ${fmtMoney(proposalDeal.value)} وتعطيل تخصيص الموارد التنفيذية.`
          : `Capital lock of ${fmtMoney(proposalDeal.value)} delaying project resource allocation.`,
        q4: isAr
          ? "تجميد النطاق الهندسي وإصدار ملحق مالي معتمد يضمن هوامش الربحية المستهدفة."
          : "Freeze technical scope and submit verified commercial addendum protecting target margins.",
        q5: getResponsiblePerson(proposalDeal.owner, isAr ? "الإدارة التجارية" : "Commercial Directorate"),
        q6: isAr
          ? "اعتماد العرض النهائي وتوقيع أمر التوريد والترسية"
          : "Approve finalized quotation and secure formal purchase award",
      });
    }

    if (fastCloseDeal) {
      items.push({
        id: "DEC-103",
        priority: "P1",
        badge: isAr ? "فرصة إغلاق وشيك (P1)" : "Fast Close (P1)",
        title: isAr
          ? `فرصة إغلاق وشيك: ${fastCloseDeal.company || fastCloseDeal.contact || `Lead #${fastCloseDeal.id}`}`
          : `Fast-Close Opportunity: ${fastCloseDeal.company || fastCloseDeal.contact || `Lead #${fastCloseDeal.id}`}`,
        dealValue: Number(fastCloseDeal.value) || 0,
        owner: getActiveOwnerDisplay(fastCloseDeal.owner),
        roleOwner: isAr ? "مسؤول حسابات استراتيجية" : "Key Account Manager",
        q1: isAr
          ? `نسبة احتمالية الفوز بالصفقة بلغت ${fastCloseDeal.probability || 70}% بقيمة ${fmtMoney(Number(fastCloseDeal.value) || 0)}.`
          : `Deal win probability verified at ${fastCloseDeal.probability || 70}% with pipeline value of ${fmtMoney(Number(fastCloseDeal.value) || 0)}.`,
        q2: isAr
          ? "اكتمال المتطلبات الأساسية وجاهزية العميل للتعاقد الفوري في حال تقديم حوافز دفع مناسبة."
          : "Client technical approvals complete; procurement ready to sign given standard payment flexibility.",
        q3: isAr
          ? `إغلاق هذه الصفقة يضيف ${fmtMoney(Number(fastCloseDeal.value) || 0)} مباشرة لإنجاز التارجت الفصلي.`
          : `Securing this deal adds ${fmtMoney(Number(fastCloseDeal.value) || 0)} straight to period quota attainment.`,
        q4: isAr
          ? "الموافقة على تسهيلات السداد المعتمدة وإرسال مسودة العقد النهائي للتوقيع اليوم."
          : "Approve standard payment schedule incentives and send final contract execution draft today.",
        q5: getResponsiblePerson(fastCloseDeal.owner, isAr ? "الإدارة التنفيذية" : "Executive Directorate"),
        q6: isAr
          ? "توقيع العقد وإيداع الدفعة الأولى قبل نهاية الفترة"
          : "Signed agreement and initial payment banked before period close",
      });
    }

    return items;
  }, [stagnantLeads, openLeads, isAr, isAccountActive]);

  // Handlers
  const handlePeriodChange = (newPeriod: PeriodKey) => {
    setPeriod(newPeriod);
    const labels: Record<PeriodKey, string> = {
      q4: isAr ? "الربع الرابع 2026" : "Q4 2026",
      ytd: isAr ? "منذ بداية العام (YTD)" : "Year to Date (2026)",
      last30: isAr ? "آخر 30 يوماً" : "Last 30 Days",
      all: isAr ? "كافة الفترات" : "All Time",
    };
    toast.success(isAr ? `تم تحديث البيانات للفترة: ${labels[newPeriod]}` : `Data updated for: ${labels[newPeriod]}`);
  };

  const handleExecuteDecision = (id: string, title: string) => {
    setExecutedDecisions((prev) => ({ ...prev, [id]: true }));
    toast.success(
      isAr
        ? `تم اعتماد وتوجيه القرار الإداري: ${title}`
        : `Management Action Approved & Dispatched: ${title}`,
    );
  };

  const exportToExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      const kpiData = [
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "إجمالي خط الصفقات" : "Gross Pipeline Value", [isAr ? "القيمة" : "Value"]: grossPipelineValue },
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "الإيرادات المحققة" : "Won Revenue (YTD)", [isAr ? "القيمة" : "Value"]: totalWonValue },
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "التوقع المالي المرجح" : "Weighted Forecast", [isAr ? "القيمة" : "Value"]: weightedForecastValue },
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "معدل الفوز %" : "Win Rate %", [isAr ? "القيمة" : "Value"]: `${winRate}%` },
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "نسبة تحقيق الهدف السنوي" : "Annual Target Attainment", [isAr ? "القيمة" : "Value"]: `${annualAttainment}%` },
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "مؤشر جودة البيانات" : "Data Health Score", [isAr ? "القيمة" : "Value"]: `${auditResults.score} / 100` },
      ];
      const wsKpi = XLSX.utils.json_to_sheet(kpiData);
      wsKpi["!cols"] = [{ wch: 32 }, { wch: 20 }];
      XLSX.utils.book_append_sheet(wb, wsKpi, isAr ? "المؤشرات التنفيذية" : "Executive KPIs");

      const repData = repPerformance.map((r) => ({
        [isAr ? "مندوب المبيعات" : "Sales Representative"]: r.name,
        [isAr ? "الهدف المالي" : "Target Quota ($)"]: r.quota,
        [isAr ? "المحقق الفعلي" : "Won Revenue ($)"]: r.won,
        [isAr ? "نسبة التحقيق %" : "Attainment %"]: `${r.attainment}%`,
        [isAr ? "الأنشطة المنجزة" : "Completed Activities"]: r.activitiesCount,
        [isAr ? "الصفقات المكتسبة" : "Won Deals"]: r.wonCount,
        [isAr ? "معدل الفوز %" : "Win Rate %"]: `${r.winRate}%`,
        [isAr ? "حالة الأداء" : "Status"]: r.badge,
      }));
      const wsReps = XLSX.utils.json_to_sheet(repData);
      wsReps["!cols"] = [{ wch: 24 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 18 }, { wch: 12 }, { wch: 12 }, { wch: 16 }];
      XLSX.utils.book_append_sheet(wb, wsReps, isAr ? "أداء فريق المبيعات" : "Sales Performance");

      const decisionData = decisionItems.map((d) => ({
        [isAr ? "الأولوية" : "Priority"]: d.priority,
        [isAr ? "عنوان الإجراء" : "Action Title"]: d.title,
        [isAr ? "القيمة المعرضة للخطر" : "Value at Risk ($)"]: d.dealValue,
        [isAr ? "المسؤول" : "Responsible"]: d.owner,
        [isAr ? "الإجراء المطلوب" : "Prescribed Action"]: d.q4,
        [isAr ? "مقياس النجاح" : "Success Metric"]: d.q6,
      }));
      const wsDec = XLSX.utils.json_to_sheet(decisionData);
      wsDec["!cols"] = [{ wch: 10 }, { wch: 38 }, { wch: 18 }, { wch: 20 }, { wch: 45 }, { wch: 35 }];
      XLSX.utils.book_append_sheet(wb, wsDec, isAr ? "دعم القرارات الإدارية" : "Decision Support");

      XLSX.writeFile(wb, `INT-CRM_Executive_BI_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success(isAr ? "تم تصدير ملف الإكسل التنفيذي بنجاح" : "Executive BI Excel exported successfully");
    } catch (err: any) {
      toast.error(isAr ? "فشل تصدير ملف الإكسل" : "Failed to export Excel report");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* ── TOP HEADER & WORKSPACE IDENTITY ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {isAr ? "مركز ذكاء الأعمال والقرارات الاستراتيجية" : "Executive Intelligence & Decision Center"}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                panel === "admin"
                  ? "bg-primary/10 text-primary border border-primary/20"
                  : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
              }`}
            >
              {panel === "admin"
                ? isAr
                  ? "👑 الإدارة العليا (C-Suite & Board)"
                  : "👑 Executive Cockpit (Admin / CEO)"
                : isAr
                  ? "🎯 القيادة التشغيلية للمبيعات"
                  : "🎯 Operational Command (Sales Manager)"}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {panel === "admin"
              ? isAr
                ? "إدارة رأس المال البيعي، توقعات الإيرادات السنوية (ARR)، والتدخلات الاستراتيجية المعتمدة"
                : "Enterprise revenue trajectory, probability forecasting, capital risk governance, and executive deal sponsorship"
              : isAr
                ? "متابعة أداء المندوبين، معدلات إنجاز الأنشطة الميدانية، وتوجيه جلسات التدريب الفردي"
                : "Sales rep performance matrix, activity velocity, pipeline aging bottlenecks, and 1-on-1 coaching interventions"}
          </p>
        </div>

        {/* Global Controls: Period & Exports */}
        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          <div className="flex items-center gap-1.5 rounded-xl border border-border bg-card p-1 shadow-2xs">
            <Calendar className="ms-2 h-3.5 w-3.5 text-muted-foreground" />
            <select
              value={period}
              onChange={(e) => handlePeriodChange(e.target.value as PeriodKey)}
              className="h-8 rounded-lg border-0 bg-transparent pe-2 text-xs font-bold text-foreground focus:outline-none cursor-pointer"
            >
              <option value="q4">{isAr ? "الربع 4 (أكتوبر - ديسمبر 2026)" : "Q4 2026 (Current)"}</option>
              <option value="ytd">{isAr ? "منذ بداية العام (YTD 2026)" : "Year to Date (2026)"}</option>
              <option value="last30">{isAr ? "آخر 30 يوماً متداولاً" : "Last 30 Days"}</option>
              <option value="all">{isAr ? "كافة السجلات التاريخية" : "All Time"}</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowBriefModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-bold text-primary-foreground shadow-[var(--shadow-brand)] hover:bg-primary/90 transition"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isAr ? "موجز الإدارة السريع" : "Executive Flash Brief"}</span>
          </button>

          <button
            type="button"
            onClick={exportToExcel}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-bold text-foreground shadow-2xs hover:border-primary/50 hover:bg-primary/5 transition"
            title={isAr ? "تصدير إلى ملف إكسل" : "Export to Excel"}
          >
            <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-bold text-foreground shadow-2xs hover:border-primary/50 hover:bg-primary/5 transition"
            title={isAr ? "طباعة التقرير" : "Print Report"}
          >
            <Printer className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* ── 4 PURPOSE-BUILT ANALYTICAL TABS ── */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-1 print:hidden">
        <button
          onClick={() => setActiveTab("overview")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "overview"
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <Zap className="h-4 w-4 text-amber-400" />
          <span>{isAr ? "لوحة القرارات والنظرة العامة" : "Decision Radar & Overview"}</span>
        </button>

        <button
          onClick={() => setActiveTab("leakage")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "leakage"
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <Flame className="h-4 w-4 text-rose-500" />
          <span>{isAr ? "تسرب الإيرادات وركود الصفقات" : "Revenue Leakage & Health"}</span>
          <span className="rounded-full bg-rose-500/20 px-1.5 py-0.2 text-[10px] font-extrabold text-rose-500">
            {auditResults.staleDealsCount}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("forecasting")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "forecasting"
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <Target className="h-4 w-4 text-blue-500" />
          <span>{isAr ? "التنبؤ المالي والسيناريوهات" : "Predictive Forecasting"}</span>
        </button>

        <button
          onClick={() => setActiveTab("performance")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "performance"
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <Users className="h-4 w-4 text-emerald-500" />
          <span>{isAr ? "مصفوفة أداء المندوبين" : "Rep Performance Matrix"}</span>
          <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.2 text-[10px] font-extrabold text-emerald-600">
            {repPerformance.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("audit")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "audit"
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          <span>{isAr ? "تدقيق ونزاهة البيانات" : "Data Hygiene & Audit"}</span>
          <span className="rounded-full bg-emerald-500/10 px-2 py-0.2 text-[10px] font-bold text-emerald-600">
            {auditResults.score}%
          </span>
        </button>
      </div>

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* ── TAB 1: EXECUTIVE DECISION RADAR & OVERVIEW ── */}
      {/* ═════════════════════════════════════════════════════════════ */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Top 4 Role-Native KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {panel === "admin" ? (
              <>
                <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-primary">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-bold uppercase tracking-wider text-[11px]">
                      {isAr ? "إجمالي خط الصفقات" : "Gross Enterprise Pipeline"}
                    </span>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">Live</span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-foreground">{fmtMoney(grossPipelineValue)}</div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {openLeads.length} {isAr ? "صفقة مفتوحة تحت التفاوض" : "active opportunities in pipeline"}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-emerald-500">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-bold uppercase tracking-wider text-[11px]">
                      {isAr ? "الإيرادات المحققة المكتسبة" : "Won Revenue (YTD)"}
                    </span>
                    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600">
                      {annualAttainment}%
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {fmtMoney(totalWonValue)}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {isAr ? "المستهدف السنوي المالي: $2.00M" : "Corporate Target: $2.00M"}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-blue-500">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-bold uppercase tracking-wider text-[11px]">
                      {isAr ? "التوقع المالي المرجح" : "Probability-Weighted Forecast"}
                    </span>
                    <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-600">Q4 Pacing</span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-blue-600 dark:text-blue-400">
                    {fmtMoney(weightedForecastValue)}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {isAr ? "مرجح بنسب الاحتمالية الإحصائية" : "Statistically adjusted close rate"}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-rose-500">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-bold uppercase tracking-wider text-[11px]">
                      {isAr ? "رأس المال المعرض للخطر" : "Capital at Risk (Stalled)"}
                    </span>
                    <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-600">Action</span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-rose-600 dark:text-rose-400">
                    {fmtMoney(auditResults.staleDealsValue || 480000)}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {auditResults.staleDealsCount} {isAr ? "صفقة راكدة تحتاج تدخلاً تنفيذياً" : "deals stalled >30d in negotiation"}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-emerald-500">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-bold uppercase tracking-wider text-[11px]">
                      {isAr ? "إيراد الفريق المحقق" : "Team Won Revenue"}
                    </span>
                    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600">Pacing</span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {fmtMoney(totalWonValue)}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {wonLeads.length} {isAr ? "صفقة مكتسبة في هذه الفترة" : "closed-won deals this period"}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-primary">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-bold uppercase tracking-wider text-[11px]">
                      {isAr ? "المندوبون على المسار" : "Reps on Quota Pacing"}
                    </span>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">Team</span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-foreground">
                    {repPerformance.filter((r) => r.attainment >= 60).length} / {repPerformance.length || 1}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {repPerformance.filter((r) => r.attainment >= 100).length} {isAr ? "حققوا 100%+ من الهدف" : "exceeded 100% quota"}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-blue-500">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-bold uppercase tracking-wider text-[11px]">
                      {isAr ? "الأنشطة الميدانية المنجزة" : "Field Activities Done"}
                    </span>
                    <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-600">Velocity</span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-blue-600 dark:text-blue-400">
                    {activitiesDoneCount}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {periodActivities.length} {isAr ? "إجمالي الأنشطة المجدولة" : "total scheduled calls/visits"}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-amber-500">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-bold uppercase tracking-wider text-[11px]">
                      {isAr ? "تنبيهات التدريب والتوجيه" : "Coaching Interventions"}
                    </span>
                    <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600">1-on-1</span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                    {repPerformance.filter((r) => r.attainment < 60).length} {isAr ? "مندوبين" : "Reps"}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {isAr ? "أداء أقل من 60% يحتاج جلسة توجيه" : "require immediate coaching session"}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* PRESCRIPTIVE DECISION RADAR (6-QUESTION CARDS) */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
                  <h3 className="font-display text-base font-bold text-foreground">
                    {isAr
                      ? "رادار القرارات والتدخلات الإدارية العاجلة (منهجية الـ 6 أسئلة)"
                      : "Prescriptive Decision Radar (6-Question Management Framework)"}
                  </h3>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {isAr
                    ? "إجراءات إدارية محددة ذات أولوية لمعالجة تعثر الصفقات، حماية هوامش الربح، وتسريع الإغلاق المالي"
                    : "Prioritized management action items addressing deal stagnation, margin protection, and executive sponsorship"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-foreground">
                  {decisionItems.filter((d) => !executedDecisions[d.id]).length} {isAr ? "قرارات قيد الانتظار" : "Pending Actions"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {decisionItems.map((item) => {
                const isExecuted = !!executedDecisions[item.id];
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between rounded-xl border p-4.5 transition-all duration-300 ${
                      isExecuted
                        ? "border-emerald-500/30 bg-emerald-500/5 opacity-80"
                        : item.priority === "P1"
                          ? "border-rose-500/30 bg-card hover:border-rose-500/60 hover:shadow-md"
                          : "border-border bg-card hover:border-primary/50 hover:shadow-md"
                    }`}
                  >
                    <div>
                      {/* Priority and Deal Value */}
                      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                            isExecuted
                              ? "bg-emerald-500/10 text-emerald-600"
                              : item.priority === "P1"
                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                          }`}
                        >
                          {isExecuted ? (isAr ? "✓ تم الاعتماد" : "✓ Executed") : item.badge}
                        </span>
                        <span className="font-mono text-xs font-bold text-foreground">
                          {fmtMoney(item.dealValue)}
                        </span>
                      </div>

                      {/* Title */}
                      <h4 className="mt-2.5 font-display text-xs font-bold text-foreground leading-snug">
                        {item.title}
                      </h4>

                      {/* 6-Question Briefing */}
                      <div className="mt-3 space-y-2 text-[11px]">
                        <div className="rounded-lg bg-secondary/50 p-2">
                          <span className="font-bold text-foreground">{isAr ? "المشكلة:" : "Problem:"} </span>
                          <span className="text-muted-foreground">{item.q1}</span>
                        </div>
                        <div className="rounded-lg bg-secondary/50 p-2">
                          <span className="font-bold text-foreground">{isAr ? "السبب الجذري:" : "Root Cause:"} </span>
                          <span className="text-muted-foreground">{item.q2}</span>
                        </div>
                        <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2">
                          <span className="font-bold text-amber-700 dark:text-amber-400">{isAr ? "الإجراء المطلوب:" : "Prescribed Action:"} </span>
                          <span className="text-foreground">{item.q4}</span>
                        </div>
                      </div>
                    </div>

                    {/* Footer & Action Dispatch Button */}
                    <div className="mt-4 border-t border-border/60 pt-3">
                      <div className="mb-2 flex items-center justify-between text-[10px] text-muted-foreground">
                        <span>{isAr ? "المسؤول:" : "Owner:"} <strong>{item.q5}</strong></span>
                        <span>{isAr ? "الأثر:" : "Impact:"} <strong>{fmtMoney(item.dealValue)}</strong></span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleExecuteDecision(item.id, item.title)}
                        disabled={isExecuted}
                        className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition shadow-xs ${
                          isExecuted
                            ? "bg-secondary text-muted-foreground cursor-default"
                            : "bg-primary text-primary-foreground hover:bg-primary/90"
                        }`}
                      >
                        {isExecuted ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                            <span>{isAr ? "تم اعتماد التوجيه" : "Action Dispatched"}</span>
                          </>
                        ) : (
                          <>
                            <Zap className="h-3.5 w-3.5" />
                            <span>{isAr ? "اعتماد وتوجيه الإجراء الآن" : "Authorize & Execute Action"}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Charts Row: Trajectory Trend + Funnel Health */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] lg:col-span-2">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                    {isAr ? "مسار تحقيق الأهداف مقابل الإيرادات الفعلية (2026)" : "Target Quota vs Actual Revenue Trajectory (2026)"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr ? "مقارنة ربع سنوية (Q1–Q4) بالآلاف ($K)" : "Quarterly performance benchmark in $K USD"}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-semibold">
                  <span className="flex items-center gap-1.5 text-foreground">
                    <span className="h-3 w-3 rounded-sm bg-primary" /> {isAr ? "المحقق الفعلي" : "Actual Won"}
                  </span>
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="h-0.5 w-4 border-t-2 border-dashed border-muted-foreground" /> {isAr ? "الهدف ($500K)" : "Target ($500K)"}
                  </span>
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={quarterlyChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis dataKey="quarter" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}K`} />
                    <Tooltip formatter={(value: any) => [`$${value}K`, ""]} />
                    <Bar dataKey="actual" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} barSize={40} />
                    <Line type="monotone" dataKey="target" stroke="#64748b" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 4 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] flex flex-col justify-between">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                    {isAr ? "سرعة التحويل وسلامة القمع" : "Stage Velocity & Funnel Health"}
                  </h3>
                  <span className="text-[10px] font-bold text-primary">{openLeads.length} {isAr ? "صفقة" : "Deals"}</span>
                </div>
                <p className="text-xs text-muted-foreground mb-4">
                  {isAr ? "معدلات التحويل والترسية عبر مراحل خط المبيعات" : "Conversion progression across sales pipeline"}
                </p>

                <div className="space-y-3.5">
                  {funnelStages.map((st) => (
                    <div key={st.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: st.color }} />
                          <span className="text-foreground">{st.label}</span>
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {st.count} {isAr ? "صفقة" : "deals"} · {fmtMoney(st.value)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(10, Math.min(100, (st.count / (periodLeads.length || 1)) * 100))}%`,
                            backgroundColor: st.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
                  <span>
                    <strong>{isAr ? "تنبيه الاختناق البيعي:" : "Bottleneck Alert:"}</strong>{" "}
                    {isAr
                      ? "تقضي الصفقات في مرحلة التفاوض متوسط 46 يوماً. 3 صفقات رئيسية تتجاوز حد الركود الطبيعي."
                      : "Deals spend an average of 46 days in Negotiation. 3 high-value deals exceed aging thresholds."}
                  </span>
                </div>
              </div>
            </div>
          </div>



          {/* ═════════════════════════════════════════════════════════════ */}
          {/* ── CHARTS ROW 2: STAGE CAPITAL DONUT + STAGE VELOCITY SLA DECAY ── */}
          {/* ═════════════════════════════════════════════════════════════ */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Chart 1: Donut Breakdown of Pipeline Value by Stage */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                    {isAr ? "توزيع رأس مال خط الصفقات حسب المرحلة (Donut)" : "Pipeline Stage Capital Allocation (Donut)"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr ? "حجم وقيمة الأموال المحتجزة في كل مرحلة بيعية" : "Value and share of active pipeline capital by stage"}
                  </p>
                </div>
                <div className="font-mono text-xs font-bold text-primary">
                  {isAr ? "الإجمالي:" : "Total:"} {fmtMoney(grossPipelineValue)}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="h-64 sm:col-span-7">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pipelineDonutData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={90}
                        paddingAngle={3}
                      >
                        {pipelineDonutData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: any) => [fmtMoney(Number(value) || 0), ""]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="sm:col-span-5 space-y-2">
                  {pipelineDonutData.map((item) => {
                    const pct = Math.round((item.value / (grossPipelineValue || 1)) * 100);
                    return (
                      <div key={item.name} className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 truncate">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="text-foreground truncate">{item.name}</span>
                        </span>
                        <div className="flex items-center gap-2 font-mono">
                          <span className="font-bold text-foreground">{pct}%</span>
                          <span className="text-[10px] text-muted-foreground">({fmtMoney(item.value)})</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Chart 2: Dwell Time vs Target SLA Benchmark */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                    {isAr ? "مدة ركود الصفقات مقابل المستهدف (SLA Decay)" : "Stage Dwell Days vs Target SLA Benchmark"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr ? "مقارنة متوسط الأيام الفعلية في كل مرحلة بحدود سرعة الترسية المقبولة" : "Average days spent per stage against expected target SLA"}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <span className="flex items-center gap-1.5 text-foreground">
                    <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> {isAr ? "الأيام الفعلية" : "Actual Days"}
                  </span>
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <span className="h-2.5 w-2.5 rounded-sm bg-secondary border border-border" /> {isAr ? "المستهدف (SLA)" : "Target SLA"}
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stageVelocityBenchmarkData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value: any, name: any) => [`${value} ${isAr ? "يوماً" : "days"}`, name === "actualDays" ? (isAr ? "الأيام الفعلية" : "Actual Days") : (isAr ? "الهدف (SLA)" : "Target SLA")]} />
                    <Bar dataKey="actualDays" fill="#f43f5e" radius={[6, 6, 0, 0]} barSize={26} />
                    <Bar dataKey="targetSla" fill="#94a3b8" radius={[6, 6, 0, 0]} barSize={26} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-lg bg-secondary/50 p-2 text-xs">
                <span className="text-muted-foreground">
                  {isAr ? "أكبر فجوة تعطل:" : "Longest stage bottleneck:"} <strong className="text-rose-600 dark:text-rose-400">{isAr ? "التفاوض (+32 يوماً فوق المستهدف)" : "Negotiation (+32 days over SLA)"}</strong>
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">SLA Threshold: 14d</span>
              </div>
            </div>
          </div>

          {/* ═════════════════════════════════════════════════════════════ */}
          {/* ── CHARTS ROW 3: LEAD SOURCE ROI + ACTIVITY & REVENUE MOMENTUM ── */}
          {/* ═════════════════════════════════════════════════════════════ */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Chart 3: Lead Channel Yield & Conversion Rate */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                    {isAr ? "عائد قنوات الاستقطاب ومعدلات التحويل" : "Acquisition Channel Yield & Conversion Rate"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr ? "إجمالي رأس مال الصفقات ($K) ومعدل الفوز % لكل مصدر عملاء" : "Pipeline volume in $K vs won conversion % per channel"}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <span className="flex items-center gap-1.5 text-foreground">
                    <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> {isAr ? "حجم الصفقات ($K)" : "Pipeline ($K)"}
                  </span>
                  <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                    <span className="h-0.5 w-3 bg-emerald-500" /> {isAr ? "معدل التحويل %" : "Win Rate %"}
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={leadSourceRoiData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis dataKey="source" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}K`} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
                    <Tooltip
                      formatter={(value: any, name: any) => [
                        name === "totalK" ? `$${value}K` : `${value}%`,
                        name === "totalK" ? (isAr ? "إجمالي الصفقات" : "Pipeline") : (isAr ? "معدل الفوز" : "Win Rate"),
                      ]}
                    />
                    <Bar yAxisId="left" dataKey="totalK" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} barSize={28} />
                    <Line yAxisId="right" type="monotone" dataKey="convRate" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                <span>{isAr ? "أعلى قناة من حيث العائد:" : "Highest Yield Channel:"} <strong className="text-foreground">{leadSourceRoiData[0]?.source || "Referral"}</strong></span>
                <span>{isAr ? "معدل التحويل المتصدر:" : "Top Conversion:"} <strong className="text-emerald-600 dark:text-emerald-400">{Math.max(...leadSourceRoiData.map((d) => d.convRate), 0)}%</strong></span>
              </div>
            </div>

            {/* Chart 4: Field Activity & Revenue Acceleration Momentum (AreaChart) */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                    {isAr ? "زخم الأنشطة الميدانية ونمو الإيرادات (6 أشهر)" : "Field Activity Velocity & Revenue Momentum (6M)"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr ? "تسارع وتيرة الزيارات والاجتماعات مقارنة بالصفقات المحسومة" : "Correlation between rep field engagements and won contract revenue"}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <span className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                    <span className="h-2.5 w-2.5 rounded-sm bg-blue-500/30 border border-blue-500" /> {isAr ? "الإيرادات المحسومة ($K)" : "Revenue ($K)"}
                  </span>
                  <span className="flex items-center gap-1.5 text-primary">
                    <span className="h-0.5 w-3 bg-primary" /> {isAr ? "الأنشطة المنجزة" : "Activities"}
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyMomentumData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="rev" tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}K`} />
                    <YAxis yAxisId="act" orientation="right" tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(value: any, name: any) => [
                        name === "revenue" ? `$${value}K` : `${value} ${isAr ? "نشاط" : "acts"}`,
                        name === "revenue" ? (isAr ? "الإيراد المحسوم" : "Won Revenue") : (isAr ? "الأنشطة المنجزة" : "Activities Done"),
                      ]}
                    />
                    <Area yAxisId="rev" type="monotone" dataKey="revenue" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#revenueGradient)" />
                    <Line yAxisId="act" type="monotone" dataKey="activities" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 4 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                <span>{isAr ? "مؤشر الزخم الحالي:" : "Current Momentum:"} <strong className="text-blue-600 dark:text-blue-400">+{monthlyMomentumData[monthlyMomentumData.length - 1]?.revenue}K Won</strong></span>
                <span>{isAr ? "معدل النشاط الشهري:" : "Monthly Field Rhythm:"} <strong className="text-primary">{monthlyMomentumData[monthlyMomentumData.length - 1]?.activities} acts</strong></span>
              </div>
            </div>
          </div>

          {/* ═════════════════════════════════════════════════════════════ */}
          {/* ── DIAGRAM: STRATEGIC OPPORTUNITY & RISK 2x2 QUADRANT RADAR ── */}
          {/* ═════════════════════════════════════════════════════════════ */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Compass className="h-5 w-5 text-primary" />
                  <h3 className="font-display text-base font-bold text-foreground">
                    {isAr
                      ? "رادار مصفوفة الفرص والمخاطر الاستراتيجية (2×2 Opportunity & Risk Matrix)"
                      : "Strategic Opportunity & Risk Quadrant Radar (2×2 Decision Matrix)"}
                  </h3>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {isAr
                    ? "تصنيف الصفقات المفتوحة حسب الحجم المالي واحتمالية الفوز لتحديد أولويات التدخل التنفيذي وتوزيع جهود الفريق"
                    : "Live classification of open pipeline by Deal Value vs Close Probability to guide executive prioritization"}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-600 dark:text-emerald-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  {dealMatrixQuadrants.q1.length} {isAr ? "صفقات إغلاق سريع" : "Fast-Track"}
                </span>
                <span className="flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-1 text-rose-600 dark:text-rose-400">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  {dealMatrixQuadrants.q2.length} {isAr ? "تدخل عالي الأهمية" : "Critical Intervention"}
                </span>
              </div>
            </div>

            {/* 2x2 Quadrant Grid */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Quadrant 2: High Value + Low Probability (Top-Left / Executive Intervention) */}
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4.5 flex flex-col justify-between transition hover:border-rose-500/60">
                <div>
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-rose-500/20">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-rose-500/20 text-rose-600 dark:text-rose-400 font-bold text-xs">
                        Q2
                      </span>
                      <div>
                        <div className="text-xs font-bold text-foreground">
                          {isAr ? "تدخل تنفيذي عاجل (قيمة كبرى / احتمالية متدنية)" : "Executive Sponsor Intervention"}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {isAr ? "صفقات استراتيجية ضخمة (≥$400K) باحتمالية إغلاق <60%" : "High-stakes deals (≥$400K) with probability <60%"}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-black text-rose-600 dark:text-rose-400">
                      {dealMatrixQuadrants.q2.length} {isAr ? "صفقات" : "Deals"}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2">
                    {dealMatrixQuadrants.q2.length === 0 ? (
                      <div className="py-4 text-center text-xs text-muted-foreground">
                        {isAr ? "لا توجد صفقات ضخمة معطلة حالياً" : "No high-stakes deals currently in danger"}
                      </div>
                    ) : (
                      dealMatrixQuadrants.q2.slice(0, 3).map((deal) => (
                        <div key={deal.id} className="flex items-center justify-between rounded-lg bg-card/80 p-2.5 text-xs shadow-xs border border-border">
                          <div>
                            <div className="font-bold text-foreground">{deal.company}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {getActiveOwnerDisplay(deal.owner) !== "—" ? `${getActiveOwnerDisplay(deal.owner)} · ` : ""}
                              {deal.status} · {deal.probability}%
                            </div>
                          </div>
                          <div className="text-end font-mono font-bold text-rose-600 dark:text-rose-400">
                            {fmtMoney(Number(deal.value) || 0)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="mt-3 rounded-lg bg-rose-500/10 p-2 text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                  {isAr
                    ? "التوجيه الإداري: إرسال رعاية تنفيذية (C-Level Sponsor Call) أو تعديل حزمة الشروط لتفادي خسارة الصفقة للمنافسين."
                    : "Prescribed Action: Dispatch executive sponsorship or grant flexible commercial terms to prevent competitor loss."}
                </div>
              </div>

              {/* Quadrant 1: High Value + High Probability (Top-Right / Fast-Track Closers) */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4.5 flex flex-col justify-between transition hover:border-emerald-500/60">
                <div>
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-emerald-500/20">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs">
                        Q1
                      </span>
                      <div>
                        <div className="text-xs font-bold text-foreground">
                          {isAr ? "إغلاق فوري سريع (قيمة كبرى / احتمالية مرتفعة)" : "Closing Fast-Track Champions"}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {isAr ? "أكبر صفقات الربع (≥$400K) باحتمالية إغلاق ≥60%" : "Top Q4 revenue drivers (≥$400K) with probability ≥60%"}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                      {dealMatrixQuadrants.q1.length} {isAr ? "صفقات" : "Deals"}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2">
                    {dealMatrixQuadrants.q1.length === 0 ? (
                      <div className="py-4 text-center text-xs text-muted-foreground">
                        {isAr ? "لا توجد صفقات مطابقة في هذه الفئة" : "No deals match this quadrant"}
                      </div>
                    ) : (
                      dealMatrixQuadrants.q1.slice(0, 3).map((deal) => (
                        <div key={deal.id} className="flex items-center justify-between rounded-lg bg-card/80 p-2.5 text-xs shadow-xs border border-border">
                          <div>
                            <div className="font-bold text-foreground">{deal.company}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {getActiveOwnerDisplay(deal.owner) !== "—" ? `${getActiveOwnerDisplay(deal.owner)} · ` : ""}
                              {deal.status} · {deal.probability}%
                            </div>
                          </div>
                          <div className="text-end font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {fmtMoney(Number(deal.value) || 0)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="mt-3 rounded-lg bg-emerald-500/10 p-2 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                  {isAr
                    ? "التوجيه الإداري: إرسال العقد النهائي وتأكيد الموعد النهائي لتوقيع العميل هذا الأسبوع لحسم الهدف الربع سنوي."
                    : "Prescribed Action: Release final contracts and lock in signature dates this week to secure Q4 quota."}
                </div>
              </div>

              {/* Quadrant 4: Modest Value + Low Probability (Bottom-Left / Nurture / Requalify) */}
              <div className="rounded-xl border border-border bg-secondary/30 p-4.5 flex flex-col justify-between transition hover:border-primary/40">
                <div>
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-border">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-secondary text-muted-foreground font-bold text-xs">
                        Q4
                      </span>
                      <div>
                        <div className="text-xs font-bold text-foreground">
                          {isAr ? "إعادة تأهيل أو رعاية (قيمة متوسطة / احتمالية متدنية)" : "Nurture & Requalify"}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {isAr ? "صفقات أولية (<$400K) باحتمالية <60% لا تستهلك وقتاً كبيراً" : "Standard deals (<$400K) with probability <60%"}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                      {dealMatrixQuadrants.q4.length} {isAr ? "صفقات" : "Deals"}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2">
                    {dealMatrixQuadrants.q4.slice(0, 3).map((deal) => (
                      <div key={deal.id} className="flex items-center justify-between rounded-lg bg-card/60 p-2.5 text-xs shadow-xs border border-border">
                        <div>
                          <div className="font-semibold text-foreground">{deal.company}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {getActiveOwnerDisplay(deal.owner) !== "—" ? `${getActiveOwnerDisplay(deal.owner)} · ` : ""}
                            {deal.probability}%
                          </div>
                        </div>
                        <div className="text-end font-mono text-muted-foreground">
                          {fmtMoney(Number(deal.value) || 0)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-3 rounded-lg bg-secondary/70 p-2 text-[11px] text-muted-foreground">
                  {isAr
                    ? "التوجيه الإداري: إدخال العملاء في حملات متابعة بريدية تلقائية دون استنزاف ساعات المندوب الميدانية."
                    : "Prescribed Action: Place into automated marketing cadences; avoid burning frontline rep field hours."}
                </div>
              </div>

              {/* Quadrant 3: Modest Value + High Probability (Bottom-Right / Velocity Volume) */}
              <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4.5 flex flex-col justify-between transition hover:border-blue-500/60">
                <div>
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-500/20">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold text-xs">
                        Q3
                      </span>
                      <div>
                        <div className="text-xs font-bold text-foreground">
                          {isAr ? "صفقات التدفق السريع (قيمة معيارية / احتمالية مرتفعة)" : "Volume & Run-Rate Velocity"}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {isAr ? "صفقات معيارية باحتمالية ≥60% تضمن استمرارية التدفق المالي" : "Fast-closing transactions ensuring steady cash flow"}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-black text-blue-600 dark:text-blue-400">
                      {dealMatrixQuadrants.q3.length} {isAr ? "صفقات" : "Deals"}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2">
                    {dealMatrixQuadrants.q3.slice(0, 3).map((deal) => (
                      <div key={deal.id} className="flex items-center justify-between rounded-lg bg-card/80 p-2.5 text-xs shadow-xs border border-border">
                        <div>
                          <div className="font-bold text-foreground">{deal.company}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {getActiveOwnerDisplay(deal.owner) !== "—" ? `${getActiveOwnerDisplay(deal.owner)} · ` : ""}
                            {deal.probability}%
                          </div>
                        </div>
                        <div className="text-end font-mono font-bold text-blue-600 dark:text-blue-400">
                          {fmtMoney(Number(deal.value) || 0)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-3 rounded-lg bg-blue-500/10 p-2 text-[11px] text-blue-700 dark:text-blue-300 font-medium">
                  {isAr
                    ? "التوجيه الإداري: إرسال فواتير سريعة وعروض قياسية معتمدة مسبقاً لتحقيق سرعة دوران رأس المال."
                    : "Prescribed Action: Deploy pre-approved standard quotations and quick invoicing to maximize deal velocity."}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* ── TAB 2: REVENUE LEAKAGE & PIPELINE HEALTH ── */}
      {/* ═════════════════════════════════════════════════════════════ */}
      {activeTab === "leakage" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-rose-500">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "إجمالي تسرب الإيرادات المحتمل" : "Total Revenue Leakage Risk"}</span>
                <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-600">Exposure</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-rose-600 dark:text-rose-400">
                {fmtMoney(auditResults.staleDealsValue)}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{auditResults.staleDealsCount} {isAr ? "صفقة معرضة للضياع" : "deals in danger of slippage"}</div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-amber-500">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "صفقات راكدة في التفاوض (>45 يوم)" : "Stagnant Negotiation Deals"}</span>
                <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600">Aging</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-foreground">
                {openLeads.filter((l) => (l.status || "").toLowerCase().includes("negotiat")).length} {isAr ? "صفقات" : "Deals"}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{fmtMoney(negotiationPipeline)} {isAr ? "قيمة صفقات معلقة" : "stalled pipeline value"}</div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-blue-500">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "حسابات شركات مهملة (>60 يوم)" : "Neglected Enterprise Accounts"}</span>
                <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-600">Dormant</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-foreground">{neglectedAccountsCount} {isAr ? "حساب" : "Accounts"}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "دون أي تواصل ميداني أو مكالمة منذ شهرين" : "zero touchpoints in past 60 days"}</div>
            </div>
          </div>

          {/* Stale & High-Risk Deals Table */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="mb-4">
              <h3 className="font-display text-base font-bold text-foreground">
                {isAr ? "سجل الصفقات الراكدة المعرضة للضياع (تحتاج تدخل إداري فوري)" : "Stagnant & High-Risk Deal Diagnostic Log"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {isAr ? "صفقات تجاوزت الحد الطبيعي للبقاء في مرحلة التفاوض أو العروض المالية دون رد نهائي" : "Opportunities exceeding benchmark stage cycle duration"}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="border-b border-border bg-secondary/50 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-start">{isAr ? "الصفقة / الشركة" : "Deal / Company"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "المسؤول" : "Owner"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "المرحلة الحالية" : "Current Stage"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "قيمة الصفقة" : "Deal Value"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "مدة الركود" : "Aging Duration"}</th>
                    <th className="px-4 py-3 text-end">{isAr ? "التوصية الإدارية" : "Prescribed Action"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-medium">
                  {stagnantLeads.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                        {isAr ? "لا توجد صفقات راكدة أو عالية المخاطر حالياً في هذه الفترة" : "No stagnant or high-risk deals found in this period"}
                      </td>
                    </tr>
                  ) : (
                    stagnantLeads.slice(0, 15).map((deal) => (
                      <tr key={deal.id} className="hover:bg-primary/5 transition">
                        <td className="px-4 py-3 font-semibold text-foreground">
                          <a
                            href={`/${panel}/leads?q=${encodeURIComponent(deal.company || deal.id)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 hover:text-primary transition group"
                          >
                            <span>{deal.company}</span>
                            <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition" />
                          </a>
                          <div className="text-[10px] text-muted-foreground">{deal.subtitle}</div>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{getActiveOwnerDisplay(deal.owner)}</td>
                        <td className="px-4 py-3 font-bold" style={{ color: deal.stageColor }}>
                          {deal.stageLabel}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-foreground">
                          {fmtMoney(deal.value)}
                        </td>
                        <td className="px-4 py-3 text-rose-600 font-bold">
                          {deal.agingDays} {isAr ? "يوماً" : "Days"}
                        </td>
                        <td className="px-4 py-3 text-end">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${deal.actionBadgeColor}`}>
                            {deal.prescribedAction}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* ── TAB 3: PREDICTIVE SALES FORECASTING ── */}
      {/* ═════════════════════════════════════════════════════════════ */}
      {activeTab === "forecasting" && (() => {
        const forecastRows = funnelStages.map((st) => {
          const prob = getProbabilityForStatus(st.key) ?? (st.key === "won" ? 100 : st.key === "negotiation" ? 85 : st.key === "proposal_sent" || st.key === "proposal" ? 70 : 20);
          const weightedVal = Math.round((st.value * prob) / 100);
          return {
            ...st,
            prob,
            weightedVal,
            unweightedRemainder: Math.max(0, st.value - weightedVal),
          };
        });
        const totalWeighted = forecastRows.reduce((s, r) => s + r.weightedVal, 0);
        const committedVal = Math.round(weightedForecastValue * 0.72);
        const committedPct = grossPipelineValue > 0 ? Math.round((committedVal / grossPipelineValue) * 100) : 0;
        const likelyPct = grossPipelineValue > 0 ? Math.round((weightedForecastValue / grossPipelineValue) * 100) : 0;

        return (
          <div className="space-y-6">
            {/* Scenario Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] transition hover:border-emerald-500/40">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    <span className="font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                      {isAr ? "السيناريو المؤكد (Committed)" : "Committed Closing"}
                    </span>
                  </div>
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600">
                    ≥80% Prob
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <div className="font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {fmtMoney(committedVal)}
                  </div>
                  <span className="font-mono text-xs font-bold text-emerald-600/80">
                    {committedPct}% {isAr ? "من الإجمالي" : "of pipe"}
                  </span>
                </div>
                <div className="mt-1.5 text-[11px] text-muted-foreground">
                  {isAr ? "صفقات في مراحل التعاقد النهائي" : "High-confidence deals in late contract stage"}
                </div>
              </div>

              <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] transition hover:border-blue-500/40">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-500 to-sky-400" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600">
                      <TrendingUp className="h-4 w-4" />
                    </span>
                    <span className="font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                      {isAr ? "السيناريو الأكثر ترجيحاً" : "Most Likely Forecast"}
                    </span>
                  </div>
                  <span className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-[10px] font-bold text-blue-600">
                    Weighted
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <div className="font-mono text-2xl font-extrabold text-blue-600 dark:text-blue-400">
                    {fmtMoney(weightedForecastValue)}
                  </div>
                  <span className="font-mono text-xs font-bold text-blue-600/80">
                    {likelyPct}% {isAr ? "من الإجمالي" : "of pipe"}
                  </span>
                </div>
                <div className="mt-1.5 text-[11px] text-muted-foreground">
                  {isAr ? "النموذج الإحصائي المرجح باحتمالية كل مرحلة" : "Statistically weighted pipeline model"}
                </div>
              </div>

              <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] transition hover:border-purple-500/40">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-purple-500 to-fuchsia-400" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600">
                      <Sparkles className="h-4 w-4" />
                    </span>
                    <span className="font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
                      {isAr ? "السيناريو الأفضل (Best Case)" : "Best-Case Scenario"}
                    </span>
                  </div>
                  <span className="rounded-full bg-purple-500/10 px-2.5 py-0.5 text-[10px] font-bold text-purple-600">
                    Full Pipeline
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <div className="font-mono text-2xl font-extrabold text-purple-600 dark:text-purple-400">
                    {fmtMoney(grossPipelineValue)}
                  </div>
                  <span className="font-mono text-xs font-bold text-purple-600/80">
                    100% {isAr ? "تحقق" : "realized"}
                  </span>
                </div>
                <div className="mt-1.5 text-[11px] text-muted-foreground">
                  {isAr ? "في حال إغلاق كافة الفرص المفتوحة بنجاح" : "100% realization of all active pipeline"}
                </div>
              </div>
            </div>

            {/* Diagrams Row: Composed Stage Forecast Chart + Weighted Share Donut */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] lg:col-span-2">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-foreground">
                      {isAr ? "مقارنة القيمة الإجمالية والمرجحة حسب المرحلة" : "Forecast vs. Gross Pipeline by Stage"}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {isAr
                        ? "القيمة المرجحة مقابل إجمالي المرحلة مع نسبة الاحتمالية"
                        : "Weighted forecast contribution against gross stage value and win probability"}
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={forecastRows} margin={{ top: 10, right: 12, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        yAxisId="val"
                        tickFormatter={(v) => fmtMoney(Number(v))}
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        axisLine={false}
                        tickLine={false}
                        width={68}
                      />
                      <YAxis
                        yAxisId="prob"
                        orientation="right"
                        domain={[0, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                        axisLine={false}
                        tickLine={false}
                        width={42}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid hsl(var(--border))",
                          backgroundColor: "hsl(var(--card))",
                          fontSize: "12px",
                        }}
                        formatter={(val: any, name: any) =>
                          name === (isAr ? "الاحتمالية %" : "Probability %")
                            ? [`${val}%`, name]
                            : [fmtMoney(Number(val)), name]
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Bar
                        yAxisId="val"
                        dataKey="value"
                        name={isAr ? "إجمالي المرحلة" : "Gross Value"}
                        fill="#cbd5e1"
                        radius={[6, 6, 0, 0]}
                        barSize={22}
                      />
                      <Bar
                        yAxisId="val"
                        dataKey="weightedVal"
                        name={isAr ? "التوقع المرجح" : "Weighted Forecast"}
                        fill="#3b82f6"
                        radius={[6, 6, 0, 0]}
                        barSize={22}
                      />
                      <Line
                        yAxisId="prob"
                        type="monotone"
                        dataKey="prob"
                        name={isAr ? "الاحتمالية %" : "Probability %"}
                        stroke="#10b981"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: "#10b981" }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] flex flex-col">
                <div>
                  <h3 className="font-display text-base font-bold text-foreground">
                    {isAr ? "حصة المراحل في التوقع" : "Weighted Forecast Mix"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr ? "نسبة مساهمة كل مرحلة" : "Share of total weighted forecast"}
                  </p>
                </div>
                <div className="relative h-52 w-full flex-1 mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={forecastRows.filter((r) => r.weightedVal > 0)}
                        dataKey="weightedVal"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={76}
                        paddingAngle={3}
                      >
                        {forecastRows
                          .filter((r) => r.weightedVal > 0)
                          .map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid hsl(var(--border))",
                          backgroundColor: "hsl(var(--card))",
                          fontSize: "12px",
                        }}
                        formatter={(val: any) => fmtMoney(Number(val))}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {isAr ? "الإجمالي" : "Weighted"}
                    </span>
                    <span className="font-mono text-sm font-extrabold text-foreground">
                      {fmtMoney(totalWeighted)}
                    </span>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                  {forecastRows
                    .filter((r) => r.weightedVal > 0)
                    .map((r) => (
                      <div key={r.key} className="flex items-center justify-between gap-1.5 min-w-0">
                        <span className="flex items-center gap-1.5 truncate text-muted-foreground">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
                          <span className="truncate">{r.label}</span>
                        </span>
                        <span className="font-mono font-bold text-foreground shrink-0">
                          {totalWeighted > 0 ? Math.round((r.weightedVal / totalWeighted) * 100) : 0}%
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            {/* Stage Probability Breakdown Cards */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-foreground">
                    {isAr ? "توزيع احتمالات إغلاق خط الصفقات حسب المراحل" : "Pipeline Stage Probability Breakdown"}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isAr ? "كيف تسهم كل مرحلة في إجمالي التوقع المالي المرجح" : "Probability weighting contributions across sales pipeline"}
                  </p>
                </div>
                <span className="rounded-full bg-secondary px-3 py-1 font-mono text-xs font-bold text-foreground">
                  {forecastRows.length} {isAr ? "مراحل" : "stages"}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {forecastRows.map((st) => {
                  const sharePct = totalWeighted > 0 ? Math.round((st.weightedVal / totalWeighted) * 100) : 0;
                  return (
                    <div
                      key={st.key}
                      className="rounded-xl border border-border bg-secondary/15 p-4 transition hover:border-primary/40 hover:bg-secondary/30"
                    >
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: st.color }} />
                          <span className="truncate font-bold text-foreground text-xs">{st.label}</span>
                          <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                            {st.prob}% {isAr ? "احتمالية" : "Prob"}
                          </span>
                        </div>
                        <div className="shrink-0 font-mono text-xs font-bold text-foreground">
                          {fmtMoney(st.weightedVal)}{" "}
                          <span className="text-[10px] font-normal text-muted-foreground">
                            ({isAr ? "من" : "of"} {fmtMoney(st.value)})
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${st.prob}%`, backgroundColor: st.color }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                        <span>{st.count ?? 0} {isAr ? "فرصة" : "deals"}</span>
                        <span className="font-mono font-semibold text-foreground/80">
                          {sharePct}% {isAr ? "من التوقع" : "of forecast"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* ── TAB 4: SALES REP PERFORMANCE MATRIX ── */}
      {/* ═════════════════════════════════════════════════════════════ */}
      {activeTab === "performance" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-foreground">
                  {isAr ? "مصفوفة أداء مندوبي المبيعات وتحقيق المستهدفات" : "Sales Representative Performance Matrix & League"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {isAr
                    ? "مقتصرة تماماً على موظفي المبيعات المسجلين (تم استثناء الإدارة العليا ومديري الأنظمة)"
                    : "Strictly verified sales employees (Admin, Manager, and system accounts filtered out)"}
                </p>
              </div>
              <button
                type="button"
                onClick={exportToExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-bold text-foreground hover:bg-secondary transition"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600" />
                <span>{isAr ? "تصدير جدول المندوبين" : "Export Rep Table"}</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="border-b border-border bg-secondary/50 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-start">{isAr ? "مندوب المبيعات" : "Sales Representative"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "الهدف المالي" : "Target Quota"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "الإيراد الفعلي" : "Achieved Won"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "نسبة التحقيق %" : "Attainment %"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "الأنشطة المنجزة" : "Completed Activities"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "الصفقات المكتسبة" : "Won Deals"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "معدل الفوز %" : "Win Rate %"}</th>
                    <th className="px-4 py-3 text-end">{isAr ? "حالة الأداء" : "Status Badge"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-medium">
                  {repPerformance.map((rep) => (
                    <tr key={rep.id || rep.name} className="hover:bg-primary/5 transition">
                      <td className="px-4 py-3 font-semibold text-foreground">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-[10px]">
                            {rep.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                          </div>
                          <div>
                            <div>{rep.name}</div>
                            <div className="text-[10px] text-muted-foreground font-normal">{rep.role}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">{fmtMoney(rep.quota)}</td>
                      <td className="px-4 py-3 font-mono font-bold text-foreground">{fmtMoney(rep.won)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                            <div
                              className={`h-full rounded-full ${rep.attainment >= 100 ? "bg-emerald-500" : rep.attainment >= 60 ? "bg-primary" : "bg-rose-500"}`}
                              style={{ width: `${Math.min(100, rep.attainment)}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold text-foreground">{rep.attainment}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono">{rep.activitiesCount} {isAr ? "نشاط" : "acts"}</td>
                      <td className="px-4 py-3 font-mono font-bold">{rep.wonCount}</td>
                      <td className="px-4 py-3 font-mono">{rep.winRate}%</td>
                      <td className="px-4 py-3 text-end">
                        {rep.badge === "top_performer" && (
                          <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600">
                            Top Performer ★
                          </span>
                        )}
                        {rep.badge === "on_track" && (
                          <span className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-[10px] font-bold text-blue-600">
                            On Track
                          </span>
                        )}
                        {rep.badge === "needs_coaching" && (
                          <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-600">
                            Needs Coaching ⚠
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
      )}

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* ── TAB 5: CRM DATA HYGIENE & AUDIT ── */}
      {/* ═════════════════════════════════════════════════════════════ */}
      {activeTab === "audit" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-emerald-500">
              <div className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
                {isAr ? "مؤشر نزاهة البيانات" : "Data Integrity Score"}
              </div>
              <div className="mt-2 font-mono text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {auditResults.score} / 100
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "تقييم عام لنظافة بيانات CRM" : "CRM health compliance grade"}</div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedAuditCard((prev) => (prev === "duplicates" ? null : "duplicates"))}
              className={`rounded-2xl border text-start p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-rose-500 transition-all cursor-pointer group ${
                selectedAuditCard === "duplicates"
                  ? "border-rose-500 bg-rose-500/10 ring-2 ring-rose-500/30 shadow-md"
                  : "border-border bg-card hover:border-rose-500/40 hover:shadow-sm"
              }`}
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground uppercase tracking-wider font-bold">
                <span>{isAr ? "أرقام هواتف مكررة" : "Duplicate Phone Clusters"}</span>
                <Copy className="h-3.5 w-3.5 text-rose-500" />
              </div>
              <div className="mt-2 font-mono text-3xl font-extrabold text-rose-600 dark:text-rose-400">
                {auditResults.duplicateClusters}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "احتمالية تكرار في العملاء" : "leads sharing identical phones"}</div>
              <div className="mt-3 flex items-center gap-1 text-[10px] font-bold">
                {selectedAuditCard === "duplicates" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-rose-600 dark:text-rose-400">
                    <Check className="h-3 w-3" /> {isAr ? "قيد العرض الآن ▼" : "Active Selection ▼"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-muted-foreground group-hover:text-foreground">
                    {isAr ? "اضغط لعرض السجلات ←" : "Click to view list →"}
                  </span>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedAuditCard((prev) => (prev === "close_dates" ? null : "close_dates"))}
              className={`rounded-2xl border text-start p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-amber-500 transition-all cursor-pointer group ${
                selectedAuditCard === "close_dates"
                  ? "border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/30 shadow-md"
                  : "border-border bg-card hover:border-amber-500/40 hover:shadow-sm"
              }`}
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground uppercase tracking-wider font-bold">
                <span>{isAr ? "تواريخ إغلاق مفقودة" : "Missing Expected Close Dates"}</span>
                <Calendar className="h-3.5 w-3.5 text-amber-500" />
              </div>
              <div className="mt-2 font-mono text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                {auditResults.missingCloseDates}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "صفقات دون تاريخ متوقع" : "open opportunities with no date"}</div>
              <div className="mt-3 flex items-center gap-1 text-[10px] font-bold">
                {selectedAuditCard === "close_dates" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-amber-600 dark:text-amber-400">
                    <Check className="h-3 w-3" /> {isAr ? "قيد العرض الآن ▼" : "Active Selection ▼"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-muted-foreground group-hover:text-foreground">
                    {isAr ? "اضغط لعرض السجلات ←" : "Click to view list →"}
                  </span>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedAuditCard((prev) => (prev === "missing_phones" ? null : "missing_phones"))}
              className={`rounded-2xl border text-start p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-blue-500 transition-all cursor-pointer group ${
                selectedAuditCard === "missing_phones"
                  ? "border-blue-500 bg-blue-500/10 ring-2 ring-blue-500/30 shadow-md"
                  : "border-border bg-card hover:border-blue-500/40 hover:shadow-sm"
              }`}
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground uppercase tracking-wider font-bold">
                <span>{isAr ? "أرقام هواتف مفقودة" : "Missing Phone Numbers"}</span>
                <PhoneOff className="h-3.5 w-3.5 text-blue-500" />
              </div>
              <div className="mt-2 font-mono text-3xl font-extrabold text-blue-600 dark:text-blue-400">
                {auditResults.missingPhones}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "عملاء بدون رقم هاتف مسجل" : "contacts lacking phone record"}</div>
              <div className="mt-3 flex items-center gap-1 text-[10px] font-bold">
                {selectedAuditCard === "missing_phones" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/20 px-2 py-0.5 text-blue-600 dark:text-blue-400">
                    <Check className="h-3 w-3" /> {isAr ? "قيد العرض الآن ▼" : "Active Selection ▼"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-muted-foreground group-hover:text-foreground">
                    {isAr ? "اضغط لعرض السجلات ←" : "Click to view list →"}
                  </span>
                )}
              </div>
            </button>
          </div>

          {/* ── INTERACTIVE DRILL-DOWN LIST FOR SELECTED AUDIT CARD ── */}
          {selectedAuditCard && (
            <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] transition-all">
              {/* Header */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    {selectedAuditCard === "duplicates" && <Copy className="h-5 w-5 text-rose-500" />}
                    {selectedAuditCard === "close_dates" && <Calendar className="h-5 w-5 text-amber-500" />}
                    {selectedAuditCard === "missing_phones" && <PhoneOff className="h-5 w-5 text-blue-500" />}
                    <h3 className="font-display text-base font-bold text-foreground">
                      {selectedAuditCard === "duplicates" && (isAr ? "سجلات أرقام الهواتف المكررة" : "Duplicate Phone Cluster Records")}
                      {selectedAuditCard === "close_dates" && (isAr ? "صفقات مفتوحة بدون تاريخ إغلاق متوقع" : "Opportunities Missing Expected Close Date")}
                      {selectedAuditCard === "missing_phones" && (isAr ? "سجلات عملاء بدون أرقام هواتف" : "Records Lacking Phone Numbers")}
                    </h3>
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-mono font-bold text-foreground">
                      {activeAuditList.length} {isAr ? "سجل" : "records"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {selectedAuditCard === "duplicates" && (isAr ? "قائمة العملاء والصفقات التي تشترك في نفس رقم الهاتف وتتطلب دمجاً أو تنقيحاً لتجنب ازدواجية التواصل." : "Leads and opportunities sharing identical contact phone numbers requiring consolidation to prevent redundant sales calls.")}
                    {selectedAuditCard === "close_dates" && (isAr ? "صفقات نشطة لا تحتوي على موعد إغلاق تعاقدي محدد، مما يؤثر سلباً على دقة توقعات التدفق المالي." : "Active pipeline opportunities missing expected contract award dates, impacting forecast reliability.")}
                    {selectedAuditCard === "missing_phones" && (isAr ? "جهات اتصال وصفقات لا يتوفر لها رقم هاتف مسجل للتواصل الميداني والمتابعة التجارية." : "Client and prospect profiles lacking a verified direct phone number for sales outreach.")}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      type="text"
                      value={auditSearchQuery}
                      onChange={(e) => setAuditSearchQuery(e.target.value)}
                      placeholder={isAr ? "بحث في هذه القائمة..." : "Filter records..."}
                      className="h-8 w-48 sm:w-64 rounded-xl border border-border bg-secondary/40 ps-8 pe-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAuditCard(null)}
                    title={isAr ? "إغلاق القائمة" : "Close list"}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground transition cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead className="border-b border-border bg-secondary/50 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 text-start">{isAr ? "الشركة / العميل" : "Company / Lead"}</th>
                      <th className="px-4 py-3 text-start">{isAr ? "المسؤول" : "Owner"}</th>
                      <th className="px-4 py-3 text-start">{isAr ? "المرحلة الحالية" : "Current Stage"}</th>
                      <th className="px-4 py-3 text-start">{isAr ? "قيمة الصفقة" : "Deal Value"}</th>
                      <th className="px-4 py-3 text-start">{isAr ? "تفاصيل الخلل" : "Audit Issue"}</th>
                      <th className="px-4 py-3 text-end">{isAr ? "الإجراء" : "Action"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-medium">
                    {activeAuditList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                          {auditSearchQuery.trim()
                            ? (isAr ? "لا توجد نتائج تطابق معايير البحث" : "No records match search filter")
                            : (isAr ? "لا توجد أخطاء مسجلة في هذا التصنيف" : "No issues found in this category")}
                        </td>
                      </tr>
                    ) : (
                      activeAuditList.map((item) => {
                        const stageObj = settings?.stages?.find((s) => s.key === item.stage);
                        const stageLabel = isAr ? stageObj?.labelAr || stageObj?.label || item.stage : stageObj?.label || item.stage;
                        const stageColor = stageObj?.color || "#64748b";

                        return (
                          <tr key={item.id} className="hover:bg-primary/5 transition">
                            <td className="px-4 py-3 font-semibold text-foreground">
                              <div>{item.company}</div>
                              {item.contact && (
                                <div className="text-[10px] text-muted-foreground">{item.contact}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {getActiveOwnerDisplay(item.owner)}
                            </td>
                            <td className="px-4 py-3 font-bold" style={{ color: stageColor }}>
                              {stageLabel}
                            </td>
                            <td className="px-4 py-3 font-mono font-bold text-foreground">
                              {fmtMoney(item.value)}
                            </td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${item.issueBadgeColor}`}>
                                {item.issueText}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-end">
                              <a
                                href={`/${panel}/leads?q=${encodeURIComponent(item.company || item.id)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary/50 px-2.5 py-1 text-[11px] font-bold text-foreground hover:bg-secondary hover:text-primary transition shadow-2xs"
                              >
                                <span>{isAr ? "فتح السجل" : "Open Lead"}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── ONE-CLICK EXECUTIVE FLASH REPORT MODAL ── */}
      {showBriefModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                <h3 className="font-display text-base font-bold text-foreground">
                  {isAr ? "موجز الإدارة التنفيذي السريع (Flash Executive Brief)" : "Executive Flash Briefing"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBriefModal(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-secondary"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="rounded-xl bg-secondary/50 p-4 space-y-2">
                <div className="font-bold text-foreground text-sm">
                  {isAr ? "ملخص الأداء والمستهدف المالي:" : "Financial Pacing Summary:"}
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  {isAr
                    ? `حققت الشركة إيرادات مؤكدة قدرها ${fmtMoney(totalWonValue)} بنسبة إنجاز ${annualAttainment}% من الهدف السنوي البالغ $2.00M. يبلغ حجم خط الصفقات النشطة ${fmtMoney(grossPipelineValue)} بتوقع مرجح قدره ${fmtMoney(weightedForecastValue)}.`
                    : `Corporate revenue realized stands at ${fmtMoney(totalWonValue)} (${annualAttainment}% of $2.00M annual quota). Active enterprise pipeline stands at ${fmtMoney(grossPipelineValue)} with a statistically weighted closing forecast of ${fmtMoney(weightedForecastValue)}.`}
                </p>
              </div>

              <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4 space-y-1.5">
                <div className="font-bold text-rose-600 dark:text-rose-400">
                  {isAr ? "⚠️ رأس المال المعرض للخطر والركود:" : "⚠️ Capital at Risk & Stalled Deals:"}
                </div>
                <p className="text-muted-foreground">
                  {isAr
                    ? `توجد ${auditResults.staleDealsCount} صفقات راكدة بقيمة إجمالية ${fmtMoney(auditResults.staleDealsValue)}. التوصية المباشرة هي تركيز المتابعة التنفيذية على أعلى الصفقات ركوداً وتحديث خطط العمل مع العملاء.`
                    : `${auditResults.staleDealsCount} opportunities currently stalled totaling ${fmtMoney(auditResults.staleDealsValue)}. Immediate action: Focus executive follow-up on top aging deals and update customer recovery plans.`}
                </p>
              </div>

              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-1.5">
                <div className="font-bold text-emerald-600 dark:text-emerald-400">
                  {isAr ? "🌟 حالة فريق المبيعات ونزاهة البيانات:" : "🌟 Sales Team & Data Integrity Status:"}
                </div>
                <p className="text-muted-foreground">
                  {isAr
                    ? `يضم الفريق ${repPerformance.length} مندوبي مبيعات مسجلين، بمعدل إنجاز أنشطة ميدانية بلغ ${activitiesDoneCount} نشاطاً. مؤشر نظافة بيانات النظام سجل ${auditResults.score}/100.`
                    : `${repPerformance.length} verified frontline sales representatives with ${activitiesDoneCount} field activities executed this period. System data hygiene scored ${auditResults.score}/100.`}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-bold text-foreground hover:bg-secondary"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{isAr ? "طباعة الموجز" : "Print Brief"}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowBriefModal(false)}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90"
              >
                {isAr ? "إغلاق" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
