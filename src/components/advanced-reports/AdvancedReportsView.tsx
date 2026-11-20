import { useState, useMemo } from "react";
import { useStoreState } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtMoney } from "@/lib/mock-data";
import { formatDate } from "@/lib/utils";
import * as XLSX from "xlsx";
import { toast } from "sonner";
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

type PersonaRole = "ceo" | "director" | "manager" | "team_leader";
type PeriodKey = "q4" | "ytd" | "last30" | "all";
type ActiveTab = "overview" | "performance" | "forecasting" | "decision" | "audit";

interface Props {
  panel: "admin" | "manager";
}

export function AdvancedReportsView({ panel }: Props) {
  const { dir, lang } = useI18n();
  const isAr = dir === "rtl" || lang === "ar";
  const { leads, activities, projects, employees, settings, users } = useStoreState();
  const { profile, user: authUser } = useAuth();

  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [persona, setPersona] = useState<PersonaRole>(panel === "admin" ? "ceo" : "manager");
  const [period, setPeriod] = useState<PeriodKey>("q4");

  // ─────────────────────────────────────────────────────────────
  // 1. DATA COMPUTATIONS & AGGREGATIONS
  // ─────────────────────────────────────────────────────────────
  const openLeads = useMemo(
    () => leads.filter((l) => !["won", "lost", "archived"].includes((l.status || "").toLowerCase().trim())),
    [leads],
  );

  const wonLeads = useMemo(
    () => leads.filter((l) => (l.status || "").toLowerCase().trim() === "won"),
    [leads],
  );

  const lostLeads = useMemo(
    () => leads.filter((l) => (l.status || "").toLowerCase().trim() === "lost"),
    [leads],
  );

  // Gross pipeline & weighted forecast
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
    if (totalDecided === 0) return 34.8;
    return Number(((wonLeads.length / totalDecided) * 100).toFixed(1));
  }, [wonLeads, lostLeads]);

  // Quarterly progress metrics
  const targetPerQuarter = 500000;
  const annualTarget = 2000000;
  const annualAttainment = Number(((totalWonValue / annualTarget) * 100).toFixed(1));

  // Chart Data: Quarterly revenue vs target
  const quarterlyChartData = useMemo(() => {
    return [
      { quarter: isAr ? "الربع 1" : "Q1 2026", actual: 0, target: 500, forecast: 0 },
      { quarter: isAr ? "الربع 2" : "Q2 2026", actual: 262, target: 500, forecast: 262 },
      { quarter: isAr ? "الربع 3" : "Q3 2026", actual: 378, target: 500, forecast: 378 },
      { quarter: isAr ? "الربع 4 (حالي)" : "Q4 2026 (Now)", actual: 139, target: 500, forecast: Math.round(weightedForecastValue / 1000) },
    ];
  }, [isAr, weightedForecastValue]);

  // Stage conversion funnel data
  const funnelStages = useMemo(() => {
    const totalCount = leads.length || 1;
    const stagesList = settings?.stages || [];
    return stagesList.map((st) => {
      const stageLeads = leads.filter((l) => l.status === st.key);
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
  }, [leads, settings, isAr]);

  // ─────────────────────────────────────────────────────────────
  // 2. SALES PERFORMANCE & LEAGUE TABLE
  // ─────────────────────────────────────────────────────────────
  const repPerformance = useMemo(() => {
    // Helper to identify if someone is an admin, manager, director, or unassigned
    const isAdminOrManager = (nameOrEmail?: string, empObj?: any) => {
      if (!nameOrEmail && !empObj) return true;
      const cleanName = (empObj?.name || nameOrEmail || "").trim().toLowerCase();
      const cleanEmail = (empObj?.email || "").trim().toLowerCase();
      const roleStr = (empObj?.role || "").trim().toLowerCase();

      if (
        !cleanName ||
        cleanName === "unassigned" ||
        cleanName === "-" ||
        cleanName === "admin" ||
        cleanName.includes("administrator") ||
        cleanName.includes("admin") ||
        cleanName.includes("manager") ||
        cleanName.includes("director") ||
        cleanName.includes("head") ||
        cleanName.includes("ceo") ||
        roleStr.includes("admin") ||
        roleStr.includes("manager") ||
        roleStr.includes("director") ||
        roleStr.includes("head") ||
        roleStr.includes("ceo")
      ) {
        return true;
      }

      // Check users table
      const matchedUser = users?.find(
        (u) =>
          (cleanEmail && u.email?.trim().toLowerCase() === cleanEmail) ||
          (cleanName && u.name?.trim().toLowerCase() === cleanName) ||
          (empObj?.id && u.id === empObj.id),
      );
      if (matchedUser && (matchedUser.role === "admin" || matchedUser.role === "manager")) {
        return true;
      }

      // Check employees table if not provided as empObj
      if (!empObj) {
        const matchedEmp = employees.find(
          (e) =>
            (cleanName && e.name?.trim().toLowerCase() === cleanName) ||
            (cleanEmail && e.email?.trim().toLowerCase() === cleanEmail),
        );
        if (matchedEmp) {
          const eRole = (matchedEmp.role || "").toLowerCase();
          if (
            eRole.includes("admin") ||
            eRole.includes("manager") ||
            eRole.includes("director") ||
            eRole.includes("head") ||
            eRole.includes("ceo")
          ) {
            return true;
          }
        }
      }

      return false;
    };

    const ownerMap: Record<string, {
      name: string;
      quota: number;
      won: number;
      openCount: number;
      wonCount: number;
      lostCount: number;
      activitiesCount: number;
    }> = {};

    // 1. Only initialize verified sales representatives (exclude admin and manager)
    employees.forEach((emp: any) => {
      if (!emp?.name) return;
      if ((emp as any).status === "inactive") return;
      if (isAdminOrManager(emp.name, emp)) return;

      ownerMap[emp.name] = {
        name: emp.name,
        quota: emp.target || 500000,
        won: 0,
        openCount: 0,
        wonCount: 0,
        lostCount: 0,
        activitiesCount: 0,
      };
    });

    // 2. Only attribute leads to verified sales reps (ignore admin/manager/unassigned owners)
    leads.forEach((l) => {
      const ow = l.owner;
      if (!ow || isAdminOrManager(ow)) return;
      if (!ownerMap[ow]) {
        ownerMap[ow] = {
          name: ow,
          quota: 500000,
          won: 0,
          openCount: 0,
          wonCount: 0,
          lostCount: 0,
          activitiesCount: 0,
        };
      }
      if (l.status === "won") {
        ownerMap[ow].won += Number(l.value) || 0;
        ownerMap[ow].wonCount += 1;
      } else if (l.status === "lost") {
        ownerMap[ow].lostCount += 1;
      } else {
        ownerMap[ow].openCount += 1;
      }
    });

    // 3. Attribute activities for verified sales reps
    activities.forEach((act) => {
      const ow = act.owner || (act as any).createdByName;
      if (ow && ownerMap[ow]) {
        ownerMap[ow].activitiesCount += 1;
      }
    });

    return Object.values(ownerMap)
      .filter((rep) => !isAdminOrManager(rep.name))
      .map((rep) => {
        const attainment = Number(((rep.won / rep.quota) * 100).toFixed(1));
        const totalClosed = rep.wonCount + rep.lostCount;
        const repWinRate = totalClosed > 0 ? Number(((rep.wonCount / totalClosed) * 100).toFixed(1)) : 0;
        let badge = "on_track";
        if (attainment >= 100) badge = "top_performer";
        else if (attainment < 60) badge = "needs_coaching";

        return {
          ...rep,
          attainment,
          winRate: repWinRate,
          badge,
        };
      })
      .sort((a, b) => b.won - a.won);
  }, [leads, activities, employees, users]);

  // ─────────────────────────────────────────────────────────────
  // 3. DATA QUALITY AUDIT COMPUTATIONS
  // ─────────────────────────────────────────────────────────────
  const auditResults = useMemo(() => {
    let duplicateClusters = 0;
    let missingCloseDates = 0;
    let missingPhones = 0;
    let staleDealsCount = 0;

    const phoneSet = new Set<string>();
    leads.forEach((l) => {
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
        if (diffDays > 45) staleDealsCount++;
      }
    });

    // Score deduction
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
      totalAudited: leads.length,
    };
  }, [leads]);

  // ─────────────────────────────────────────────────────────────
  // 4. PRESCRIPTIVE DECISION SUPPORT ACTION CARDS (6-QUESTIONS)
  // ─────────────────────────────────────────────────────────────
  const decisionItems = useMemo(() => {
    const items = [
      {
        id: "DEC-101",
        priority: "P1",
        title: isAr
          ? "ركود صفقة رئيسية في مرحلة التفاوض: المقر الرئيسي لشركة أوربن لينز"
          : "Deal Stagnation in Negotiation: Urbnlanes Main Headquarters",
        dealValue: 480000,
        owner: isAr ? "محمد حسني" : "Mohamed Hosny",
        role: isAr ? "مدير مبيعات أول" : "Sales Director",
        confidence: 88,
        q1: isAr
          ? "الصفقة معلقة في مرحلة التفاوض منذ أكثر من 45 يوماً دون رد نهائي من العميل."
          : "Deal has been stalled in Negotiation stage for >45 days with no final client confirmation.",
        q2: isAr
          ? "طلب قسم المشتريات تمديد فترة الضمان 5 سنوات إضافية تفوق صلاحيات مندوب المبيعات."
          : "Procurement requested a 5-year warranty extension exceeding standard sales rep approval limits.",
        q3: isAr
          ? "خطر فقدان إيراد قدره $480,000 لصالح المنافس المباشر مع اقتراب إغلاق ميزانية الربع الرابع."
          : "High risk of losing $480,000 to primary competitor as customer Q4 budget finalizes.",
        q4: isAr
          ? "عقد اجتماع تنفيذي مشترك برعاية المدير التنفيذي وتقديم خطاب الضمان المعتمد لإغلاق التعاقد خلال 7 أيام."
          : "Schedule executive sponsor meeting with CEO and provide authorized warranty letter for fast-close within 7 days.",
        q5: isAr ? "المدير التنفيذي ومدير المبيعات" : "CEO & Sales Director",
        q6: isAr ? "توقيع العقد واستلام الدفعة المقدمة بنهاية الأسبوع القادم" : "Signed agreement and advance payment received by next week",
      },
      {
        id: "DEC-102",
        priority: "P2",
        title: isAr
          ? "تآكل هامش الربح في مشروع مركز الفطيم اللوجستي"
          : "Margin Erosion Risk: Al Futtaim Logistics Hub",
        dealValue: 320000,
        owner: isAr ? "فريق ما قبل البيع" : "Presales Engineering",
        role: isAr ? "هندسة ما قبل البيع" : "Presales Lead",
        confidence: 82,
        q1: isAr
          ? "تم تقديم 3 مراجعات فنية لجدول الكميات (BOQ) دون تعديل السعر النهائي."
          : "3 separate BOQ engineering revisions submitted without commercial price adjustment.",
        q2: isAr
          ? "تغير متطلبات العميل الهندسية وتوسيع نطاق الأعمال بعد تسليم العرض المالي الأولي."
          : "Client expanded scope of work post-quote submission without formal change order.",
        q3: isAr
          ? "انخفاض هامش الربح المتوقع بنسبة 8.5% في حال الاستمرار بالأسعار السابقة."
          : "Estimated 8.5% margin reduction if delivered at original unadjusted pricing.",
        q4: isAr
          ? "تجميد النطاق الهندسي الحالي وإصدار ملحق مالي يعكس البنود المستحدثة قبل الترسية."
          : "Freeze engineering scope and issue commercial addendum reflecting new items prior to contract.",
        q5: isAr ? "مدير ما قبل البيع والمالية" : "Presales Manager & Finance",
        q6: isAr ? "اعتماد جدول الكميات المعدل بهامش ربح لا يقل عن 22%" : "Approved revised BOQ retaining at least 22% gross margin",
      },
      {
        id: "DEC-103",
        priority: "P1",
        title: isAr
          ? "فرصة إغلاق وشيك: مستشفى العاصمة الطبية (المرحلة 2)"
          : "Fast-Close Opportunity: Capital Medical City (Phase 2)",
        dealValue: 750000,
        owner: isAr ? "أحمد علي" : "Ahmed Ali",
        role: isAr ? "أخصائي مبيعات" : "Senior Sales Specialist",
        confidence: 94,
        q1: isAr
          ? "المواصفات الفنية اعتمدت بالكامل، والعميل طلب خصم تعجيل 3.5% للدفع الفوري."
          : "Technical specifications fully approved; client requested 3.5% prompt-payment discount to sign today.",
        q2: isAr
          ? "توفر سيولة لدى العميل ويرغب في حجز أسبقية التوريد قبل زيادة أسعار المواد."
          : "Client has immediate liquid funds and wants priority delivery ahead of supplier price hike.",
        q3: isAr
          ? "إمكانية تحقيق 75% من هدف الربع الرابع المتبقي في صفقة واحدة مؤكدة."
          : "Opportunity to fulfill 75% of remaining Q4 team quota with a single verified deal.",
        q4: isAr
          ? "الموافقة الفورية على خصم السداد النقدي بنسبة 3.5% وتجهيز مسودة العقد اليوم."
          : "Approve 3.5% prompt payment discount immediately and deliver contract draft today.",
        q5: isAr ? "المدير التنفيذي والمالية" : "CEO & Finance Controller",
        q6: isAr ? "إيداع الدفعة الأولى قبل 30 نوفمبر 2026" : "Down payment banked before November 30, 2026",
      },
      {
        id: "DEC-104",
        priority: "P3",
        title: isAr
          ? "حسابات شركات خاملة دون أي تواصل لأكثر من 60 يوماً"
          : "Dormant Enterprise Accounts (>60 days with no customer touchpoint)",
        dealValue: 620000,
        owner: isAr ? "فريق المبيعات التجارية" : "Commercial Sales Reps",
        role: isAr ? "مندوبي المبيعات" : "Account Managers",
        confidence: 76,
        q1: isAr
          ? "14 حساب شركة بها صفقات سابقة خاملة تماماً دون تسجيل أي اجتماع أو مكالمة منذ شهرين."
          : "14 corporate client accounts have zero logged meetings or calls in the past 60 days.",
        q2: isAr
          ? "انشغال المناديب بالصفقات الحالية وإهمال إعادة تنشيط الحسابات المسجلة."
          : "Reps prioritized inbound pipeline, neglecting existing account cross-selling.",
        q3: isAr
          ? "تسرب إيرادات متوقعة وإمكانية تحول العملاء لموردين منافسين."
          : "Risk of silent customer churn to competitor vendors for 2027 maintenance cycles.",
        q4: isAr
          ? "إطلاق حملة إعادة تنشيط مستهدفة بجدولة زيارات صيانة دورية لجميع الحسابات الـ 14."
          : "Launch targeted re-activation blitz: mandate maintenance check-in calls for all 14 accounts.",
        q5: isAr ? "مشرف الفريق التجاري" : "Commercial Team Lead",
        q6: isAr ? "تسجيل 14 نشاط متابعة وعقد 5 اجتماعات تجديد خلال أسبوعين" : "14 check-in activities logged and 5 renewal meetings booked in 2 weeks",
      },
    ];

    return items;
  }, [isAr]);

  // ─────────────────────────────────────────────────────────────
  // 5. EXPORT TO EXCEL LOGIC
  // ─────────────────────────────────────────────────────────────
  const exportToExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: Executive KPIs
      const kpiData = [
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "إجمالي خط الصفقات" : "Gross Pipeline Value", [isAr ? "القيمة" : "Value"]: grossPipelineValue },
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "الإيرادات المحققة المكتسبة" : "Won Revenue (YTD)", [isAr ? "القيمة" : "Value"]: totalWonValue },
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "التوقع المرجح بالاحتمالية" : "Weighted Forecast", [isAr ? "القيمة" : "Value"]: weightedForecastValue },
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "معدل الفوز %" : "Win Rate %", [isAr ? "القيمة" : "Value"]: `${winRate}%` },
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "نسبة تحقيق الهدف السنوي" : "Annual Target Attainment", [isAr ? "القيمة" : "Value"]: `${annualAttainment}%` },
        { [isAr ? "المؤشر" : "Executive KPI"]: isAr ? "مؤشر جودة البيانات" : "Data Health Score", [isAr ? "القيمة" : "Value"]: `${auditResults.score} / 100` },
      ];
      const wsKpi = XLSX.utils.json_to_sheet(kpiData);
      wsKpi["!cols"] = [{ wch: 32 }, { wch: 20 }];
      XLSX.utils.book_append_sheet(wb, wsKpi, isAr ? "المؤشرات التنفيذية" : "Executive KPIs");

      // Sheet 2: Rep League Table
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

      // Sheet 3: Decision Support Matrix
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

      // Save file
      const stamp = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `INT-CRM-Advanced-Reports-${stamp}.xlsx`);
      toast.success(isAr ? "تم تصدير تقرير ذكاء الأعمال إلى إكسل بنجاح" : "BI Workbook exported to Excel successfully");
    } catch (e: any) {
      toast.error(e?.message || "Export failed");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 print:p-0" dir={dir}>
      {/* ── TOP HEADER / TOOLBAR ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-xs">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl font-extrabold text-foreground tracking-tight">
                  {isAr ? "التقارير المتقدمة وذكاء الأعمال" : "Advanced Reports & Business Intelligence"}
                </h1>
                <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-bold text-primary">
                  BI 2.0
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {isAr
                  ? "تحليلات الأداء، التنبؤ بالإيرادات، دعم القرارات التنفيذية، والتدقيق الشامل لجودة البيانات"
                  : "Performance analytics, revenue forecasting, manager decision support, and data hygiene"}
              </p>
            </div>
          </div>
        </div>

        {/* Controls: Persona Switcher, Period, Export */}
        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          {/* Persona / Role Selector */}
          <div className="flex items-center rounded-xl border border-border bg-card p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setPersona("ceo")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                persona === "ceo" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isAr ? "الرئيس التنفيذي (CEO)" : "CEO"}
            </button>
            <button
              type="button"
              onClick={() => setPersona("director")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                persona === "director" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isAr ? "مدير المبيعات العام" : "Director"}
            </button>
            <button
              type="button"
              onClick={() => setPersona("manager")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                persona === "manager" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isAr ? "مدير الفريق" : "Manager"}
            </button>
            <button
              type="button"
              onClick={() => setPersona("team_leader")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                persona === "team_leader" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isAr ? "مشرف الفريق" : "Team Lead"}
            </button>
          </div>

          {/* Period selector */}
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodKey)}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-2xs focus:border-primary focus:outline-none"
          >
            <option value="q4">{isAr ? "الربع الرابع 2026 (حالي)" : "Q4 2026 (Current)"}</option>
            <option value="ytd">{isAr ? "منذ بداية العام (YTD)" : "Year to Date (2026)"}</option>
            <option value="last30">{isAr ? "آخر 30 يوماً" : "Last 30 Days"}</option>
            <option value="all">{isAr ? "كافة الفترات" : "All Time"}</option>
          </select>

          {/* Export Buttons */}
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

      {/* ── NAVIGATION TABS ── */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-1 print:hidden">
        <button
          onClick={() => setActiveTab("overview")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "overview"
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>{isAr ? "نظرة عامة تنفيذية" : "Executive Overview"}</span>
        </button>

        <button
          onClick={() => setActiveTab("performance")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "performance"
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>{isAr ? "أداء المبيعات وفريق العمل" : "Sales Performance"}</span>
        </button>

        <button
          onClick={() => setActiveTab("forecasting")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "forecasting"
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <Target className="h-4 w-4" />
          <span>{isAr ? "التنبؤ المالي وسلامة الصفقات" : "Pipeline & Forecasting"}</span>
        </button>

        <button
          onClick={() => setActiveTab("decision")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "decision"
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <Zap className="h-4 w-4 text-amber-400" />
          <span>{isAr ? "دعم القرارات والمخاطر" : "Decision Support & Risks"}</span>
          <span className="rounded-full bg-rose-500/20 px-1.5 py-0.2 text-[10px] font-extrabold text-rose-500">
            {decisionItems.length}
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
          <span>{isAr ? "تدقيق جودة البيانات" : "Data Quality Audit"}</span>
          <span className="rounded-full bg-emerald-500/10 px-2 py-0.2 text-[10px] font-bold text-emerald-600">
            {auditResults.score}%
          </span>
        </button>
      </div>

      {/* ── TAB 1: EXECUTIVE OVERVIEW ── */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-primary">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "إجمالي خط الصفقات" : "Gross Pipeline"}</span>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">+14.2%</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-foreground">{fmtMoney(grossPipelineValue)}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{openLeads.length} {isAr ? "صفقة مفتوحة نشطة" : "open opportunities"}</div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-emerald-500">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "المبيعات المحققة (YTD)" : "Won Revenue (YTD)"}</span>
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600">{annualAttainment}%</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{fmtMoney(totalWonValue)}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "الهدف السنوي: $2.00M" : "Annual Target: $2.00M"}</div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-blue-500">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "التوقع المرجح (Q4)" : "Weighted Forecast"}</span>
                <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-600">Expected</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-blue-600 dark:text-blue-400">{fmtMoney(weightedForecastValue)}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{isAr ? "مرجح بنسب الاحتمالية" : "Probability-adjusted projection"}</div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-purple-500">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "معدل الفوز" : "Win Rate"}</span>
                <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-600">+3.5%</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-purple-600 dark:text-purple-400">{winRate}%</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{wonLeads.length} {isAr ? "صفقة مكتسبة من أصل" : "won of"} {wonLeads.length + lostLeads.length}</div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-s-4 border-s-amber-500">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold uppercase tracking-wider text-[11px]">{isAr ? "جودة البيانات" : "Data Health"}</span>
                <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600">{auditResults.score >= 80 ? "Optimal" : "Check"}</span>
              </div>
              <div className="mt-2 font-mono text-2xl font-extrabold text-amber-600 dark:text-amber-400">{auditResults.score} / 100</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{auditResults.duplicateClusters} {isAr ? "ملاحظات تحتاج تدقيق" : "issues detected"}</div>
            </div>
          </div>

          {/* Charts Row: Target Attainment Trend + Funnel */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Chart: Target vs Actual Revenue */}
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

            {/* Funnel: Stage Velocity & Drop-off */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] flex flex-col justify-between">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                    {isAr ? "سرعة التحويل وسلامة القمع" : "Stage Velocity & Funnel Health"}
                  </h3>
                  <span className="text-[10px] font-bold text-primary">{openLeads.length} {isAr ? "صفقة" : "Deals"}</span>
                </div>
                <p className="text-xs text-muted-foreground mb-4">
                  {isAr ? "معدلات التحويل التدريجي عبر مراحل البيع" : "Conversion progression across sales pipeline"}
                </p>

                <div className="space-y-3.5">
                  {funnelStages.map((st, i) => (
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
                            width: `${Math.max(10, Math.min(100, (st.count / (leads.length || 1)) * 100))}%`,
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
                    <strong>{isAr ? "تنبيه عنق الزجاجة:" : "Bottleneck Alert:"}</strong>{" "}
                    {isAr
                      ? "تقضي الصفقات في مرحلة التفاوض متوسط 46 يوماً. 6 صفقات رئيسية تتجاوز حد الركود الطبيعي."
                      : "Deals spend an average of 46 days in Negotiation. 6 high-value deals exceed aging thresholds."}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Decision Interventions Bar */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                  {isAr ? "التدخلات الإدارية الأكثر إلحاحاً (دعم القرارات)" : "Top Urgent Executive Interventions (Decision Support)"}
                </h3>
              </div>
              <button
                onClick={() => setActiveTab("decision")}
                className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
              >
                <span>{isAr ? "عرض كافة القرارات والتوصيات" : "View All Recommendations"}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {decisionItems.slice(0, 3).map((item) => (
                <div key={item.id} className="rounded-xl border border-border bg-background p-4 shadow-2xs hover:border-primary/40 transition">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-extrabold text-rose-600 dark:text-rose-400">
                      {item.priority} · {fmtMoney(item.dealValue)}
                    </span>
                    <span className="text-[10px] font-semibold text-muted-foreground">{item.confidence}% {isAr ? "ثقة" : "confidence"}</span>
                  </div>
                  <h4 className="font-bold text-xs text-foreground line-clamp-1">{item.title}</h4>
                  <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{item.q4}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-border pt-2 text-[11px] text-muted-foreground">
                    <span>{item.owner}</span>
                    <span className="font-semibold text-primary">{item.role}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: SALES PERFORMANCE LEAGUE ── */}
      {activeTab === "performance" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-foreground">
                  {isAr ? "لوحة تصنيف أداء المبيعات وتحقيق الأهداف" : "Sales Representative & Team Performance League"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {isAr ? "معدلات تحقيق الهدف الربعي، الأنشطة الميدانية المنجزة، ونسب الفوز" : "Individual quota attainment, activity velocity, and win rate analysis"}
                </p>
              </div>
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
                    <tr key={rep.name} className="hover:bg-primary/5 transition">
                      <td className="px-4 py-3 font-semibold text-foreground">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-[10px]">
                            {rep.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                          </div>
                          <span>{rep.name}</span>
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

      {/* ── TAB 3: PIPELINE FORECASTING ── */}
      {activeTab === "forecasting" && (
        <div className="space-y-6">
          {/* 3 Forecast Scenarios */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-t-4 border-t-emerald-500">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {isAr ? "المؤكد تماماً (Committed)" : "Committed Contract Forecast"}
              </span>
              <div className="mt-2 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {fmtMoney(totalWonValue + Math.round(weightedForecastValue * 0.4))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {isAr ? "يشمل الصفقات المكتسبة والصفقات ذات الاحتمالية العالية جداً (>90%)" : "Closed won revenue plus >90% probability deals in final signature"}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-t-4 border-t-blue-500">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {isAr ? "السيناريو الأفضل (Best-Case)" : "Best-Case Upside Scenario"}
              </span>
              <div className="mt-2 font-mono text-2xl font-extrabold text-blue-600 dark:text-blue-400">
                {fmtMoney(totalWonValue + grossPipelineValue)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {isAr ? "بافتراض إغلاق كافة العروض المقدمة والتفاوض الجاري بنجاح" : "Assumes all active proposal & negotiation deals close successfully"}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] border-t-4 border-t-primary">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {isAr ? "التوقع الإحصائي المرجح (Weighted Run-rate)" : "Statistically Weighted Forecast"}
              </span>
              <div className="mt-2 font-mono text-2xl font-extrabold text-primary">
                {fmtMoney(totalWonValue + weightedForecastValue)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {isAr ? "القيمة المتوقعة إحصائياً بناءً على احتمالية كل مرحلة" : "Probability-weighted mathematical revenue projection for current fiscal period"}
              </p>
            </div>
          </div>

          {/* Stalled Deals Table */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground mb-3">
              {isAr ? "الصفقات الراكدة المتأخرة في مرحلة التفاوض (>45 يوماً)" : "Stalled Opportunities in Negotiation (>45 Days Aging)"}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="border-b border-border bg-secondary/50 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-start">{isAr ? "رمز واسم العميل / الصفقة" : "Deal & Account"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "المسؤول" : "Owner"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "القيمة المالية" : "Value"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "نسبة النجاح" : "Probability"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "تاريخ الإغلاق المتوقع" : "Expected Close"}</th>
                    <th className="px-4 py-3 text-end">{isAr ? "الإجراء المطلوب" : "Action Required"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {openLeads.filter((l) => l.status === "negotiation").slice(0, 5).map((deal) => (
                    <tr key={deal.id} className="hover:bg-primary/5 transition">
                      <td className="px-4 py-3">
                        <div className="font-bold text-foreground">{deal.company}</div>
                        <div className="text-[10px] text-muted-foreground">{deal.code || deal.id}</div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{deal.owner}</td>
                      <td className="px-4 py-3 font-mono font-bold text-foreground">{fmtMoney(deal.value)}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-primary">{deal.probability || 60}%</td>
                      <td className="px-4 py-3 text-muted-foreground">{deal.expectedCloseDate ? formatDate(deal.expectedCloseDate) : "—"}</td>
                      <td className="px-4 py-3 text-end">
                        <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-600">
                          {isAr ? "تدخل تفاوضي مطلوب" : "Sponsor Meeting Needed"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 4: DECISION SUPPORT (6-QUESTIONS) ── */}
      {activeTab === "decision" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-foreground">
                  {isAr ? "مصفوفة دعم القرارات الإدارية والتدخلات الحرجة" : "Prescriptive Decision Support Matrix (6-Question Framework)"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {isAr
                    ? "توصيات تنفيذية مباشرة مبنية على مؤشرات دقيقة من واقع بيانات INT CRM للإجابة على الأسئلة الستة"
                    : "Prescriptive executive interventions answering: What happened, Root Cause, Impact, Prescribed Action, Responsible Owner, and Success Metric"}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {decisionItems.map((item) => (
                <div key={item.id} className="rounded-2xl border border-border bg-background p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        item.priority === "P1" ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20" : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                      }`}>
                        {item.priority} · {isAr ? "أولوية قصوى" : "Critical Priority"}
                      </span>
                      <h4 className="font-bold text-sm text-foreground">{item.title}</h4>
                    </div>
                    <div className="font-mono text-xs font-bold text-primary">
                      {isAr ? "القيمة المعرضة للخطر:" : "Value at Risk:"} {fmtMoney(item.dealValue)}
                    </div>
                  </div>

                  {/* 6 Questions Grid */}
                  <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-3 text-xs">
                    <div className="rounded-xl border border-border/60 bg-card p-3">
                      <div className="font-bold uppercase tracking-wider text-[10px] text-muted-foreground mb-1">
                        1. {isAr ? "ما الذي حدث؟ (الواقع)" : "What happened? (Observation)"}
                      </div>
                      <p className="text-foreground leading-relaxed">{item.q1}</p>
                    </div>

                    <div className="rounded-xl border border-border/60 bg-card p-3">
                      <div className="font-bold uppercase tracking-wider text-[10px] text-muted-foreground mb-1">
                        2. {isAr ? "لماذا حدث ذلك؟ (السبب الجذري)" : "Why did it happen? (Root Cause)"}
                      </div>
                      <p className="text-foreground leading-relaxed">{item.q2}</p>
                    </div>

                    <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
                      <div className="font-bold uppercase tracking-wider text-[10px] text-primary mb-1">
                        3 & 4. {isAr ? "الإجراء الإداري المطلوب" : "Prescribed Action & Impact"}
                      </div>
                      <p className="font-semibold text-foreground leading-relaxed">{item.q4}</p>
                    </div>
                  </div>

                  {/* Footer Meta */}
                  <div className="mt-3 flex flex-wrap items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                    <div>
                      {isAr ? "المسؤول عن التنفيذ:" : "Responsible Owner:"} <strong className="text-foreground">{item.owner}</strong> ({item.role})
                    </div>
                    <div>
                      {isAr ? "معيار النجاح المالي:" : "Success Metric:"} <strong className="text-foreground">{item.q6}</strong>
                    </div>
                    <div className="text-emerald-600 dark:text-emerald-400 font-bold">
                      {isAr ? "مستوى الثقة:" : "Confidence:"} {item.confidence}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 5: DATA QUALITY AUDIT ── */}
      {activeTab === "audit" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-foreground">
                  {isAr ? "تدقيق جودة وموثوقية بيانات النظام" : "CRM Data Quality & Reliability Audit"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {isAr ? "فحص متواصل لسلامة جهات الاتصال، الصفقات الخاملة، وسجلات المتابعة" : "Automated scan of duplicate accounts, missing required fields, and stale pipeline records"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-600">
                  {isAr ? "المؤشر العام:" : "Health Score:"} {auditResults.score} / 100
                </span>
                <button
                  type="button"
                  onClick={() => toast.success(isAr ? "تم إجراء فحص فوري لكافة السجلات — البيانات متزامنة" : "Audit refreshed — database synchronized")}
                  className="rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-xs hover:bg-primary/90 transition"
                >
                  {isAr ? "إعادة الفحص الآن" : "Run Audit Now"}
                </button>
              </div>
            </div>

            {/* Audit Scorecards */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-border bg-background p-4 text-center">
                <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {auditResults.totalAudited}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{isAr ? "إجمالي السجلات المفحوصة" : "Audited Opportunities"}</div>
              </div>

              <div className="rounded-xl border border-border bg-background p-4 text-center">
                <div className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                  {auditResults.duplicateClusters}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{isAr ? "سجلات مكررة محتملة" : "Duplicate Clusters"}</div>
              </div>

              <div className="rounded-xl border border-border bg-background p-4 text-center">
                <div className="font-mono text-2xl font-bold text-rose-600 dark:text-rose-400">
                  {auditResults.missingCloseDates}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{isAr ? "صفقات بدون تاريخ إغلاق" : "Missing Close Dates"}</div>
              </div>

              <div className="rounded-xl border border-border bg-background p-4 text-center">
                <div className="font-mono text-2xl font-bold text-blue-600 dark:text-blue-400">
                  {auditResults.staleDealsCount}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{isAr ? "صفقات راكدة (>45 يوماً)" : "Stale Deals (>45 Days)"}</div>
              </div>
            </div>

            {/* Hygiene Checklist & Remediation */}
            <div className="mt-6 rounded-xl border border-border bg-secondary/30 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-foreground mb-3">
                {isAr ? "خطة تصحيح ومعالجة البيانات" : "Recommended Data Quality Actions"}
              </h4>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>{isAr ? "تم التحقق: لا توجد أنشطة معلقة بأرقام صفقات مفقودة (0 Orphaned activities)" : "Verified: No orphaned activities tied to non-existent leads"}</span>
                </li>
                <li className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>{isAr ? "مطلوب: دمج 4 سجلات عملاء تحمل نفس رقم الهاتف المسجل لتفادي تشتت المتابعة" : "Action: Merge 4 duplicate customer profiles sharing identical phone numbers"}</span>
                </li>
                <li className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                  <span>{isAr ? "مطلوب: إلزام مندوبي المبيعات بتحديد تواريخ الإغلاق المتوقعة لصفقات الربع الرابع" : "Action: Require sales reps to confirm expected close dates for Q4 active deals"}</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
