import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, useEffect } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Users,
  Briefcase,
  TrendingUp,
  Target,
  Calendar,
  Phone,
  MapPin,
  Mail,
  CheckCircle2,
  Clock,
  RefreshCw,
  Download,
  Plus,
  FileText,
  UserPlus,
  AlertTriangle,
  ArrowUpRight,
  Activity as ActivityIcon,
  Sparkles,
  Trophy,
  ChevronDown,
  ChevronRight,
  Filter,
} from "lucide-react";
import { fmtMoney } from "@/lib/mock-data";
import { useStoreState } from "@/lib/store";

export const Route = createFileRoute("/admin/")({
  component: AdminDashboard,
  head: () => ({ meta: [{ title: "Admin Dashboard · INT-CRM" }] }),
});

const iconMap = { call: Phone, meeting: Calendar, email: Mail, visit: MapPin } as const;

const STAGE_COLORS: Record<string, string> = {
  new: "#94a3b8",
  contacted: "#0ea5e9",
  qualified: "#6366f1",
  proposal: "#f59e0b",
  negotiation: "#a855f7",
  won: "#10b981",
  lost: "#ef4444",
};
const STAGE_LABELS: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

const QUOTE_STATUS_COLORS: Record<string, string> = {
  draft: "#94a3b8",
  sent: "#0ea5e9",
  negotiating: "#a855f7",
  pending_approval: "#f59e0b",
  approved: "#10b981",
  rejected: "#ef4444",
};

const SOURCE_PALETTE = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#0ea5e9",
  "#a855f7",
  "#ef4444",
  "#64748b",
];

type RangeKey = "7d" | "30d" | "90d" | "ytd" | "allTime";
const RANGE_KEYS: RangeKey[] = ["7d", "30d", "90d", "ytd", "allTime"];

function rangeStart(range: RangeKey): Date | null {
  const d = new Date();
  if (range === "7d") {
    d.setDate(d.getDate() - 7);
    return d;
  }
  if (range === "30d") {
    d.setDate(d.getDate() - 30);
    return d;
  }
  if (range === "90d") {
    d.setDate(d.getDate() - 90);
    return d;
  }
  if (range === "ytd") return new Date(new Date().getFullYear(), 0, 1);
  return null;
}

function useDashboardData(range: RangeKey) {
  return useQuery({
    queryKey: ["admin-dashboard", range],
    queryFn: async () => {
      const start = rangeStart(range);
      const startIso = start ? start.toISOString() : null;
      const nowIso = new Date().toISOString();
      const in7 = new Date();
      in7.setDate(in7.getDate() + 7);

      const [leadsRes, projectsRes, quotationsRes, activitiesRes, profilesRes, attendanceRes] =
        await Promise.all([
          supabase
            .from("leads")
            .select(
              "id,company_en,status,value,owner_id,source_en,created_at,updated_at,expected_close_date,project_id",
            ),
          supabase
            .from("projects")
            .select("id,status,name_en,created_at,project_members(profile_id)"),
          supabase.from("quotations").select("id,value,status,created_at"),
          supabase
            .from("activities")
            .select("id,title_en,title_ar,type,status,time,due_date,owner_id,lead_id,created_at")
            .order("due_date", { ascending: true })
            .limit(200),
          supabase
            .from("profiles")
            .select(
              "id,full_name_en,full_name_ar,title_en,title_ar,target_value,annual_target,avatar_url",
            )
            .eq("active", true),
          supabase
            .from("attendance")
            .select("profile_id,check_in,check_out,status")
            .eq("date", new Date().toISOString().slice(0, 10)),
        ]);

      const allLeads = Array.isArray(leadsRes.data) ? leadsRes.data : [];
      const projects = Array.isArray(projectsRes.data) ? projectsRes.data : [];
      const quotations = Array.isArray(quotationsRes.data) ? quotationsRes.data : [];
      const activities = Array.isArray(activitiesRes.data) ? activitiesRes.data : [];
      const profiles = Array.isArray(profilesRes.data) ? profilesRes.data : [];
      const attendance = Array.isArray(attendanceRes.data) ? attendanceRes.data : [];

      // Range-filtered leads (by created_at)
      const leads = startIso ? allLeads.filter((l) => l.created_at >= startIso) : allLeads;

      // KPIs
      const totalLeads = leads.length;
      const activeProjects = projects.filter((p) => p.status !== "Completed").length;
      const openLeadValue = leads
        .filter((l) => l.status !== "lost")
        .reduce((s, l) => s + Number(l.value ?? 0), 0);
      const wonCount = leads.filter((l) => l.status === "won").length;
      const closedCount = leads.filter((l) => l.status === "won" || l.status === "lost").length;
      const conversion = closedCount ? Math.round((wonCount / closedCount) * 100) : 0;
      const wonValue = leads
        .filter((l) => l.status === "won")
        .reduce((s, l) => s + Number(l.value ?? 0), 0);

      // Pipeline by stage
      const stageKeys = ["new", "contacted", "qualified", "proposal", "negotiation", "won"];
      const pipeline = stageKeys.map((k) => {
        const items = leads.filter((l) => l.status === k);
        return {
          key: k,
          label: STAGE_LABELS[k],
          color: STAGE_COLORS[k],
          count: items.length,
          value: items.reduce((s, l) => s + Number(l.value ?? 0), 0),
        };
      });

      // Funnel (use counts) with drop-off
      const funnel = pipeline.map((s, i) => {
        const prev = i > 0 ? pipeline[i - 1].count : s.count;
        const drop = prev > 0 ? Math.round(((prev - s.count) / prev) * 100) : 0;
        return { ...s, dropFromPrev: i === 0 ? 0 : Math.max(drop, 0) };
      });

      // Trend — leads per week last 8 weeks
      const trend: number[] = [];
      for (let i = 7; i >= 0; i--) {
        const s = new Date();
        s.setDate(s.getDate() - (i + 1) * 7);
        const e = new Date();
        e.setDate(e.getDate() - i * 7);
        trend.push(
          allLeads.filter((l) => l.created_at >= s.toISOString() && l.created_at < e.toISOString())
            .length,
        );
      }

      // Revenue chart (won deals by month last 12 months) — uses all leads (won state)
      const revenueMonths: { label: string; value: number; count: number }[] = [];
      for (let i = 11; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        d.setDate(1);
        const next = new Date(d);
        next.setMonth(next.getMonth() + 1);
        const wonInMonth = allLeads.filter(
          (l) =>
            l.status === "won" &&
            l.updated_at >= d.toISOString() &&
            l.updated_at < next.toISOString(),
        );
        revenueMonths.push({
          label: d.toLocaleDateString("en", { month: "short" }),
          value: wonInMonth.reduce((s, l) => s + Number(l.value ?? 0), 0),
          count: wonInMonth.length,
        });
      }

      // Top performers
      const profileById = new Map(profiles.map((p) => [p.id, p]));
      const perf = new Map<string, number>();
      leads
        .filter((l) => l.status === "won" && l.owner_id)
        .forEach((l) => perf.set(l.owner_id!, (perf.get(l.owner_id!) ?? 0) + Number(l.value ?? 0)));
      const performers = Array.from(perf.entries())
        .map(([profileId, achieved]) => {
          const p = profileById.get(profileId);
          if (!p) return null;
          const target = Number((p as any).annual_target ?? p.target_value ?? 0);
          const pct = target > 0 ? Math.round((achieved / target) * 100) : 0;
          return { id: p.id, name: p.full_name_en, role: p.title_en ?? "", achieved, target, pct };
        })
        .filter(Boolean)
        .sort((a: any, b: any) => b.achieved - a.achieved)
        .slice(0, 5) as Array<{
        id: string;
        name: string;
        role: string;
        achieved: number;
        target: number;
        pct: number;
      }>;

      // Quick status — always uses allLeads so the counts reflect the real
      // current pipeline state, not what was created in the selected date range.
      const countBy = (s: string) => allLeads.filter((l) => l.status === s).length;
      const today = new Date().toISOString().slice(0, 10);
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      const quick = {
        newToday: allLeads.filter((l) => l.status === "new" && l.created_at.slice(0, 10) === today)
          .length,
        awaitingProposal: countBy("proposal"),
        inNegotiation: countBy("negotiation"),
        wonWeek: allLeads.filter((l) => l.status === "won" && l.updated_at >= weekAgo.toISOString())
          .length,
        lostWeek: allLeads.filter(
          (l) => l.status === "lost" && l.updated_at >= weekAgo.toISOString(),
        ).length,
      };

      const revenueForecast =
        openLeadValue +
        quotations
          .filter(
            (q) =>
              q.status === "sent" || q.status === "negotiating" || q.status === "pending_approval",
          )
          .reduce((s, q) => s + Number(q.value ?? 0), 0);

      // Quotations overview
      const quoteStatusKeys = [
        "draft",
        "sent",
        "negotiating",
        "pending_approval",
        "approved",
        "rejected",
      ];
      const quotesByStatus = quoteStatusKeys.map((k) => {
        const items = quotations.filter((q) => q.status === k);
        return {
          key: k,
          label: k.replace(/_/g, " "),
          color: QUOTE_STATUS_COLORS[k],
          count: items.length,
          value: items.reduce((s, q) => s + Number(q.value ?? 0), 0),
        };
      });
      const totalQuoteValue = quotations.reduce((s, q) => s + Number(q.value ?? 0), 0);

      // Lead source breakdown
      const srcMap = new Map<string, number>();
      leads.forEach((l) => {
        const k = (l.source_en && l.source_en.trim()) || "Unknown";
        srcMap.set(k, (srcMap.get(k) ?? 0) + 1);
      });
      const sourceTotal = Array.from(srcMap.values()).reduce((a, b) => a + b, 0);
      const sources = Array.from(srcMap.entries())
        .map(([name, count], i) => ({
          name,
          count,
          color: SOURCE_PALETTE[i % SOURCE_PALETTE.length],
          pct: sourceTotal > 0 ? Math.round((count / sourceTotal) * 100) : 0,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 7);

      const getOwner = (ownerId?: string | null) => {
        if (!ownerId) return null;
        const p = profileById.get(ownerId);
        if (!p) return null;
        return {
          name: p.full_name_en,
          nameAr: p.full_name_ar,
          avatar: p.avatar_url,
          initials:
            (p.full_name_en ?? "")
              .split(" ")
              .map((s: string) => s[0])
              .slice(0, 2)
              .join("")
              .toUpperCase() || "U",
        };
      };

      // Upcoming activities — next 7 days, pending/in-progress
      const upcoming = activities
        .filter(
          (a) =>
            a.status !== "done" &&
            a.due_date &&
            a.due_date >= today &&
            a.due_date <= in7.toISOString().slice(0, 10),
        )
        .map((a) => ({ ...a, ownerDetails: getOwner(a.owner_id) }))
        .slice(0, 6);

      // Overdue follow-ups — leads with no activity in last 14 days, not closed
      const lastTouch = new Map<string, string>();
      activities.forEach((a) => {
        if (!a.lead_id) return;
        const t = a.created_at;
        const prev = lastTouch.get(a.lead_id);
        if (!prev || t > prev) lastTouch.set(a.lead_id, t);
      });
      const fourteenAgo = new Date();
      fourteenAgo.setDate(fourteenAgo.getDate() - 14);
      const isInactiveLead = (status?: string | null) => {
        const s = (status || "").toLowerCase().trim();
        return (
          s !== "won" &&
          s !== "lost" &&
          s !== "achieved" &&
          s !== "archived" &&
          s !== "closed"
        );
      };

      const overdue = allLeads
        .filter((l) => isInactiveLead(l.status))
        .map((l) => {
          const last = lastTouch.get(l.id) ?? l.updated_at ?? l.created_at;
          return { ...l, lastTouch: last, ownerDetails: getOwner(l.owner_id) };
        })
        .filter((l) => l.lastTouch < fourteenAgo.toISOString())
        .sort((a, b) => Number(b.value ?? 0) - Number(a.value ?? 0))
        .slice(0, 6);

      // Recent activities (latest by created_at)
      const recentActivities = [...activities]
        .sort((a, b) => (b.created_at > a.created_at ? 1 : -1))
        .map((a) => ({ ...a, ownerDetails: getOwner(a.owner_id) }))
        .slice(0, 6);

      // Idle leads alert (7 days) grouped by owner
      const sevenAgo = new Date();
      sevenAgo.setDate(sevenAgo.getDate() - 7);
      const idleLeads = allLeads
        .filter((l) => isInactiveLead(l.status))
        .map((l) => {
          const last = lastTouch.get(l.id) ?? l.updated_at ?? l.created_at;
          return { ...l, lastTouch: last };
        })
        .filter((l) => l.lastTouch < sevenAgo.toISOString());

      const idleByOwner = new Map<string, any[]>();
      idleLeads.forEach((l) => {
        if (!l.owner_id) return;
        const list = idleByOwner.get(l.owner_id) ?? [];
        list.push(l);
        idleByOwner.set(l.owner_id, list);
      });

      const idleAlerts = Array.from(idleByOwner.entries()).map(([ownerId, leads]) => {
        const p = profileById.get(ownerId);
        return {
          ownerId,
          ownerName: p?.full_name_ar ?? p?.full_name_en ?? "Unknown",
          count: leads.length,
        };
      });

      // Smart Insights
      // Smart Insights
      // Smart Insights
      const insights = [];

      const fifteenDaysAgo = new Date();
      fifteenDaysAgo.setDate(fifteenDaysAgo.getDate() - 15);
      const accountsWithoutLeads = projects.filter((p) => {
        if (!p.created_at || new Date(p.created_at) > fifteenDaysAgo) return false;
        return !allLeads.some((l) => l.project_id === p.id);
      });
      if (accountsWithoutLeads.length > 0) {
        insights.push({
          id: "accounts-no-leads",
          type: "warning",
          textEn: `${accountsWithoutLeads.length} account${accountsWithoutLeads.length > 1 ? "s" : ""} have no leads in 15 days`,
          textAr: `${accountsWithoutLeads.length} حسابات بدون عملاء محتملين لأكثر من 15 يومًا`,
          link: "/admin/projects",
          items: accountsWithoutLeads.map((p) => {
            const memberProfileId = p.project_members?.[0]?.profile_id;
            const owner = memberProfileId ? profiles.find((pr) => pr.id === memberProfileId) : null;
            return {
              id: p.id,
              name: p.name_en || "Unknown Account",
              badgeText: owner ? owner.full_name_en || "Unknown" : null,
              badgeEmoji: "👤",
              link: `/admin/projects/${p.id}`,
            };
          }),
        });
      }

      if (idleLeads.length > 0) {
        insights.push({
          id: "leads-no-activities",
          type: "warning",
          textEn: `${idleLeads.length} lead${idleLeads.length > 1 ? "s" : ""} have no activity in 7 days`,
          textAr: `${idleLeads.length} عملاء محتملين بدون نشاط منذ 7 أيام`,
          link: "/admin/leads",
          items: idleLeads.map((l) => {
            const owner = profiles.find((p) => p.id === l.owner_id);
            return {
              id: l.id,
              name: l.company_en,
              badgeText: owner ? owner.full_name_en || "Unknown" : null,
              badgeEmoji: "👤",
              link: `/admin/leads/${l.id}`,
            };
          }),
        });
      }

      const employeesWithoutCheckin = profiles.filter((p) => {
        const att = attendance.find((a) => a.profile_id === p.id);
        return !att || (!att.check_in && !att.check_out);
      });
      if (employeesWithoutCheckin.length > 0) {
        insights.push({
          id: "missing-checkins",
          type: "error",
          textEn: `${employeesWithoutCheckin.length} employee${employeesWithoutCheckin.length > 1 ? "s" : ""} haven't checked in today`,
          textAr: `${employeesWithoutCheckin.length} موظفين لم يسجلوا حضور اليوم`,
          link: "/admin/attendance",
          items: employeesWithoutCheckin.map((p) => ({
            id: p.id,
            name: p.full_name_en || "Unknown",
            badgeText: p.title_en || "Employee",
            badgeEmoji: "👔",
            link: `/admin/employees/${p.id}`,
          })),
        });
      }

      const in7Days = new Date();
      in7Days.setDate(in7Days.getDate() + 7);
      const leadsClosingSoon = allLeads.filter((l) => {
        if (l.status === "won" || l.status === "lost" || !l.expected_close_date) return false;
        const closeDate = new Date(l.expected_close_date);
        return closeDate >= new Date() && closeDate <= in7Days;
      });
      if (leadsClosingSoon.length > 0) {
        insights.push({
          id: "leads-closing-soon",
          type: "info",
          textEn: `${leadsClosingSoon.length} lead${leadsClosingSoon.length > 1 ? "s" : ""} closing in the next 7 days`,
          textAr: `${leadsClosingSoon.length} عملاء محتملين من المتوقع إغلاقهم قريباً`,
          link: "/admin/leads",
          items: leadsClosingSoon.map((l) => {
            const owner = profiles.find((p) => p.id === l.owner_id);
            return {
              id: l.id,
              name: l.company_en,
              badgeText: owner ? owner.full_name_en || "Unknown" : null,
              badgeEmoji: "👤",
              link: `/admin/leads/${l.id}`,
            };
          }),
        });
      }

      // Recent Wins (Last 5 won leads)
      const recentWins = allLeads
        .filter((l) => l.status === "won")
        .sort((a, b) => (b.updated_at > a.updated_at ? 1 : -1))
        .map((l) => ({ ...l, ownerDetails: getOwner(l.owner_id) }))
        .slice(0, 5);

      // Calculate inactive leads
      let inactive7Days = 0;
      let inactive15Days = 0;
      const nowMs = Date.now();

      allLeads.forEach((l) => {
        if (isInactiveLead(l.status)) {
          const tMs = new Date(l.updated_at).getTime();
          if (!isNaN(tMs)) {
            const diffDays = Math.floor((nowMs - tMs) / (1000 * 60 * 60 * 24));
            if (diffDays >= 15) inactive15Days++;
            else if (diffDays >= 7) inactive7Days++;
          }
        }
      });

      return {
        kpis: {
          totalLeads,
          activeProjects,
          revenueForecast,
          conversion,
          wonValue,
          openLeadValue,
          inactive7Days,
          inactive15Days,
        },
        pipeline,
        funnel,
        trend,
        revenueMonths,
        performers,
        quick,
        quotesByStatus,
        totalQuoteValue,
        totalQuotes: quotations.length,
        sources,
        upcoming,
        overdue,
        recentActivities,
        idleAlerts,
        insights,
        recentWins,
        rangeKey: range,
      };
    },
  });
}

function toCsv(rows: Array<Record<string, any>>): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join(
    "\n",
  );
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function AdminDashboard() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const { profile, role, isSuperAdmin } = useAuth();
  const [range, setRange] = useState<RangeKey>("30d");
  const { data, isLoading, isFetching, refetch } = useDashboardData(range);
  const { onlineUserIds, users } = useStoreState();

  // Derive real online employee objects from presence data.
  const onlineEmployees = useMemo(() => {
    if (!onlineUserIds.length) return [];
    const onlineSet = new Set(onlineUserIds);
    return users
      .filter((u) => onlineSet.has(u.id))
      .map((u) => ({
        id: u.id,
        name: u.name,
        nameAr: u.nameAr ?? "",
        avatar: u.avatarUrl ?? "",
        initials: (u.name || "U")
          .split(" ")
          .map((s) => s[0])
          .slice(0, 2)
          .join("")
          .toUpperCase(),
      }));
  }, [onlineUserIds, users]);

  const initials = (profile?.full_name_en ?? profile?.email ?? "U")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  useEffect(() => {
    if (data?.idleAlerts && data.idleAlerts.length > 0) {
      const todayKey = `idle-alerts-shown-${new Date().toISOString().slice(0, 10)}`;
      if (!sessionStorage.getItem(todayKey)) {
        sessionStorage.setItem(todayKey, "1");
        // Use a short timeout to ensure toasts don't clump or overlap initial mounting
        setTimeout(() => {
          data.idleAlerts.forEach((a) => {
            if (lang === "ar") {
              toast.warning(`الموظف ${a.ownerName} لديه ${a.count} عملاء بدون نشاط منذ أسبوع`);
            } else {
              toast.warning(
                `Employee ${a.ownerName} has ${a.count} idle leads (no activity in 7 days)`,
              );
            }
          });
        }, 500);
      }
    }
  }, [data, lang]);
  const user = {
    name:
      lang === "ar"
        ? (profile?.full_name_ar ?? profile?.full_name_en ?? "")
        : (profile?.full_name_en ?? ""),
    role: role ? t(role as any) : t("admin"),
    initials,
    photo: profile?.avatar_url ?? "",
  };

  const maxRevenue = useMemo(
    () => Math.max(1, ...(data?.revenueMonths.map((m) => m.value) ?? [1])),
    [data],
  );
  const maxFunnel = useMemo(
    () => Math.max(1, ...(data?.funnel.map((s) => s.count) ?? [1])),
    [data],
  );

  const rangeLabels: Record<RangeKey, string> = {
    "7d": t("7d") as string,
    "30d": t("30d") as string,
    "90d": t("90d") as string,
    ytd: t("ytd") as string,
    allTime: t("allTime") as string,
  };

  const handleExport = () => {
    if (!data) return;
    const rows = [
      ...data.pipeline.map((p) => ({
        section: "pipeline",
        key: p.key,
        label: p.label,
        count: p.count,
        value: p.value,
      })),
      ...data.quotesByStatus.map((q) => ({
        section: "quotations",
        key: q.key,
        label: q.label,
        count: q.count,
        value: q.value,
      })),
      ...data.sources.map((s) => ({
        section: "sources",
        key: s.name,
        label: s.name,
        count: s.count,
        value: s.pct,
      })),
      ...data.revenueMonths.map((m) => ({
        section: "revenue",
        key: m.label,
        label: m.label,
        count: m.count,
        value: m.value,
      })),
    ];
    downloadCsv(`dashboard-${range}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
  };

  if (isLoading || !data) {
    return (
      <AppShell panel="admin" user={user} pageTitle={t("overview")}>
        <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
          Loading…
        </div>
      </AppShell>
    );
  }

  const {
    kpis,
    pipeline,
    funnel,
    trend,
    revenueMonths,
    performers,
    quick,
    quotesByStatus,
    totalQuoteValue,
    totalQuotes,
    sources,
    upcoming,
    overdue,
    recentActivities,
    insights,
    recentWins,
  } = data;
  const maxTrend = Math.max(1, ...trend);
  const maxPipeline = Math.max(1, ...pipeline.map((x) => x.value));

  return (
    <AppShell panel="admin" user={user} pageTitle={t("overview")}>
      {/* Header: range, refresh, export */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card p-3 shadow-[var(--shadow-soft)]">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-secondary/50 p-1">
          {RANGE_KEYS.map((k) => (
            <button
              key={k}
              onClick={() => setRange(k)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                range === k
                  ? "bg-[#ff5722] text-white shadow-sm font-bold"
                  : "text-muted-foreground hover:bg-background/80 hover:text-foreground"
              }`}
            >
              {rangeLabels[k]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground shadow-2xs transition hover:bg-secondary cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            {t("refresh")}
          </button>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:from-orange-600 hover:to-amber-600 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {t("exportCSV")}
          </button>
        </div>
      </div>

      {/* Quick actions */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link
          to="/admin/leads"
          className="group flex items-center gap-3.5 rounded-2xl border border-orange-200/80 bg-gradient-to-r from-orange-50/90 via-amber-50/40 to-orange-100/30 p-4 shadow-[var(--shadow-soft)] transition-all hover:shadow-md hover:border-orange-300 dark:border-orange-900/40 dark:bg-orange-950/20"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400 transition-transform group-hover:scale-105">
            <Plus className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-foreground">{t("newLead")}</div>
            <div className="text-xs text-muted-foreground">{t("captureOpportunity")}</div>
          </div>
          <ChevronRight className="ms-auto h-4 w-4 text-muted-foreground transition group-hover:text-primary group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
        </Link>
        <Link
          to="/admin/activities"
          className="group flex items-center gap-3.5 rounded-2xl border border-sky-200/80 bg-gradient-to-r from-sky-50/90 via-blue-50/40 to-cyan-100/30 p-4 shadow-[var(--shadow-soft)] transition-all hover:shadow-md hover:border-sky-300 dark:border-sky-900/40 dark:bg-sky-950/20"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 transition-transform group-hover:scale-105">
            <ActivityIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-foreground">{t("addActivity")}</div>
            <div className="text-xs text-muted-foreground">{t("logTouchpoint")}</div>
          </div>
          <ChevronRight className="ms-auto h-4 w-4 text-muted-foreground transition group-hover:text-sky-600 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
        </Link>
        {isSuperAdmin && (
          <Link
            to="/admin/settings"
            className="group flex items-center gap-3.5 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-teal-50/40 to-emerald-100/30 p-4 shadow-[var(--shadow-soft)] transition-all hover:shadow-md hover:border-emerald-300 dark:border-emerald-900/40 dark:bg-emerald-950/20"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 transition-transform group-hover:scale-105">
              <UserPlus className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-foreground">{t("inviteUser")}</div>
              <div className="text-xs text-muted-foreground">{t("onboardTeammate")}</div>
            </div>
            <ChevronRight className="ms-auto h-4 w-4 text-muted-foreground transition group-hover:text-emerald-600 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
          </Link>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5 animate-in slide-in-from-bottom-4 fade-in duration-500 delay-75 fill-mode-both">
        <Link to="/admin/leads" className="group/kpi block cursor-pointer h-full">
          <KpiCard
            label={t("totalLeads")}
            value={kpis.totalLeads.toLocaleString()}
            icon={Users}
            watermark={Users}
            accent="primary"
            delta={12}
          />
        </Link>
        <Link to="/admin/projects" className="group/kpi block cursor-pointer h-full">
          <KpiCard
            label={t("activeProjects")}
            value={String(kpis.activeProjects)}
            icon={Briefcase}
            watermark={Briefcase}
            accent="info"
            delta={8}
          />
        </Link>
        <Link to="/admin/pipeline" className="group/kpi block cursor-pointer h-full">
          <KpiCard
            label={t("revenueForecast")}
            value={fmtMoney(kpis.revenueForecast)}
            icon={TrendingUp}
            watermark={TrendingUp}
            accent="success"
            delta={24}
          />
        </Link>
        <Link to="/admin/leads" className="group/kpi block cursor-pointer h-full">
          <KpiCard
            label={t("conversionRate")}
            value={`${kpis.conversion}%`}
            icon={Target}
            watermark={Target}
            accent="warning"
            delta={0}
          />
        </Link>
        <div
          onClick={() => navigate({ to: "/admin/reports/inactive-leads" })}
          className="group/kpi block cursor-pointer h-full"
        >
          <KpiCard
            label={lang === "ar" ? "عملاء غير نشطين" : "Inactive Leads"}
            value={String(kpis.inactive7Days + kpis.inactive15Days)}
            subText={
              <div className="flex items-center gap-1.5 mt-0.5">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate({
                      to: "/admin/reports/inactive-leads",
                      search: { age: "7-14" } as any,
                    });
                  }}
                  className="hover:underline transition-colors focus:outline-hidden"
                >
                  {lang === "ar" ? `(${kpis.inactive7Days}) 7 أيام` : `${kpis.inactive7Days} (7d)`}
                </button>
                <span className="text-muted-foreground/60 text-[10px]">|</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate({
                      to: "/admin/reports/inactive-leads",
                      search: { age: "14+" } as any,
                    });
                  }}
                  className="hover:underline transition-colors focus:outline-hidden"
                >
                  {lang === "ar"
                    ? `(${kpis.inactive15Days}) 15 يوم`
                    : `${kpis.inactive15Days} (15d)`}
                </button>
              </div>
            }
            icon={Clock}
            watermark={Clock}
            accent="purple"
            delta={-11}
          />
        </div>
      </div>

      {/* Online Now — real-time presence via Supabase */}
      {onlineEmployees.length > 0 && (
        <div className="mt-6 mb-2 flex flex-wrap items-center gap-3 animate-in fade-in duration-500 delay-100">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
            <span className="text-xs font-bold tracking-wide text-foreground">
              {lang === "ar" ? "متصل الآن:" : "Online Now:"}
            </span>
          </div>
          <div className="flex items-center -space-x-1.5 rtl:space-x-reverse">
            {onlineEmployees.slice(0, 6).map((emp) => (
              <div
                key={emp.id}
                className="relative group inline-block"
                title={lang === "ar" && emp.nameAr ? emp.nameAr : emp.name}
              >
                {emp.avatar ? (
                  <img
                    src={emp.avatar}
                    alt={emp.name}
                    className="h-8 w-8 rounded-full border-2 border-background object-cover shadow-sm transition-transform group-hover:scale-110 group-hover:z-10 relative z-0"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-background bg-amber-100 text-[10px] font-bold text-amber-800 shadow-sm transition-transform group-hover:scale-110 group-hover:z-10 relative z-0 dark:bg-amber-900/40 dark:text-amber-300">
                    {emp.initials}
                  </div>
                )}
              </div>
            ))}
            {onlineEmployees.length > 6 && (
              <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-background bg-secondary text-[11px] font-bold text-muted-foreground shadow-sm">
                +{onlineEmployees.length - 6}
              </div>
            )}
          </div>
          <span className="h-4 w-px bg-border/80" />
          <span className="text-xs font-medium text-muted-foreground">
            {onlineEmployees.length} {lang === "ar" ? "متصل" : "online"}
          </span>
        </div>
      )}

      {/* Revenue chart + Pipeline funnel */}
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3 animate-in slide-in-from-bottom-4 fade-in duration-500 delay-150 fill-mode-both">
        <div className="lg:col-span-2 rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 text-orange-600 dark:bg-orange-500/20 dark:text-orange-400">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-foreground">
                  {t("revenueWonDeals")}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t("last12MonthsTotalWon")}:{" "}
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {fmtMoney(kpis.wonValue)}
                  </span>
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-secondary/40 px-3 py-1.5 text-xs font-semibold text-foreground">
              {lang === "ar" ? "شهري" : "Monthly"}
            </span>
          </div>
          <div className="mt-6 h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueMonths} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#9333ea" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#9333ea" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  tickFormatter={(val) => {
                    if (val === 0) return "0";
                    if (val >= 1000000) return `$${(val / 1000000).toFixed(1)}M`;
                    return `$${(val / 1000).toFixed(0)}k`;
                  }}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      return (
                        <div className="rounded-xl border border-border/80 bg-background/95 backdrop-blur-sm p-3 shadow-lg">
                          <div className="mb-1 text-[10px] font-bold uppercase text-muted-foreground">
                            {payload[0].payload.label}
                          </div>
                          <div className="flex flex-col">
                            <span className="text-sm font-bold text-purple-600 dark:text-purple-400">
                              {fmtMoney(payload[0].value as number)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {payload[0].payload.count} {t("leadsCount")}
                            </span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#9333ea"
                  strokeWidth={3}
                  fillOpacity={1}
                  fill="url(#colorValue)"
                  activeDot={{ r: 6, strokeWidth: 2, stroke: "#ffffff", fill: "#9333ea" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
              <Filter className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-foreground">
                {t("pipelineFunnel")}
              </h3>
              <p className="text-xs text-muted-foreground">{t("dropOffBetweenStages")}</p>
            </div>
          </div>
          <div className="mt-5 space-y-2.5">
            {funnel.map((s, idx) => {
              const widthPct = (s.count / maxFunnel) * 100;
              return (
                <div key={s.key}>
                  {idx > 0 && s.dropFromPrev > 0 && (
                    <div className="mb-1 flex items-center justify-end pe-1.5 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                      ↓ {s.dropFromPrev}% drop-off
                    </div>
                  )}
                  <div className="relative flex h-9 items-center overflow-hidden rounded-xl bg-secondary/70">
                    <div
                      className="flex h-full items-center justify-between rounded-xl px-3 text-xs font-bold text-white shadow-xs transition-all duration-500"
                      style={{ width: `${Math.max(widthPct, 22)}%`, background: s.color }}
                    >
                      <span className="truncate">
                        {t(("stage" + s.key.charAt(0).toUpperCase() + s.key.slice(1)) as any)}
                      </span>
                    </div>
                    <span className="ms-auto pe-3 font-mono text-xs font-bold text-foreground/80">
                      {s.count}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Pipeline by stage + Top performers (existing) */}
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3 animate-in slide-in-from-bottom-4 fade-in duration-500 delay-200 fill-mode-both">
        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-foreground">
              {t("pipelineByStage")}
            </h3>
            <span className="text-xs text-muted-foreground">{rangeLabels[range]}</span>
          </div>
          <div className="mt-5 space-y-3">
            {pipeline.map((s) => {
              const pct = (s.value / maxPipeline) * 100;
              return (
                <div key={s.key}>
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                      <span className="font-semibold text-foreground">
                        {t(("stage" + s.key.charAt(0).toUpperCase() + s.key.slice(1)) as any)}
                      </span>
                      <span className="text-muted-foreground">
                        · {s.count} {t("leadsCount")}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-foreground">
                      {fmtMoney(s.value)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, background: s.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 border-t border-border pt-5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                {t("leadsTrendTitle")}
              </h4>
              <span className="text-[10px] text-muted-foreground">Last 8 weeks</span>
            </div>
            <div className="mt-4 flex h-24 items-end gap-1.5">
              {trend.map((v, i) => (
                <div
                  key={i}
                  className="group flex-1 rounded-t-md bg-gradient-to-t from-primary/30 to-primary transition-all hover:from-primary hover:to-primary/80"
                  style={{ height: `${(v / maxTrend) * 100}%` }}
                  title={`Week ${i + 1}: ${v}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <h3 className="font-display text-base font-bold text-foreground">{t("topPerformers")}</h3>
          <div className="mt-5 space-y-4">
            {performers.length === 0 && (
              <div className="text-xs text-muted-foreground">No data yet</div>
            )}
            {performers.map((e, idx) => {
              const textColor =
                e.pct >= 100
                  ? "text-emerald-600"
                  : e.pct >= 75
                    ? "text-amber-600"
                    : "text-rose-600";
              const bgBadge =
                e.pct >= 100
                  ? "bg-emerald-100 text-emerald-700"
                  : e.pct >= 75
                    ? "bg-amber-100 text-amber-700"
                    : "bg-rose-100 text-rose-700";
              const init = e.name
                .split(" ")
                .map((s) => s[0])
                .slice(0, 2)
                .join("")
                .toUpperCase();
              return (
                <Link
                  key={e.id}
                  to="/admin/employees/$employeeId"
                  params={{ employeeId: e.id }}
                  className="flex items-center gap-3 rounded-lg p-2 -mx-2 transition hover:bg-accent"
                >
                  <div className="relative">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold ${bgBadge}`}
                    >
                      {init}
                    </div>
                    {idx === 0 && (
                      <span className="absolute -top-1 -end-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
                        1
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-foreground">{e.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{e.role}</div>
                  </div>
                  <div className="text-end">
                    <div className={`font-mono text-sm font-bold ${textColor}`}>
                      {e.target > 0 ? `${e.pct}%` : fmtMoney(e.achieved)}
                    </div>
                    <div className="text-[10px] uppercase text-muted-foreground">{t("score")}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quotations overview (Hidden) + Lead source mix */}
      <div className="mt-6 grid grid-cols-1 gap-4 animate-in slide-in-from-bottom-4 fade-in duration-500 delay-300 fill-mode-both">
        {/* Hidden: Quotations & Offers overview
        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-foreground">
                {t("quotationsOverview")}
              </h3>
              <p className="text-xs text-muted-foreground">
                {totalQuotes} {t("quotations")} · {t("totalValue")}{" "}
                <span className="font-mono font-bold text-foreground">
                  {fmtMoney(totalQuoteValue)}
                </span>
              </p>
            </div>
            <Link to="/admin/offers" className="text-xs font-semibold text-primary hover:underline">
              {t("viewAll")}
            </Link>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {quotesByStatus.map((q) => (
              <div key={q.key} className="rounded-lg border border-border bg-secondary/40 p-3">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: q.color }} />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t(
                      ("quote" +
                        q.key
                          .split("_")
                          .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1))
                          .join("")) as any,
                    )}
                  </span>
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground">{q.count}</div>
                <div className="font-mono text-xs text-muted-foreground">{fmtMoney(q.value)}</div>
              </div>
            ))}
          </div>
        </div>
        */}

        <div className="rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-foreground">{t("leadSources")}</h3>
              <p className="text-xs text-muted-foreground">{t("whereLeadsComeFrom")}</p>
            </div>
            <Link to="/admin/leads" className="text-xs font-semibold text-primary hover:underline">
              {t("viewAll")}
            </Link>
          </div>
          {sources.length === 0 ? (
            <div className="mt-6 text-xs text-muted-foreground">{t("noSourceData")}</div>
          ) : (
            <div className="mt-5 grid grid-cols-1 items-center gap-6 sm:grid-cols-3">
              {/* Donut & Total */}
              <div className="flex items-center justify-center gap-4">
                <div className="relative h-28 w-28 shrink-0">
                  <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                    {(() => {
                      let offset = 0;
                      const C = 2 * Math.PI * 15.9155;
                      return sources.map((s) => {
                        const len = (s.pct / 100) * C;
                        const dash = `${len} ${C - len}`;
                        const el = (
                          <circle
                            key={s.name}
                            cx="18"
                            cy="18"
                            r="15.9155"
                            fill="none"
                            stroke={s.color}
                            strokeWidth="4"
                            strokeDasharray={dash}
                            strokeDashoffset={-offset}
                          />
                        );
                        offset += len;
                        return el;
                      });
                    })()}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono text-lg font-bold text-foreground">
                      {sources.reduce((a, b) => a + b.count, 0)}
                    </span>
                    <span className="text-[9px] uppercase tracking-wider text-muted-foreground">
                      leads
                    </span>
                  </div>
                </div>
              </div>

              {/* Sources Breakdown Grid */}
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {sources.slice(0, 6).map((s) => (
                  <div key={s.name} className="flex items-center justify-between rounded-lg border border-border bg-secondary/30 px-3 py-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: s.color }}
                      />
                      <span className="truncate font-semibold text-foreground">{s.name}</span>
                    </div>
                    <span className="font-mono text-xs font-bold text-foreground">
                      {s.count} <span className="text-[10px] text-muted-foreground font-normal">({s.pct}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Upcoming activities + Overdue follow-ups */}
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2 animate-in slide-in-from-bottom-4 fade-in duration-500 delay-500 fill-mode-both">
        <div className="rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-foreground">
                {t("upcomingActivities")}
              </h3>
              <p className="text-xs text-muted-foreground">{t("next7Days")}</p>
            </div>
            <Link
              to="/admin/activities"
              className="text-xs font-semibold text-primary hover:underline"
            >
              {t("viewAll")}
            </Link>
          </div>
          <div className="mt-4 divide-y divide-border">
            {upcoming.length === 0 && (
              <div className="py-6 text-center text-xs text-muted-foreground">
                {t("nothingScheduled7Days")}
              </div>
            )}
            {upcoming.map((a: any) => {
              const Icon =
                iconMap[String(a.type).toLowerCase() as keyof typeof iconMap] ?? Calendar;
              const title = lang === "ar" ? (a.title_ar ?? a.title_en) : a.title_en;
              const d = new Date(a.due_date);
              return (
                <Link
                  key={a.id}
                  to="/admin/activities/$activityId"
                  params={{ activityId: String(a.id) }}
                  className="flex items-center gap-3 py-3 rounded-lg px-2 -mx-2 transition hover:bg-accent"
                >
                  <div className="flex h-10 w-10 flex-col items-center justify-center rounded-lg border border-border bg-secondary text-foreground">
                    <span className="text-[9px] font-bold uppercase text-muted-foreground">
                      {d.toLocaleDateString("en", { month: "short" })}
                    </span>
                    <span className="text-sm font-bold leading-none">{d.getDate()}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <div className="truncate text-sm font-semibold text-foreground">{title}</div>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        {a.due_date}
                        {a.time ? ` · ${a.time}` : ""}
                      </span>
                      {a.ownerDetails && (
                        <>
                          <span>·</span>
                          <span className="flex items-center gap-1.5">
                            {a.ownerDetails.avatar ? (
                              <img
                                src={a.ownerDetails.avatar}
                                alt={a.ownerDetails.name}
                                className="h-4 w-4 rounded-full object-cover"
                              />
                            ) : (
                              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[8px] font-bold text-primary">
                                {a.ownerDetails.initials}
                              </span>
                            )}
                            <span className="truncate max-w-[80px]">
                              {lang === "ar" && a.ownerDetails.nameAr
                                ? a.ownerDetails.nameAr
                                : a.ownerDetails.name}
                            </span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {a.status === "in_progress" ? (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                      {t("live")}
                    </span>
                  ) : (
                    <Clock className="h-4 w-4 text-muted-foreground" />
                  )}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              <h3 className="font-display text-base font-bold text-foreground">
                {t("overdueFollowUps")}
              </h3>
            </div>
            <span className="text-xs text-muted-foreground">{t("noTouch14Days")}</span>
          </div>
          <div className="mt-4 divide-y divide-border">
            {overdue.length === 0 && (
              <div className="py-6 text-center text-xs text-emerald-600">{t("allCaughtUp")}</div>
            )}
            {overdue.map((l: any) => {
              const days = Math.floor(
                (Date.now() - new Date(l.lastTouch).getTime()) / (1000 * 60 * 60 * 24),
              );
              return (
                <Link
                  key={l.id}
                  to="/admin/leads/$leadId"
                  params={{ leadId: String(l.id) }}
                  className="flex items-center gap-3 py-3 rounded-lg px-2 -mx-2 transition hover:bg-accent"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-foreground">
                      {lang === "ar" && l.company_ar ? l.company_ar : l.company_en}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>
                        {days} {t("daysInactive")}
                      </span>
                      <span>·</span>
                      <StatusBadge
                        status={l.status}
                        label={t(
                          ("stage" + l.status.charAt(0).toUpperCase() + l.status.slice(1)) as any,
                        )}
                      />
                      {l.ownerDetails && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                            {l.ownerDetails.avatar ? (
                              <img
                                src={l.ownerDetails.avatar}
                                className="h-4 w-4 rounded-full object-cover"
                              />
                            ) : (
                              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary/10 text-[9px] font-bold text-primary">
                                {l.ownerDetails.initials}
                              </span>
                            )}
                            {lang === "ar" && l.ownerDetails.nameAr
                              ? l.ownerDetails.nameAr
                              : l.ownerDetails.name}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="font-mono text-sm font-bold text-foreground">
                      {fmtMoney(Number(l.value ?? 0))}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent activities + Quick status (existing) */}
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-foreground">
              {t("recentActivities")}
            </h3>
            <Link
              to="/admin/activities"
              className="text-xs font-semibold text-primary hover:underline"
            >
              {t("viewAll")}
            </Link>
          </div>
          <div className="mt-4 divide-y divide-border">
            {recentActivities.length === 0 && (
              <div className="py-4 text-xs text-muted-foreground">No activities yet</div>
            )}
            {recentActivities.map((a: any) => {
              const Icon =
                iconMap[String(a.type).toLowerCase() as keyof typeof iconMap] ?? Calendar;
              const title = lang === "ar" ? (a.title_ar ?? a.title_en) : a.title_en;
              return (
                <Link
                  key={a.id}
                  to="/admin/activities/$activityId"
                  params={{ activityId: String(a.id) }}
                  className="flex items-center gap-3 py-3 rounded-lg px-2 -mx-2 transition hover:bg-accent"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-foreground">{title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        {formatDate(a.due_date)}
                        {a.time ? ` · ${a.time.substring(0, 5)}` : ""}
                      </span>
                      {a.ownerDetails && (
                        <>
                          <span>·</span>
                          <span className="flex items-center gap-1">
                            {a.ownerDetails.avatar ? (
                              <img
                                src={a.ownerDetails.avatar}
                                alt={a.ownerDetails.name}
                                className="h-3.5 w-3.5 rounded-full object-cover"
                              />
                            ) : (
                              <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[8px] font-bold text-primary">
                                {a.ownerDetails.initials}
                              </span>
                            )}
                            <span className="truncate max-w-[80px]">
                              {lang === "ar" && a.ownerDetails.nameAr
                                ? a.ownerDetails.nameAr
                                : a.ownerDetails.name}
                            </span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {a.status === "done" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : a.status === "in_progress" ? (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                      {t("live")}
                    </span>
                  ) : (
                    <Clock className="h-4 w-4 text-muted-foreground" />
                  )}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <h3 className="font-display text-base font-bold text-foreground">
            {t("quickStatusTitle")}
          </h3>
          <div className="mt-4 space-y-3 text-sm">
            {[
              { lKey: "newLeadsToday", v: quick.newToday, b: "new" },
              { lKey: "awaitingProposal", v: quick.awaitingProposal, b: "proposal" },
              { lKey: "inNegotiation", v: quick.inNegotiation, b: "negotiation" },
              { lKey: "closedWonWeek", v: quick.wonWeek, b: "won" },
              { lKey: "lostWeek", v: quick.lostWeek, b: "lost" },
            ].map((r) => (
              <Link
                key={r.lKey}
                to="/admin/leads"
                className="flex items-center justify-between rounded-lg p-2 -mx-2 transition hover:bg-accent"
              >
                <span className="text-muted-foreground">{t(r.lKey as any)}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-foreground">{r.v}</span>
                  <StatusBadge status={r.b} />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Smart Insights Grid */}
      {insights.length > 0 && (
        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2 animate-in slide-in-from-bottom-4 fade-in duration-500">
          {insights.map((insight: any) => {
            const Icon =
              insight.type === "error"
                ? AlertTriangle
                : insight.type === "warning"
                  ? Clock
                  : Sparkles;
            const bg =
              insight.type === "error"
                ? "bg-rose-50/50 border-rose-200 text-rose-700 dark:bg-rose-950/20 dark:border-rose-900/50"
                : insight.type === "warning"
                  ? "bg-amber-50/50 border-amber-200 text-amber-700 dark:bg-amber-950/20 dark:border-amber-900/50"
                  : "bg-blue-50/50 border-blue-200 text-blue-700 dark:bg-blue-950/20 dark:border-blue-900/50";
            const iconColor =
              insight.type === "error"
                ? "text-rose-600"
                : insight.type === "warning"
                  ? "text-amber-600"
                  : "text-blue-600";
            return (
              <div
                key={insight.id}
                className={`flex flex-col rounded-xl border shadow-[var(--shadow-soft)] bg-card overflow-hidden`}
              >
                {/* Header Section */}
                <div className={`flex items-center gap-3 p-4 border-b ${bg}`}>
                  <Icon className={`h-5 w-5 ${iconColor}`} />
                  <span className="font-display text-sm font-bold text-foreground">
                    {lang === "ar" ? insight.textAr : insight.textEn}
                  </span>
                  <Link
                    to={insight.link}
                    className="ms-auto text-xs font-semibold hover:underline opacity-70"
                  >
                    {t("viewAll")}
                  </Link>
                </div>

                {/* Items List */}
                <div className="flex-1 p-4 bg-card max-h-[300px] overflow-y-auto">
                  {!insight.items || insight.items.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                      No specific items to list.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {insight.items.map((item: any) => {
                        return (
                          <Link
                            key={item.id}
                            to={item.link}
                            className="group/item flex items-center justify-between rounded-lg border border-border/50 bg-secondary/30 p-3 shadow-sm transition hover:bg-accent hover:border-primary/50"
                          >
                            <span className="font-semibold text-sm text-foreground truncate max-w-[60%]">
                              {item.name}
                            </span>
                            <div className="flex items-center gap-2 text-muted-foreground shrink-0">
                              {item.badgeText && (
                                <span className="text-[10px] uppercase tracking-wider font-semibold bg-background px-2 py-1 rounded-md border shadow-sm">
                                  {item.badgeEmoji} {item.badgeText}
                                </span>
                              )}
                              {item.ownerName && !item.badgeText && (
                                <span className="text-[10px] uppercase tracking-wider font-semibold bg-background px-2 py-1 rounded-md border shadow-sm">
                                  👤 {item.ownerName}
                                </span>
                              )}
                              <ArrowUpRight className="h-4 w-4 opacity-50 transition group-hover/item:text-primary group-hover/item:opacity-100" />
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Wins Feed */}
      <div className="mt-6 animate-in slide-in-from-bottom-4 fade-in duration-500 delay-700 fill-mode-both">
        <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-emerald-100/50 p-6 shadow-[var(--shadow-soft)] dark:border-emerald-900/50 dark:from-emerald-950/20 dark:to-emerald-900/10">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-white shadow-sm">
                <Trophy className="h-4 w-4" />
              </div>
              <h3 className="font-display text-base font-bold text-emerald-900 dark:text-emerald-100">
                {t("recentWins" as any) || "Recent Wins"}
              </h3>
            </div>
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {t("latestClosedDeals" as any) || "Latest closed deals"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {recentWins.length === 0 ? (
              <div className="col-span-full py-4 text-center text-sm text-emerald-600/70">
                {t("noRecentWins" as any) || "No closed deals yet this period. Keep pushing!"}
              </div>
            ) : (
              recentWins.map((win: any) => (
                <div
                  key={win.id}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-white/40 bg-white/60 p-4 shadow-sm backdrop-blur transition-all hover:-translate-y-1 hover:bg-white/90 hover:shadow-md dark:border-emerald-800/30 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                        {t("won")}
                      </span>
                      <span className="text-[10px] text-emerald-600/70 dark:text-emerald-400/70">
                        {new Date(win.updated_at).toLocaleDateString("en", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </div>
                    <div className="mt-2 truncate font-bold text-foreground">
                      {lang === "ar" && win.company_ar ? win.company_ar : win.company_en}
                    </div>
                    <div className="mt-1 font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                      {fmtMoney(Number(win.value ?? 0))}
                    </div>
                  </div>

                  {win.ownerDetails && (
                    <div className="mt-4 flex items-center gap-2 border-t border-emerald-100 pt-3 dark:border-emerald-900/30">
                      {win.ownerDetails.avatar ? (
                        <img
                          src={win.ownerDetails.avatar}
                          alt={win.ownerDetails.name}
                          className="h-6 w-6 rounded-full object-cover ring-2 ring-emerald-50 dark:ring-emerald-900"
                        />
                      ) : (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-200 text-[10px] font-bold text-emerald-800 dark:bg-emerald-800 dark:text-emerald-200">
                          {win.ownerDetails.initials}
                        </span>
                      )}
                      <span className="truncate text-xs font-medium text-emerald-800 dark:text-emerald-300">
                        {lang === "ar" && win.ownerDetails.nameAr
                          ? win.ownerDetails.nameAr
                          : win.ownerDetails.name}
                      </span>
                    </div>
                  )}
                  <div className="pointer-events-none absolute -bottom-6 -end-6 opacity-0 transition-opacity duration-500 group-hover:opacity-10 text-emerald-600">
                    <Sparkles className="h-20 w-20" />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
