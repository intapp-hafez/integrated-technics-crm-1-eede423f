import React, { useMemo, useState } from "react";
import {
  Activity as ActivityIcon,
  ArrowUpDown,
  CalendarDays,
  Download,
  Filter,
  LayoutGrid,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  Table2,
  Users2,
} from "lucide-react";
import type { Activity, ActivityStatus, ActivityType } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type AdvPeriod = "today" | "yesterday" | "last7" | "last14" | "thisMonth";
type ViewMode = "breakdown" | "matrix";
type TypeGroup = "all" | "Meeting" | "Site Visit" | "Call" | "Email" | "Follow-up" | "Other";
type SortField = "name" | "total" | "Meeting" | "Site Visit" | "Call" | "Email" | "Follow-up" | "Other";

export interface AdvancedDrillDown {
  owner: string;
  period: AdvPeriod | "all";
  type?: ActivityType | "all";
  status?: ActivityStatus | "all";
}

interface AdvancedFilterTabProps {
  activities: Activity[];
  getOwnerPhoto: (name?: string, fallbackPhoto?: string) => string | undefined;
  onDrillDown?: (params: AdvancedDrillDown) => void;
}

const ADV_PERIODS: { key: AdvPeriod; en: string; ar: string }[] = [
  { key: "today", en: "Today", ar: "اليوم" },
  { key: "yesterday", en: "Yesterday", ar: "أمس" },
  { key: "last7", en: "Last 7 Days", ar: "آخر 7 أيام" },
  { key: "last14", en: "Last 14 Days", ar: "آخر 14 يوم" },
  { key: "thisMonth", en: "This Month", ar: "هذا الشهر" },
];

const TYPE_CHIPS: { key: TypeGroup; en: string; ar: string }[] = [
  { key: "all", en: "All Types", ar: "كل الأنواع" },
  { key: "Call", en: "Calls", ar: "مكالمات" },
  { key: "Meeting", en: "Meetings", ar: "اجتماعات" },
  { key: "Site Visit", en: "Site Visits", ar: "زيارات موقع" },
  { key: "Email", en: "Emails", ar: "رسائل بريد" },
  { key: "Follow-up", en: "Follow-ups", ar: "متابعات" },
  { key: "Other", en: "Other", ar: "أخرى" },
];

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function inAdvPeriod(dateStr: string, period: AdvPeriod): boolean {
  if (!dateStr) return false;
  const d = startOfDay(new Date(dateStr + "T00:00:00"));
  if (Number.isNaN(d.getTime())) return false;
  const today = startOfDay(new Date());

  if (period === "today") return d.getTime() === today.getTime();
  if (period === "yesterday") {
    const y = new Date(today);
    y.setDate(today.getDate() - 1);
    return d.getTime() === y.getTime();
  }
  if (period === "last7") {
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    return d >= start && d <= today;
  }
  if (period === "last14") {
    const start = new Date(today);
    start.setDate(today.getDate() - 13);
    return d >= start && d <= today;
  }
  if (period === "thisMonth") {
    return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
  }
  return false;
}

function classifyType(type: string): Exclude<TypeGroup, "all"> {
  if (type === "Meeting") return "Meeting";
  if (type === "Site Visit") return "Site Visit";
  if (type === "Call") return "Call";
  if (type === "Email") return "Email";
  if (type === "Follow-up") return "Follow-up";
  return "Other";
}

function getOwnerName(a: Activity): string {
  return a.owner && a.owner !== "Unassigned"
    ? a.owner
    : ((a as any).createdByName ?? "Unassigned");
}

interface TypeCounts {
  total: number;
  Meeting: number;
  "Site Visit": number;
  Call: number;
  Email: number;
  "Follow-up": number;
  Other: number;
  otherBreakdown: Record<string, number>;
}

function emptyCounts(): TypeCounts {
  return {
    total: 0,
    Meeting: 0,
    "Site Visit": 0,
    Call: 0,
    Email: 0,
    "Follow-up": 0,
    Other: 0,
    otherBreakdown: {},
  };
}

function addActivityToCounts(counts: TypeCounts, a: Activity) {
  counts.total += 1;
  const cat = classifyType(a.type);
  counts[cat] += 1;
  if (cat === "Other") {
    counts.otherBreakdown[a.type] = (counts.otherBreakdown[a.type] ?? 0) + 1;
  }
}

export function AdvancedFilterTab({ activities, getOwnerPhoto, onDrillDown }: AdvancedFilterTabProps) {
  const { t, lang } = useI18n();
  const isAr = lang === "ar";

  const [viewMode, setViewMode] = useState<ViewMode>("breakdown");
  const [selectedPeriod, setSelectedPeriod] = useState<AdvPeriod>("last7");
  const [typeFilter, setTypeFilter] = useState<TypeGroup>("all");
  const [statusFilter, setStatusFilter] = useState<ActivityStatus | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>("total");
  const [sortAsc, setSortAsc] = useState(false);

  const statusFiltered = useMemo(() => {
    if (statusFilter === "all") return activities;
    return activities.filter((a) => a.status === statusFilter);
  }, [activities, statusFilter]);

  // Option 1 data: Employee x Activity Type for the selectedPeriod
  const breakdownRows = useMemo(() => {
    const map = new Map<
      string,
      { name: string; initials: string; photo?: string; counts: TypeCounts }
    >();

    for (const a of statusFiltered) {
      if (!inAdvPeriod(a.dueDate, selectedPeriod)) continue;
      const name = getOwnerName(a);
      if (searchQuery.trim() && !name.toLowerCase().includes(searchQuery.trim().toLowerCase())) {
        continue;
      }
      const existing = map.get(name) ?? {
        name,
        initials: name
          .split(" ")
          .map((w) => w[0])
          .slice(0, 2)
          .join("")
          .toUpperCase(),
        photo: getOwnerPhoto(name, (a as any).ownerPhoto),
        counts: emptyCounts(),
      };
      if (!existing.photo) {
        existing.photo = getOwnerPhoto(name, (a as any).ownerPhoto);
      }
      addActivityToCounts(existing.counts, a);
      map.set(name, existing);
    }

    const rows = Array.from(map.values());
    rows.sort((a, b) => {
      if (sortField === "name") {
        return sortAsc ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
      }
      const av = a.counts[sortField];
      const bv = b.counts[sortField];
      return sortAsc ? av - bv : bv - av;
    });
    return rows;
  }, [statusFiltered, selectedPeriod, searchQuery, sortField, sortAsc, getOwnerPhoto]);

  const breakdownTotals = useMemo(() => {
    const totals = emptyCounts();
    for (const r of breakdownRows) {
      totals.total += r.counts.total;
      totals.Meeting += r.counts.Meeting;
      totals["Site Visit"] += r.counts["Site Visit"];
      totals.Call += r.counts.Call;
      totals.Email += r.counts.Email;
      totals["Follow-up"] += r.counts["Follow-up"];
      totals.Other += r.counts.Other;
    }
    return totals;
  }, [breakdownRows]);

  // Option 2 data: Employee x 5 Periods Matrix
  const matrixRows = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        initials: string;
        photo?: string;
        periods: Record<AdvPeriod, TypeCounts>;
        allTime: TypeCounts;
      }
    >();

    for (const a of statusFiltered) {
      if (typeFilter !== "all" && classifyType(a.type) !== typeFilter) continue;
      const name = getOwnerName(a);
      if (searchQuery.trim() && !name.toLowerCase().includes(searchQuery.trim().toLowerCase())) {
        continue;
      }
      const existing = map.get(name) ?? {
        name,
        initials: name
          .split(" ")
          .map((w) => w[0])
          .slice(0, 2)
          .join("")
          .toUpperCase(),
        photo: getOwnerPhoto(name, (a as any).ownerPhoto),
        periods: {
          today: emptyCounts(),
          yesterday: emptyCounts(),
          last7: emptyCounts(),
          last14: emptyCounts(),
          thisMonth: emptyCounts(),
        },
        allTime: emptyCounts(),
      };
      if (!existing.photo) {
        existing.photo = getOwnerPhoto(name, (a as any).ownerPhoto);
      }

      addActivityToCounts(existing.allTime, a);
      for (const p of ADV_PERIODS) {
        if (inAdvPeriod(a.dueDate, p.key)) {
          addActivityToCounts(existing.periods[p.key], a);
        }
      }
      map.set(name, existing);
    }

    const rows = Array.from(map.values()).filter(
      (r) =>
        r.periods.today.total > 0 ||
        r.periods.yesterday.total > 0 ||
        r.periods.last7.total > 0 ||
        r.periods.last14.total > 0 ||
        r.periods.thisMonth.total > 0,
    );
    rows.sort((a, b) => b.periods.thisMonth.total - a.periods.thisMonth.total);
    return rows;
  }, [statusFiltered, typeFilter, searchQuery, getOwnerPhoto]);

  const matrixTotals = useMemo(() => {
    const sums: Record<AdvPeriod, number> = {
      today: 0,
      yesterday: 0,
      last7: 0,
      last14: 0,
      thisMonth: 0,
    };
    let allTime = 0;
    for (const r of matrixRows) {
      for (const p of ADV_PERIODS) {
        sums[p.key] += r.periods[p.key].total;
      }
      allTime += r.allTime.total;
    }
    return { sums, allTime };
  }, [matrixRows]);

  const maxMatrixMonth = useMemo(
    () => Math.max(1, ...matrixRows.map((r) => r.periods.thisMonth.total)),
    [matrixRows],
  );

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === "name");
    }
  };

  const handleExportCsv = () => {
    let headers: string[];
    let lines: string[][];

    if (viewMode === "breakdown") {
      headers = [
        "Employee",
        "Period",
        "Total",
        "Meetings",
        "Site Visits",
        "Calls",
        "Emails",
        "Follow-ups",
        "Other",
      ];
      const periodName = ADV_PERIODS.find((p) => p.key === selectedPeriod)?.en ?? selectedPeriod;
      lines = breakdownRows.map((r) => [
        r.name,
        periodName,
        String(r.counts.total),
        String(r.counts.Meeting),
        String(r.counts["Site Visit"]),
        String(r.counts.Call),
        String(r.counts.Email),
        String(r.counts["Follow-up"]),
        String(r.counts.Other),
      ]);
    } else {
      headers = [
        "Employee",
        "Activity Filter",
        "Today",
        "Yesterday",
        "Last 7 Days",
        "Last 14 Days",
        "This Month",
        "All Time",
      ];
      lines = matrixRows.map((r) => [
        r.name,
        typeFilter,
        String(r.periods.today.total),
        String(r.periods.yesterday.total),
        String(r.periods.last7.total),
        String(r.periods.last14.total),
        String(r.periods.thisMonth.total),
        String(r.allTime.total),
      ]);
    }

    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = "\uFEFF" + [headers, ...lines].map((row) => row.map(escape).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `activities-advanced-filter-${viewMode}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Period Pills (Breakdown) OR Type Chips (Matrix) */}
          {viewMode === "breakdown" ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="me-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5 text-primary" />
                {isAr ? "الفترة:" : "Period:"}
              </span>
              {ADV_PERIODS.map((p) => {
                const active = selectedPeriod === p.key;
                return (
                  <button
                    key={p.key}
                    onClick={() => setSelectedPeriod(p.key)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-secondary/60 text-foreground hover:bg-accent"
                    }`}
                  >
                    {isAr ? p.ar : p.en}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="me-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <Filter className="h-3.5 w-3.5 text-primary" />
                {isAr ? "النوع:" : "Type:"}
              </span>
              {TYPE_CHIPS.map((c) => {
                const active = typeFilter === c.key;
                return (
                  <button
                    key={c.key}
                    onClick={() => setTypeFilter(c.key)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-secondary/60 text-foreground hover:bg-accent"
                    }`}
                  >
                    {isAr ? c.ar : c.en}
                  </button>
                );
              })}
            </div>
          )}

          {/* Right: Search, Status, View Toggle, Export */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? "بحث بالموظف..." : "Search employee..."}
                className="h-9 w-44 rounded-lg border border-border bg-background ps-8 pe-3 text-xs focus:border-primary focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ActivityStatus | "all")}
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-xs font-medium focus:border-primary focus:outline-none"
            >
              <option value="all">{t("all")} — {t("status")}</option>
              <option value="pending">{t("pending")}</option>
              <option value="in_progress">{t("inProgress")}</option>
              <option value="done">{t("done")}</option>
              <option value="cancelled">{t("cancelled")}</option>
              <option value="delayed">{t("delayed")}</option>
            </select>

            <div className="flex items-center rounded-lg border border-border bg-background p-0.5">
              <button
                onClick={() => setViewMode("breakdown")}
                title={isAr ? "تفصيل حسب نوع النشاط" : "By Activity Type"}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition ${
                  viewMode === "breakdown"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                {isAr ? "حسب النوع" : "By Type"}
              </button>
              <button
                onClick={() => setViewMode("matrix")}
                title={isAr ? "مقارنة الفترات" : "5-Period Matrix"}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition ${
                  viewMode === "matrix"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                {isAr ? "مقارنة الفترات" : "Period Matrix"}
              </button>
            </div>

            <button
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition hover:bg-accent"
            >
              <Download className="h-3.5 w-3.5" />
              {isAr ? "تصدير" : "Export"}
            </button>
          </div>
        </div>
      </div>

      {/* Summary KPI Strip (Option 1) */}
      {viewMode === "breakdown" && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <SummaryPill
            icon={ActivityIcon}
            label={isAr ? "الإجمالي" : "Total"}
            value={breakdownTotals.total}
            accent="text-primary bg-primary/10"
          />
          <SummaryPill
            icon={Users2}
            label={isAr ? "الاجتماعات" : "Meetings"}
            value={breakdownTotals.Meeting}
            accent="text-violet-600 bg-violet-500/10"
          />
          <SummaryPill
            icon={MapPin}
            label={isAr ? "زيارات الموقع" : "Site Visits"}
            value={breakdownTotals["Site Visit"]}
            accent="text-emerald-600 bg-emerald-500/10"
          />
          <SummaryPill
            icon={Phone}
            label={isAr ? "المكالمات" : "Calls"}
            value={breakdownTotals.Call}
            accent="text-sky-600 bg-sky-500/10"
          />
          <SummaryPill
            icon={Mail}
            label={isAr ? "البريد الإلكتروني" : "Emails"}
            value={breakdownTotals.Email}
            accent="text-amber-600 bg-amber-500/10"
          />
          <SummaryPill
            icon={RefreshCw}
            label={isAr ? "المتابعات" : "Follow-ups"}
            value={breakdownTotals["Follow-up"]}
            accent="text-orange-600 bg-orange-500/10"
          />
        </div>
      )}

      {/* Main Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        <div className="overflow-x-auto">
          {viewMode === "breakdown" ? (
            <Table>
              <TableHeader>
                <TableRow className="bg-secondary/40">
                  <TableHead>
                    <SortBtn
                      label={isAr ? "الموظف" : "Employee"}
                      active={sortField === "name"}
                      onClick={() => toggleSort("name")}
                    />
                  </TableHead>
                  <TableHead className="text-center">
                    <SortBtn
                      label={isAr ? "الإجمالي" : "Total"}
                      active={sortField === "total"}
                      onClick={() => toggleSort("total")}
                      center
                    />
                  </TableHead>
                  <TableHead className="text-center">
                    <SortBtn
                      label={isAr ? "اجتماعات" : "Meetings"}
                      active={sortField === "Meeting"}
                      onClick={() => toggleSort("Meeting")}
                      center
                    />
                  </TableHead>
                  <TableHead className="text-center">
                    <SortBtn
                      label={isAr ? "زيارات موقع" : "Site Visits"}
                      active={sortField === "Site Visit"}
                      onClick={() => toggleSort("Site Visit")}
                      center
                    />
                  </TableHead>
                  <TableHead className="text-center">
                    <SortBtn
                      label={isAr ? "مكالمات" : "Calls"}
                      active={sortField === "Call"}
                      onClick={() => toggleSort("Call")}
                      center
                    />
                  </TableHead>
                  <TableHead className="text-center">
                    <SortBtn
                      label={isAr ? "إيميلات" : "Emails"}
                      active={sortField === "Email"}
                      onClick={() => toggleSort("Email")}
                      center
                    />
                  </TableHead>
                  <TableHead className="text-center">
                    <SortBtn
                      label={isAr ? "متابعات" : "Follow-ups"}
                      active={sortField === "Follow-up"}
                      onClick={() => toggleSort("Follow-up")}
                      center
                    />
                  </TableHead>
                  <TableHead className="text-center">
                    <SortBtn
                      label={isAr ? "أخرى" : "Other"}
                      active={sortField === "Other"}
                      onClick={() => toggleSort("Other")}
                      center
                    />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {breakdownRows.map((row) => {
                  const otherTooltip = Object.entries(row.counts.otherBreakdown)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(" · ");
                  return (
                    <TableRow key={row.name} className="hover:bg-secondary/20">
                      <TableCell>
                        <EmployeeCell name={row.name} initials={row.initials} photo={row.photo} />
                      </TableCell>
                      <TableCell className="text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onDrillDown?.({
                              owner: row.name,
                              period: selectedPeriod,
                              type: "all",
                              status: statusFilter,
                            })
                          }
                          title={
                            isAr
                              ? `عرض جميع أنشطة ${row.name}`
                              : `View all activities for ${row.name}`
                          }
                          className="inline-flex min-w-[2.25rem] cursor-pointer items-center justify-center rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-xs font-extrabold text-primary transition hover:bg-primary hover:text-primary-foreground hover:shadow-sm"
                        >
                          {row.counts.total}
                        </button>
                      </TableCell>
                      <TableCell className="text-center">
                        <CountBadge
                          value={row.counts.Meeting}
                          tone="violet"
                          onClick={
                            row.counts.Meeting > 0
                              ? () =>
                                  onDrillDown?.({
                                    owner: row.name,
                                    period: selectedPeriod,
                                    type: "Meeting",
                                    status: statusFilter,
                                  })
                              : undefined
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <CountBadge
                          value={row.counts["Site Visit"]}
                          tone="emerald"
                          onClick={
                            row.counts["Site Visit"] > 0
                              ? () =>
                                  onDrillDown?.({
                                    owner: row.name,
                                    period: selectedPeriod,
                                    type: "Site Visit",
                                    status: statusFilter,
                                  })
                              : undefined
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <CountBadge
                          value={row.counts.Call}
                          tone="sky"
                          onClick={
                            row.counts.Call > 0
                              ? () =>
                                  onDrillDown?.({
                                    owner: row.name,
                                    period: selectedPeriod,
                                    type: "Call",
                                    status: statusFilter,
                                  })
                              : undefined
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <CountBadge
                          value={row.counts.Email}
                          tone="amber"
                          onClick={
                            row.counts.Email > 0
                              ? () =>
                                  onDrillDown?.({
                                    owner: row.name,
                                    period: selectedPeriod,
                                    type: "Email",
                                    status: statusFilter,
                                  })
                              : undefined
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <CountBadge
                          value={row.counts["Follow-up"]}
                          tone="orange"
                          onClick={
                            row.counts["Follow-up"] > 0
                              ? () =>
                                  onDrillDown?.({
                                    owner: row.name,
                                    period: selectedPeriod,
                                    type: "Follow-up",
                                    status: statusFilter,
                                  })
                              : undefined
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center" title={otherTooltip || undefined}>
                        <CountBadge
                          value={row.counts.Other}
                          tone="slate"
                          onClick={
                            row.counts.Other > 0
                              ? () =>
                                  onDrillDown?.({
                                    owner: row.name,
                                    period: selectedPeriod,
                                    type: "all",
                                    status: statusFilter,
                                  })
                              : undefined
                          }
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
                {breakdownRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-12 text-center text-sm text-muted-foreground">
                      {isAr ? "لا توجد أنشطة مطابقة في هذه الفترة" : "No matching activities in this period"}
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow className="border-t-2 border-border bg-secondary/40 font-bold">
                    <TableCell className="text-xs uppercase tracking-wider text-muted-foreground">
                      {isAr ? `الإجمالي (${breakdownRows.length} موظفين)` : `Total (${breakdownRows.length} employees)`}
                    </TableCell>
                    <TableCell className="text-center font-mono text-sm font-extrabold text-primary">
                      {breakdownTotals.total}
                    </TableCell>
                    <TableCell className="text-center font-mono text-xs">{breakdownTotals.Meeting}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{breakdownTotals["Site Visit"]}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{breakdownTotals.Call}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{breakdownTotals.Email}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{breakdownTotals["Follow-up"]}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{breakdownTotals.Other}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-secondary/40">
                  <TableHead>{isAr ? "الموظف" : "Employee"}</TableHead>
                  {ADV_PERIODS.map((p) => (
                    <TableHead key={p.key} className="text-center">
                      {isAr ? p.ar : p.en}
                    </TableHead>
                  ))}
                  <TableHead className="text-center">{isAr ? "كل الأوقات" : "All Time"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {matrixRows.map((row) => (
                  <TableRow key={row.name} className="hover:bg-secondary/20">
                    <TableCell>
                      <EmployeeCell name={row.name} initials={row.initials} photo={row.photo} />
                    </TableCell>
                    {ADV_PERIODS.map((p) => {
                      const c = row.periods[p.key];
                      const pct = Math.min(100, Math.round((c.total / maxMatrixMonth) * 100));
                      return (
                        <TableCell key={p.key} className="min-w-[125px] text-center align-top">
                          <button
                            type="button"
                            disabled={c.total === 0}
                            onClick={() =>
                              c.total > 0 &&
                              onDrillDown?.({
                                owner: row.name,
                                period: p.key,
                                type:
                                  typeFilter !== "all" && typeFilter !== "Other"
                                    ? (typeFilter as ActivityType)
                                    : "all",
                                status: statusFilter,
                              })
                            }
                            className={`flex w-full flex-col items-center gap-1 rounded-lg py-0.5 transition ${
                              c.total > 0
                                ? "cursor-pointer hover:bg-primary/10"
                                : "cursor-default"
                            }`}
                          >
                            <span
                              className={`font-mono text-sm font-bold ${
                                c.total > 0 ? "text-foreground" : "text-muted-foreground/40"
                              }`}
                            >
                              {c.total}
                            </span>
                            {c.total > 0 && (
                              <>
                                <div className="h-1 w-16 overflow-hidden rounded-full bg-secondary">
                                  <div
                                    className="h-full rounded-full bg-primary/80"
                                    style={{ width: `${Math.max(12, pct)}%` }}
                                  />
                                </div>
                                {typeFilter === "all" && (
                                  <div className="flex flex-wrap justify-center gap-1 text-[10px] text-muted-foreground">
                                    {c.Call > 0 && <span>{c.Call}C</span>}
                                    {c.Meeting > 0 && <span>{c.Meeting}M</span>}
                                    {c["Site Visit"] > 0 && <span>{c["Site Visit"]}V</span>}
                                    {c.Email > 0 && <span>{c.Email}E</span>}
                                    {c["Follow-up"] > 0 && <span>{c["Follow-up"]}F</span>}
                                    {c.Other > 0 && <span>{c.Other}O</span>}
                                  </div>
                                )}
                              </>
                            )}
                          </button>
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-center">
                      <button
                        type="button"
                        onClick={() =>
                          onDrillDown?.({
                            owner: row.name,
                            period: "all",
                            type:
                              typeFilter !== "all" && typeFilter !== "Other"
                                ? (typeFilter as ActivityType)
                                : "all",
                            status: statusFilter,
                          })
                        }
                        title={
                          isAr
                            ? `عرض جميع أنشطة ${row.name}`
                            : `View all activities for ${row.name}`
                        }
                        className="inline-flex min-w-[2.25rem] cursor-pointer items-center justify-center rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-xs font-extrabold text-primary transition hover:bg-primary hover:text-primary-foreground hover:shadow-sm"
                      >
                        {row.allTime.total}
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
                {matrixRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                      {isAr ? "لا توجد أنشطة مطابقة" : "No matching activities found"}
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow className="border-t-2 border-border bg-secondary/40 font-bold">
                    <TableCell className="text-xs uppercase tracking-wider text-muted-foreground">
                      {isAr ? `الإجمالي (${matrixRows.length} موظفين)` : `Total (${matrixRows.length} employees)`}
                    </TableCell>
                    {ADV_PERIODS.map((p) => (
                      <TableCell key={p.key} className="text-center font-mono text-xs font-bold">
                        {matrixTotals.sums[p.key]}
                      </TableCell>
                    ))}
                    <TableCell className="text-center font-mono text-sm font-extrabold text-primary">
                      {matrixTotals.allTime}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>
    </div>
  );
}

function EmployeeCell({
  name,
  initials,
  photo,
}: {
  name: string;
  initials: string;
  photo?: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      {photo ? (
        <img
          src={photo}
          alt={name}
          className="h-8 w-8 rounded-full object-cover ring-1 ring-border"
        />
      ) : (
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
          {initials}
        </div>
      )}
      <span className="font-semibold text-foreground">{name}</span>
    </div>
  );
}

function SortBtn({
  label,
  active,
  onClick,
  center,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  center?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider transition hover:text-foreground ${
        center ? "justify-center" : ""
      } ${active ? "text-primary" : "text-muted-foreground"}`}
    >
      {label}
      <ArrowUpDown className="h-3 w-3" />
    </button>
  );
}

const TONE_MAP = {
  violet: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  emerald: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  sky: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  amber: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  orange: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  slate: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
} as const;

function CountBadge({
  value,
  tone,
  onClick,
}: {
  value: number;
  tone: keyof typeof TONE_MAP;
  onClick?: () => void;
}) {
  if (value === 0) {
    return <span className="font-mono text-xs text-muted-foreground/35">0</span>;
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex min-w-[1.75rem] cursor-pointer items-center justify-center rounded-full px-2 py-0.5 font-mono text-xs font-bold transition hover:ring-2 hover:ring-primary/40 ${TONE_MAP[tone]}`}
      >
        {value}
      </button>
    );
  }
  return (
    <span
      className={`inline-flex min-w-[1.75rem] items-center justify-center rounded-full px-2 py-0.5 font-mono text-xs font-bold ${TONE_MAP[tone]}`}
    >
      {value}
    </span>
  );
}

function SummaryPill({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  accent: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-[var(--shadow-soft)]">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${accent}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <div className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
        <div className="font-mono text-lg font-extrabold text-foreground">{value}</div>
      </div>
    </div>
  );
}
