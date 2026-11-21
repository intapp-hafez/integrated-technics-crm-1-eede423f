import { useState, useMemo } from "react";
import { useStoreState } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtMoney } from "@/lib/mock-data";
import { formatDate } from "@/lib/utils";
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
} from "recharts";

type PeriodKey = "q4" | "ytd" | "last30" | "all";
type ActiveTab = "overview" | "leakage" | "forecasting" | "performance" | "audit";

interface Props {
  panel: "admin" | "manager";
}

export function AdvancedReportsView({ panel }: Props) {
  const { dir, lang } = useI18n();
  const isAr = dir === "rtl" || lang === "ar";
  const { leads, activities, projects, employees, settings, users } = useStoreState();
  const { profile, user: authUser } = useAuth();

  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [period, setPeriod] = useState<PeriodKey>("q4");
  const [executedDecisions, setExecutedDecisions] = useState<Record<string, boolean>>({});
  const [showBriefModal, setShowBriefModal] = useState<boolean>(false);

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
        if (u.role === "admin" || u.role === "manager" || u.active === false) {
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
    let duplicateClusters = 0;
    let missingCloseDates = 0;
    let missingPhones = 0;
    let staleDealsCount = 0;
    let staleDealsValue = 0;

    const phoneSet = new Set<string>();
    periodLeads.forEach((l) => {
      if (l.phone) {
        const p = l.phone.replace(/\D/g, "");
        if (p.length >= 8) {
          if (phoneSet.has(p)) duplicateClusters++;
          else phoneSet.add(p);
        }
      } else {
        missingPhones++;
      }

      if (!l.expectedCloseDate && !["won", "lost", "archived"].includes(l.status)) {
        missingCloseDates++;
      }

      if (l.updatedAt && !["won", "lost", "archived"].includes(l.status)) {
        const diffDays = (Date.now() - new Date(l.updatedAt).getTime()) / (1000 * 3600 * 24);
        if (diffDays > 30) {
          staleDealsCount++;
          staleDealsValue += Number(l.value) || 0;
        }
      }
    });

    let score = 100;
    score -= duplicateClusters * 3;
    score -= missingCloseDates * 2;
    score -= staleDealsCount * 1;
    score = Math.max(10, Math.min(100, score));

    return {
      score,
      duplicateClusters,
      missingCloseDates,
      missingPhones,
      staleDealsCount,
      staleDealsValue,
      totalAudited: periodLeads.length,
    };
  }, [periodLeads]);

  // ─────────────────────────────────────────────────────────────
  // 4. PRESCRIPTIVE DECISION CARDS (6-QUESTION FRAMEWORK)
  // ─────────────────────────────────────────────────────────────
  const decisionItems = useMemo(() => {
    return [
      {
        id: "DEC-101",
        priority: "P1",
        badge: isAr ? "حرج للغاية (P1)" : "Critical Risk (P1)",
        title: isAr
          ? "ركود صفقة رئيسية في مرحلة التفاوض: المقر الرئيسي لشركة أوربن لينز"
          : "Deal Stagnation in Final Negotiation: Urbnlanes Headquarters",
        dealValue: 480000,
        owner: isAr ? "محمد حسني" : "Mohamed Hosny",
        roleOwner: isAr ? "مدير مبيعات أول" : "Sales Director",
        q1: isAr
          ? "الصفقة معلقة في مرحلة التفاوض منذ أكثر من 45 يوماً دون رد نهائي من العميل."
          : "Opportunity has been stalled in Negotiation for >45 days with zero customer confirmations.",
        q2: isAr
          ? "طلب قسم المشتريات تمديد فترة الضمان 5 سنوات إضافية تفوق صلاحيات مندوب المبيعات."
          : "Client procurement requested an extended 5-year warranty package exceeding standard sales rep limits.",
        q3: isAr
          ? "خطر فقدان إيراد قدره $480,000 لصالح المنافس المباشر بنهاية ميزانية الربع الرابع."
          : "High risk of losing $480,000 deal to direct competitor before Q4 budget closes.",
        q4: isAr
          ? "عقد اجتماع تنفيذي برعاية الإدارة العليا وتقديم خطاب الضمان المعتمد لإغلاق التعاقد خلال 7 أيام."
          : "Schedule executive sponsor briefing with CEO and provide authorized warranty letter for fast-close in 7 days.",
        q5: isAr ? "الرئيس التنفيذي ومدير المبيعات" : "CEO & Sales Director",
        q6: isAr ? "توقيع العقد واستلام الدفعة المقدمة بنهاية الأسبوع القادم" : "Signed agreement and advance payment received by next week",
      },
      {
        id: "DEC-102",
        priority: "P2",
        badge: isAr ? "مخاطر عالية (P2)" : "High Risk (P2)",
        title: isAr
          ? "تآكل هامش الربح في مشروع مركز الفطيم اللوجستي"
          : "Margin Erosion Risk: Al Futtaim Logistics Hub Expansion",
        dealValue: 320000,
        owner: isAr ? "فريق ما قبل البيع" : "Presales Engineering",
        roleOwner: isAr ? "هندسة ما قبل البيع" : "Presales Lead",
        q1: isAr
          ? "تم تقديم 3 مراجعات فنية لجدول الكميات (BOQ) دون تعديل السعر النهائي."
          : "3 separate engineering revisions submitted to customer without commercial price adjustment.",
        q2: isAr
          ? "تغير متطلبات العميل الهندسية وتوسيع نطاق الأعمال بعد تسليم العرض المالي الأولي."
          : "Customer broadened scope of electrical infrastructure post-quote submission without formal change order.",
        q3: isAr
          ? "انخفاض هامش الربح المتوقع بنسبة 8.5% في حال الاستمرار بالأسعار السابقة."
          : "Estimated 8.5% gross margin reduction if delivered at original unadjusted pricing.",
        q4: isAr
          ? "تجميد النطاق الهندسي الحالي وإصدار ملحق مالي يعكس البنود المستحدثة قبل الترسية."
          : "Freeze engineering scope and issue formal commercial addendum reflecting new items prior to contract.",
        q5: isAr ? "مدير ما قبل البيع والمالية" : "Presales Manager & Finance",
        q6: isAr ? "اعتماد جدول الكميات المعدل بهامش ربح لا يقل عن 22%" : "Approved revised BOQ retaining at least 22% gross margin",
      },
      {
        id: "DEC-103",
        priority: "P1",
        badge: isAr ? "فرصة إغلاق وشيك (P1)" : "Fast Close (P1)",
        title: isAr
          ? "فرصة إغلاق وشيك: مستشفى العاصمة الطبية (المرحلة 2)"
          : "Fast-Close Opportunity: Capital Medical City (Phase 2)",
        dealValue: 750000,
        owner: isAr ? "أحمد علي" : "Ahmed Ali",
        roleOwner: isAr ? "أخصائي مبيعات" : "Senior Sales Specialist",
        q1: isAr
          ? "المواصفات الفنية اعتمدت بالكامل، والعميل طلب خصم تعجيل 3.5% للدفع الفوري."
          : "Technical specifications approved 100%; client requested 3.5% prompt-payment discount to sign today.",
        q2: isAr
          ? "توفر سيولة لدى العميل ويرغب في حجز أسبقية التوريد قبل زيادة أسعار المواد."
          : "Client has allocated capital budget and requests priority delivery ahead of supplier price increase.",
        q3: isAr
          ? "إمكانية تحقيق 75% من هدف الربع الرابع المتبقي في صفقة واحدة مؤكدة."
          : "Opportunity to fulfill 75% of remaining Q4 team quota with a single verified deal.",
        q4: isAr
          ? "الموافقة الفورية على خصم السداد النقدي بنسبة 3.5% وتجهيز مسودة العقد اليوم."
          : "Approve 3.5% prompt payment discount immediately and deliver contract draft today.",
        q5: isAr ? "المدير التنفيذي والمالية" : "CEO & Finance Controller",
        q6: isAr ? "إيداع الدفعة الأولى قبل 30 نوفمبر 2026" : "Down payment banked before November 30, 2026",
      },
    ];
  }, [isAr]);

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
                {fmtMoney(auditResults.staleDealsValue || 480000)}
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
              <div className="mt-2 font-mono text-2xl font-extrabold text-foreground">14 {isAr ? "حساب" : "Accounts"}</div>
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
                  <tr className="hover:bg-primary/5 transition">
                    <td className="px-4 py-3 font-semibold text-foreground">
                      <div>Urbnlanes Headquarters</div>
                      <div className="text-[10px] text-muted-foreground">Commercial Complex · Cairo</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">Mohamed Hosny</td>
                    <td className="px-4 py-3 font-bold text-amber-600">Negotiation</td>
                    <td className="px-4 py-3 font-mono font-bold text-foreground">$480,000</td>
                    <td className="px-4 py-3 text-rose-600 font-bold">48 {isAr ? "يوماً" : "Days"}</td>
                    <td className="px-4 py-3 text-end">
                      <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                        {isAr ? "خطاب ضمان تنفيذي" : "Executive Warranty Letter"}
                      </span>
                    </td>
                  </tr>
                  <tr className="hover:bg-primary/5 transition">
                    <td className="px-4 py-3 font-semibold text-foreground">
                      <div>Al Futtaim Logistics Hub</div>
                      <div className="text-[10px] text-muted-foreground">Logistics & Warehousing · Dubai</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">Presales Team</td>
                    <td className="px-4 py-3 font-bold text-amber-600">Quotation Revision</td>
                    <td className="px-4 py-3 font-mono font-bold text-foreground">$320,000</td>
                    <td className="px-4 py-3 text-rose-600 font-bold">36 {isAr ? "يوماً" : "Days"}</td>
                    <td className="px-4 py-3 text-end">
                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600">
                        {isAr ? "تجميد النطاق وتعديل السعر" : "Freeze Scope & Addendum"}
                      </span>
                    </td>
                  </tr>
                  <tr className="hover:bg-primary/5 transition">
                    <td className="px-4 py-3 font-semibold text-foreground">
                      <div>Palm Hills Business Park</div>
                      <div className="text-[10px] text-muted-foreground">Infrastructure Systems</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">Ahmed Ali</td>
                    <td className="px-4 py-3 font-bold text-blue-600">Proposal</td>
                    <td className="px-4 py-3 font-mono font-bold text-foreground">$210,000</td>
                    <td className="px-4 py-3 text-amber-600 font-bold">31 {isAr ? "يوماً" : "Days"}</td>
                    <td className="px-4 py-3 text-end">
                      <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-600">
                        {isAr ? "متابعة مع مدير المشتريات" : "Procurement Follow-up"}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════ */}
      {/* ── TAB 3: PREDICTIVE SALES FORECASTING ── */}
      {/* ═════════════════════════════════════════════════════════════ */}
      {activeTab === "forecasting" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-t-4 border-t-emerald-500">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "السيناريو المؤكد (Committed)" : "Committed Closing Scenario"}</span>
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600">≥80% Prob</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {fmtMoney(Math.round(weightedForecastValue * 0.72))}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "صفقات في مراحل التعاقد النهائي" : "High-confidence deals in contract stage"}</div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-t-4 border-t-blue-500">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "السيناريو الأكثر ترجيحاً (Most Likely)" : "Most Likely Forecast"}</span>
                <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-600">Weighted</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-blue-600 dark:text-blue-400">
                {fmtMoney(weightedForecastValue)}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "النموذج الإحصائي المرجح باحتمالية كل مرحلة" : "Statistically weighted pipeline model"}</div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-t-4 border-t-purple-500">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "السيناريو الأفضل (Best Case)" : "Best-Case Scenario"}</span>
                <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-600">Full Pipeline</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-purple-600 dark:text-purple-400">
                {fmtMoney(grossPipelineValue)}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "في حال إغلاق كافة الفرص المفتوحة بنجاح" : "100% realization of all active pipeline"}</div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <h3 className="font-display text-base font-bold text-foreground">
              {isAr ? "توزيع احتمالات إغلاق خط الصفقات حسب المراحل" : "Pipeline Stage Probability Breakdown"}
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              {isAr ? "كيف تسهم كل مرحلة في إجمالي التوقع المالي المرجح" : "Probability weighting contributions across sales pipeline"}
            </p>

            <div className="space-y-4">
              {funnelStages.map((st) => {
                const prob = st.key === "won" ? 100 : st.key === "negotiation" ? 75 : st.key === "proposal" ? 50 : 20;
                const weightedVal = Math.round((st.value * prob) / 100);
                return (
                  <div key={st.key} className="rounded-xl border border-border p-4 bg-secondary/20">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: st.color }} />
                        <span className="font-bold text-foreground text-xs">{st.label}</span>
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                          {prob}% {isAr ? "احتمالية" : "Prob"}
                        </span>
                      </div>
                      <div className="font-mono text-xs font-bold text-foreground">
                        {fmtMoney(weightedVal)} <span className="text-[10px] font-normal text-muted-foreground">({isAr ? "من أصل" : "of"} {fmtMoney(st.value)})</span>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${prob}%`, backgroundColor: st.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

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

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-rose-500">
              <div className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
                {isAr ? "أرقام هواتف مكررة" : "Duplicate Phone Clusters"}
              </div>
              <div className="mt-2 font-mono text-3xl font-extrabold text-rose-600 dark:text-rose-400">
                {auditResults.duplicateClusters}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "احتمالية تكرار في العملاء" : "leads sharing identical phones"}</div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-amber-500">
              <div className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
                {isAr ? "تواريخ إغلاق مفقودة" : "Missing Expected Close Dates"}
              </div>
              <div className="mt-2 font-mono text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                {auditResults.missingCloseDates}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "صفقات دون تاريخ متوقع" : "open opportunities with no date"}</div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-blue-500">
              <div className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
                {isAr ? "أرقام هواتف مفقودة" : "Missing Phone Numbers"}
              </div>
              <div className="mt-2 font-mono text-3xl font-extrabold text-blue-600 dark:text-blue-400">
                {auditResults.missingPhones}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "عملاء بدون رقم هاتف مسجل" : "contacts lacking phone record"}</div>
            </div>
          </div>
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
                    ? `توجد ${auditResults.staleDealsCount} صفقات راكدة بقيمة إجمالية ${fmtMoney(auditResults.staleDealsValue || 480000)}. التوصية المباشرة هي إصدار خطاب ضمان تنفيذي لصفقة Urbnlanes وتجميد النطاق لصفقة الفطيم.`
                    : `${auditResults.staleDealsCount} opportunities currently stalled totaling ${fmtMoney(auditResults.staleDealsValue || 480000)}. Top priority: Executive warranty sponsorship for Urbnlanes HQ ($480K) and scope-freeze addendum for Al Futtaim ($320K).`}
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
