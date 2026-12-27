import { LeadFormModal } from "@/components/leads/LeadFormModal";
import { createFileRoute, Link, Outlet, useRouterState, useSearch } from "@tanstack/react-router";
import { shortId, formatDate } from "@/lib/utils";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { useI18n } from "@/lib/i18n";
import { fmtMoney } from "@/lib/mock-data";
import { actions, useStoreState, getProbabilityForStatus, getLeadProbability, type LocationCity } from "@/lib/store";
import { useRole } from "@/lib/role";
import { useAuth } from "@/lib/auth";
import {
  Plus,
  Filter,
  Download,
  Search,
  List,
  Map as MapIcon,
  Pencil,
  Trash2,
  X,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
} from "lucide-react";
import { useState, useEffect, useMemo, useCallback, type ComponentType } from "react";
import type { Lead, LeadStatus } from "@/lib/mock-data";
import { useConfirm } from "@/components/shared/ConfirmDialog";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { ExcelImportModal } from "@/components/ExcelImportModal";
import { usePersistentState } from "@/lib/usePersistentFilter";

export const Route = createFileRoute("/admin/leads")({
  component: LeadsPage,
  head: () => ({ meta: [{ title: "Leads · INT-CRM" }] }),
});

function LeadsPage() {
  const { t, lang } = useI18n();
  const { leads, settings, leadDistricts, activities, projects } = useStoreState();
  const STATUSES = settings.statuses;
  const stageLabel = (k: string) =>
    settings.stages.find((s) => s.key === k)?.label ?? t(k as any) ?? k;
  const stageColor = (k: string) => settings.stages.find((s) => s.key === k)?.color ?? "#64748b";
  const projectById = useMemo(() => {
    const m = new Map<string, { id: string; name: string }>();
    for (const p of projects) m.set(p.id, p);
    return m;
  }, [projects]);
  const leadActivityProjectIds = useMemo(() => {
    const map: Record<string, Set<string>> = {};
    for (const a of activities) {
      if (a.leadId && a.projectId) {
        (map[a.leadId] ??= new Set()).add(a.projectId);
      }
    }
    return map;
  }, [activities]);
  const getLinkedProjectId = useCallback(
    (l: Lead) => {
      if (l.projectId) return l.projectId;
      // Auto-link by company name
      const match = projects.find((p) => p.name === l.company || p.client === l.company);
      if (match) return match.id;
      // Auto-link by activity
      const ids = leadActivityProjectIds[l.id];
      return ids ? Array.from(ids)[0] : undefined;
    },
    [projects, leadActivityProjectIds],
  );

  const leadProjectName = useMemo(() => {
    const map: Record<string, string> = {};
    for (const l of leads) {
      const pid = getLinkedProjectId(l);
      if (pid) {
        const p = projectById.get(pid);
        if (p) map[l.id] = p.name;
      }
    }
    return map;
  }, [leads, projectById, getLinkedProjectId]);

  // Validation: warn when lead has no project link, or when the assigned project
  // does not match any activity-linked project for the lead.
  const leadValidation = useMemo(() => {
    const issues: Record<string, { kind: "missing" | "mismatch"; message: string }> = {};
    for (const l of leads) {
      const activityIds = leadActivityProjectIds[l.id];
      const pid = getLinkedProjectId(l);

      if (!pid && (!activityIds || activityIds.size === 0)) {
        issues[l.id] = { kind: "missing", message: "No project linked" };
      } else if (pid && activityIds && activityIds.size > 0 && !activityIds.has(pid)) {
        const names = Array.from(activityIds)
          .map((id) => projectById.get(id)?.name ?? id)
          .join(", ");
        issues[l.id] = {
          kind: "mismatch",
          message: `Lead project differs from activity project (${names})`,
        };
      } else if (!pid && activityIds && activityIds.size > 0) {
        issues[l.id] = { kind: "missing", message: "Lead has no project but activity links exist" };
      }
    }
    return issues;
  }, [leads, leadActivityProjectIds, projectById, getLinkedProjectId]);
  const isAr = lang === "ar";
  const cityLabel = (name: string) =>
    isAr ? settings.locations.find((c) => c.name === name)?.nameAr || name : name;
  const districtLabel = (cityName: string, d: string) =>
    isAr ? settings.locations.find((c) => c.name === cityName)?.districtsAr?.[d] || d : d;

  const isDetailRoute = useRouterState({
    select: (state) => state.location.pathname.startsWith("/admin/leads/"),
  });
  const searchParams = useSearch({ strict: false }) as Record<string, string>;
  const [tab, setTab] = usePersistentState<"list" | "map">("int-crm:filter:admin-leads:tab", "list");
  const [statusFilter, setStatusFilter] = usePersistentState<LeadStatus | "all">(
    "int-crm:filter:admin-leads:status",
    "all",
    searchParams.status as LeadStatus | undefined,
  );
  const [cityFilter, setCityFilter] = usePersistentState<string>(
    "int-crm:filter:admin-leads:city",
    "all",
    searchParams.city,
  );
  const [ownerFilter, setOwnerFilter] = usePersistentState<string>(
    "int-crm:filter:admin-leads:owner",
    "all",
    searchParams.owner,
  );
  const [projectFilter, setProjectFilter] = usePersistentState<string>(
    "int-crm:filter:admin-leads:project",
    "all",
    searchParams.project,
  );
  const [query, setQuery] = usePersistentState("int-crm:filter:admin-leads:q", "", searchParams.q);
  const [showImport, setShowImport] = useState(false);
  const [showAdvanced, setShowAdvanced] = usePersistentState("int-crm:filter:admin-leads:showAdv", false);
  const [minValue, setMinValue] = usePersistentState<string>("int-crm:filter:admin-leads:minVal", "");
  const [maxValue, setMaxValue] = usePersistentState<string>("int-crm:filter:admin-leads:maxVal", "");
  const [minProb, setMinProb] = usePersistentState<string>("int-crm:filter:admin-leads:minProb", "");
  const [closeFrom, setCloseFrom] = usePersistentState<string>("int-crm:filter:admin-leads:closeFrom", "");
  const [closeTo, setCloseTo] = usePersistentState<string>("int-crm:filter:admin-leads:closeTo", "");
  const [noActivitiesFilter, setNoActivitiesFilter] = usePersistentState("int-crm:filter:admin-leads:noAct", false);
  const [closingThisMonthFilter, setClosingThisMonthFilter] = usePersistentState("int-crm:filter:admin-leads:closingMonth", false);
  const [next7DaysFilter, setNext7DaysFilter] = usePersistentState("int-crm:filter:admin-leads:next7", false);
  const [next15DaysFilter, setNext15DaysFilter] = usePersistentState("int-crm:filter:admin-leads:next15", false);
  const [editing, setEditing] = useState<Lead | "new" | null>(null);
  const [sortKey, setSortKey] = usePersistentState<string>("int-crm:filter:admin-leads:sortKey", "");
  const [sortDir, setSortDir] = usePersistentState<"asc" | "desc">("int-crm:filter:admin-leads:sortDir", "asc");
  const [page, setPage] = usePersistentState("int-crm:filter:admin-leads:page", 1);
  const pageSize = 20;
  const toggleSort = (k: string) => {
    if (sortKey === k) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else {
      setSortKey(k);
      setSortDir("asc");
    }
  };
  const [LeadsMap, setLeadsMap] = useState<ComponentType<{ leads: Lead[] }> | null>(null);
  useEffect(() => {
    if (tab === "map" && !LeadsMap) {
      import("@/components/LeadsMap").then((m) => setLeadsMap(() => m.LeadsMap));
    }
  }, [tab, LeadsMap]);
  const { role, isAdmin } = useRole();
  const { profile } = useAuth();
  const user = {
    name: profile?.full_name_en || profile?.full_name_ar || "",
    role: t(role as any),
    initials: (profile?.full_name_en || profile?.full_name_ar || "U")
      .split(" ")
      .map((s: string) => s[0])
      .join("")
      .substring(0, 2)
      .toUpperCase(),
    photo:
      profile?.avatar_url ||
      "https://cdn.pixabay.com/photo/2022/03/11/06/14/indian-man-7061278_1280.jpg",
  };
  const { confirm, ConfirmDialog } = useConfirm();

  const owners = Array.from(new Set(leads.map((l) => l.owner || "Unassigned")));
  const citiesInLeads = Array.from(new Set(leads.map((l) => l.city).filter(Boolean)));
  const projectsInLeads = useMemo(() => {
    const names = new Set<string>();
    for (const l of leads) {
      const name = leadProjectName[l.id];
      if (name) names.add(name);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [leads, leadProjectName]);

  const minV = minValue ? Number(minValue) : null;
  const maxV = maxValue ? Number(maxValue) : null;
  const minP = minProb ? Number(minProb) : null;
  const closeFromTs = closeFrom ? new Date(closeFrom).getTime() : null;
  const closeToTs = closeTo ? new Date(closeTo).getTime() : null;

  const filtered = leads.filter((l) => {
    if (statusFilter !== "all" && l.status !== statusFilter) return false;
    if (cityFilter !== "all" && l.city !== cityFilter) return false;
    if (ownerFilter !== "all" && (l.owner || "Unassigned") !== ownerFilter) return false;
    if (projectFilter !== "all") {
      const name = leadProjectName[l.id] ?? "";
      if (name !== projectFilter) return false;
    }
    if (minV !== null && (l.value || 0) < minV) return false;
    if (maxV !== null && (l.value || 0) > maxV) return false;
    if (minP !== null && (l.probability ?? 0) < minP) return false;
    if (closeFromTs !== null) {
      const d = l.expectedCloseDate ? new Date(l.expectedCloseDate).getTime() : null;
      if (d === null || d < closeFromTs) return false;
    }
    if (closeToTs !== null) {
      const d = l.expectedCloseDate ? new Date(l.expectedCloseDate).getTime() : null;
      if (d === null || d > closeToTs) return false;
    }
    let dateFilterPass = true;
    if (closingThisMonthFilter || next7DaysFilter || next15DaysFilter) {
      if (!l.expectedCloseDate) {
        dateFilterPass = false;
      } else {
        const d = new Date(l.expectedCloseDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0); // start of today
        const tTime = today.getTime();
        const dTime = d.getTime();
        let pass = false;
        if (closingThisMonthFilter) {
          if (d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth())
            pass = true;
        }
        if (next7DaysFilter && !pass) {
          const diffDays = (dTime - tTime) / (1000 * 60 * 60 * 24);
          if (diffDays >= 0 && diffDays <= 7) pass = true;
        }
        if (next15DaysFilter && !pass) {
          const diffDays = (dTime - tTime) / (1000 * 60 * 60 * 24);
          if (diffDays >= 0 && diffDays <= 15) pass = true;
        }
        dateFilterPass = pass;
      }
    }
    if (!dateFilterPass) return false;

    if (noActivitiesFilter) {
      const leadActivityCount = activities.filter((a) => a.leadId === l.id).length;
      if (leadActivityCount > 0) return false;
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      const proj = (leadProjectName[l.id] ?? "").toLowerCase();
      if (
        !l.company.toLowerCase().includes(q) &&
        !l.contact.toLowerCase().includes(q) &&
        !l.id.toLowerCase().includes(q) &&
        !proj.includes(q)
      )
        return false;
    }
    return true;
  });

  const activeFilterCount =
    (statusFilter !== "all" ? 1 : 0) +
    (cityFilter !== "all" ? 1 : 0) +
    (ownerFilter !== "all" ? 1 : 0) +
    (projectFilter !== "all" ? 1 : 0) +
    (minValue ? 1 : 0) +
    (maxValue ? 1 : 0) +
    (minProb ? 1 : 0) +
    (closeFrom ? 1 : 0) +
    (closeTo ? 1 : 0) +
    (noActivitiesFilter ? 1 : 0) +
    (closingThisMonthFilter ? 1 : 0) +
    (next7DaysFilter ? 1 : 0) +
    (next15DaysFilter ? 1 : 0) +
    (query.trim() ? 1 : 0);

  const clearFilters = () => {
    setStatusFilter("all");
    setCityFilter("all");
    setOwnerFilter("all");
    setProjectFilter("all");
    setMinValue("");
    setMaxValue("");
    setMinProb("");
    setCloseFrom("");
    setCloseTo("");
    setNoActivitiesFilter(false);
    setClosingThisMonthFilter(false);
    setNext7DaysFilter(false);
    setNext15DaysFilter(false);
    setQuery("");
    setPage(1);
  };

  useEffect(() => {
    setPage(1);
  }, [
    statusFilter,
    cityFilter,
    ownerFilter,
    projectFilter,
    minValue,
    maxValue,
    minProb,
    closeFrom,
    closeTo,
    noActivitiesFilter,
    closingThisMonthFilter,
    next7DaysFilter,
    next15DaysFilter,
    query,
  ]);

  const handleExport = () => {
    if (filtered.length === 0) {
      toast.error(t("noLeadsMatch") as string);
      return;
    }
    const rows = filtered.map((l) => ({
      ID: shortId(l.id),
      Code: l.code ?? "",
      Company: l.company,
      Contact: l.contact,
      Email: l.email ?? "",
      Phone: l.phone ?? "",
      Source: l.source ?? "",
      Status: l.status,
      Owner: l.owner,
      Value: l.value ?? 0,
      Industry: l.industry ?? "",
      City: l.city,
      District: leadDistricts[l.id] ?? "",
      Street: l.street ?? "",
      Country: l.country ?? "",
      Lat: l.lat,
      Lng: l.lng,
      Probability: l.probability ?? 0,
      ExpectedCloseDate: l.expectedCloseDate ?? "",
      Project: leadProjectName[l.id] ?? "",
      ProjectID: l.projectId ?? "",
      ProjectWarning: leadValidation[l.id]?.message ?? "",
      Tag: l.tag ?? "",
      PendingWonApproval: l.pendingWonApproval ? "Yes" : "No",
      UpdatedAt: l.updatedAt,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Leads");
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `leads-${stamp}.xlsx`);
    // Also emit a CSV next to the xlsx so users can download leads with project names as CSV.
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leads-${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(`${filtered.length} leads exported`);
  };

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const arr = [...filtered];
    const dir = sortDir === "asc" ? 1 : -1;
    const get = (l: Lead): string | number => {
      switch (sortKey) {
        case "id":
          return shortId(l.id);
        case "company":
          return l.company;
        case "project":
          return leadProjectName[l.id] ?? "";
        case "contact":
          return l.contact;
        case "city":
          return l.city;
        case "district":
          return leadDistricts[l.id] ?? "";
        case "expectedCloseDate":
          return l.expectedCloseDate ?? "";
        case "status":
          return l.status;
        case "owner":
          return l.owner;
        case "value":
          return l.value || 0;
        default:
          return "";
      }
    };
    arr.sort((a, b) => {
      const va = get(a),
        vb = get(b);
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).toLowerCase().localeCompare(String(vb).toLowerCase()) * dir;
    });
    return arr;
  }, [filtered, sortKey, sortDir, leadDistricts, leadProjectName]);

  const totalValue = filtered.reduce((s, l) => s + (l.value || 0), 0);

  const totalPages = Math.ceil(sorted.length / pageSize);
  const paginated = sorted.slice((page - 1) * pageSize, page * pageSize);
  const weightedValue = filtered.reduce(
    (s, l) => s + (l.value || 0) * ((l.probability ?? 0) / 100),
    0,
  );
  const wonValue = filtered
    .filter((l) => l.status === "won")
    .reduce((s, l) => s + (l.value || 0), 0);
  const byStatus = STATUSES.map((s) => {
    const items = filtered.filter((l) => l.status === s);
    return {
      status: s,
      count: items.length,
      value: items.reduce((acc, l) => acc + (l.value || 0), 0),
    };
  });

  if (isDetailRoute) {
    return <Outlet />;
  }

  return (
    <AppShell panel={role} user={user} pageTitle={t("leads")}>
      {/* Summary cards */}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {t("leads")}
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-foreground">
            {filtered.length}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {t("value")}
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-foreground">
            {fmtMoney(totalValue)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Weighted
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-primary">
            {fmtMoney(Math.round(weightedValue))}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {t("won")}
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-600">
            {fmtMoney(wonValue)}
          </div>
        </div>
      </div>

      {/* By status breakdown */}
      <div className="mb-5 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            <span>{t("status")}</span>
            <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-foreground">
              {filtered.length} {t("leads")}
            </span>
          </div>
          {statusFilter !== "all" && (
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-foreground transition hover:bg-primary hover:text-primary-foreground"
            >
              {isAr ? "عرض الكل" : "Show all"}
            </button>
          )}
        </div>
        <div className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-9">
          {byStatus.map((s) => {
            const color = stageColor(s.status) || "#64748b";
            const active = statusFilter === s.status;
            const pct = filtered.length > 0 ? Math.round((s.count / filtered.length) * 100) : 0;
            return (
              <button
                key={s.status}
                type="button"
                onClick={() => setStatusFilter(active ? "all" : s.status)}
                style={{
                  backgroundColor: active ? `${color}22` : `${color}0f`,
                  borderColor: active ? color : `${color}38`,
                  boxShadow: active ? `0 0 0 2px ${color}33` : undefined,
                }}
                className="group relative flex flex-col justify-between overflow-hidden rounded-xl border p-3 text-start transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <span
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ backgroundColor: color }}
                />
                <div className="flex items-start justify-between gap-1 pt-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full ring-2"
                      style={{ backgroundColor: color, boxShadow: `0 0 0 2px ${color}30` }}
                    />
                    <span
                      className="truncate text-[11px] font-bold leading-tight"
                      style={{ color }}
                      title={stageLabel(s.status)}
                    >
                      {stageLabel(s.status)}
                    </span>
                  </div>
                  <span
                    className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold"
                    style={{ backgroundColor: `${color}1f`, color }}
                  >
                    {pct}%
                  </span>
                </div>
                <div className="mt-2.5 flex items-baseline justify-between gap-1">
                  <span className="font-display text-2xl font-extrabold leading-none text-foreground">
                    {s.count}
                  </span>
                  <span
                    className="font-mono text-xs font-extrabold"
                    style={{ color }}
                  >
                    {fmtMoney(s.value)}
                  </span>
                </div>
                <div
                  className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: `${color}20` }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(s.count > 0 ? 6 : 0, pct)}%`, backgroundColor: color }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {(() => {
        const mismatch = Object.keys(leadValidation).filter(
          (id) => leadValidation[id].kind === "mismatch",
        ).length;
        if (mismatch === 0) return null;
        return (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 shadow-[var(--shadow-soft)]">
            <span aria-hidden className="text-base leading-none">
              ⚠
            </span>
            <div className="flex-1">
              <div className="font-semibold">Account mismatch detected</div>
              <div className="text-xs">
                {mismatch} lead{mismatch === 1 ? "" : "s"} where the assigned account doesn't match
                the linked activity's account.
              </div>
            </div>
          </div>
        );
      })()}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-6">
          <div className="inline-flex rounded-lg border border-border bg-card p-1 shadow-[var(--shadow-soft)]">
            <button
              onClick={() => setTab("list")}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-semibold transition ${
                tab === "list"
                  ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <List className="h-4 w-4" /> {t("listView")}
            </button>
            <button
              onClick={() => setTab("map")}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-semibold transition ${
                tab === "map"
                  ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <MapIcon className="h-4 w-4" /> {t("map")}
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={noActivitiesFilter}
              onChange={(e) => setNoActivitiesFilter(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20"
            />
            {isAr ? "بدون نشاطات" : "No Activities"}
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={closingThisMonthFilter}
              onChange={(e) => setClosingThisMonthFilter(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20"
            />
            {isAr ? "يغلق هذا الشهر" : "Closing This Month"}
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={next7DaysFilter}
              onChange={(e) => setNext7DaysFilter(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20"
            />
            {isAr ? "خلال 7 أيام" : "Next 7 Days"}
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={next15DaysFilter}
              onChange={(e) => setNext15DaysFilter(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20"
            />
            {isAr ? "خلال 15 يوم" : "Next 15 Days"}
          </label>
        </div>
        <div className="text-sm text-muted-foreground">
          {filtered.length} {t("leads")}
        </div>
      </div>

      {tab === "map" ? (
        LeadsMap ? (
          <LeadsMap leads={filtered} />
        ) : (
          <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            {t("loadingMap")}
          </div>
        )
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as LeadStatus | "all")}
                aria-label={t("status")}
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-medium focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">
                  {t("status")}: {t("all")}
                </option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {stageLabel(s)}
                  </option>
                ))}
              </select>
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                aria-label={t("city")}
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-medium focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">
                  {t("city")}: {t("all")}
                </option>
                {citiesInLeads.map((c) => (
                  <option key={c} value={c}>
                    {cityLabel(c)}
                  </option>
                ))}
              </select>
              <select
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                aria-label={t("owner")}
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-medium focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">
                  {t("owner")}: {t("all")}
                </option>
                {owners.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                aria-label={t("project") ?? "Account"}
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-medium focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">
                  {t("project") ?? "Account"}: {t("all")}
                </option>
                {projectsInLeads.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <button
                onClick={() => setShowAdvanced((v) => !v)}
                className={`inline-flex h-9 items-center gap-2 rounded-lg border px-2.5 text-xs font-medium transition ${showAdvanced || activeFilterCount > 0 ? "border-primary bg-primary/5 text-primary" : "border-border bg-card hover:bg-accent"}`}
              >
                <Filter className="h-3.5 w-3.5" /> {t("filters")}
                {activeFilterCount > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                    {activeFilterCount}
                  </span>
                )}
              </button>
              <button
                onClick={handleExport}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-xs font-medium hover:bg-accent"
              >
                <Download className="h-3.5 w-3.5" /> {t("export")}
              </button>
              <button
                disabled
                title={
                  isAr
                    ? "نعتذر — هذا الخيار غير متاح حالياً. شكراً لتفهمكم."
                    : "We apologise — this option is currently not working. Thanks for your understanding."
                }
                className="inline-flex h-9 cursor-not-allowed items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-xs font-medium opacity-40"
              >
                <Download className="h-3.5 w-3.5 rotate-180" /> {t("importExcel")}
              </button>
              <button
                onClick={() => setEditing("new")}
                className="shrink-0 inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-[var(--shadow-brand)] hover:bg-primary/90"
              >
                <Plus className="h-3.5 w-3.5" /> {t("addLead")}
              </button>
            </div>
            <div className="relative w-full max-w-sm">
              <Search
                className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                style={{ insetInlineStart: "0.75rem" }}
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("search")}
                className="h-9 w-full rounded-lg border border-border bg-card text-xs focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                style={{ paddingInlineStart: "2.25rem", paddingInlineEnd: "0.75rem" }}
              />
            </div>
          </div>

          {showAdvanced && (
            <div className="mt-3 rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Advanced filters
                </div>
                {activeFilterCount > 0 && (
                  <button
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <X className="h-3.5 w-3.5" /> Clear all
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Min value
                  <input
                    type="number"
                    value={minValue}
                    onChange={(e) => setMinValue(e.target.value)}
                    placeholder="0"
                    className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  Max value
                  <input
                    type="number"
                    value={maxValue}
                    onChange={(e) => setMaxValue(e.target.value)}
                    placeholder="∞"
                    className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  Min probability %
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={minProb}
                    onChange={(e) => setMinProb(e.target.value)}
                    placeholder="0"
                    className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  Close from
                  <input
                    type="date"
                    value={closeFrom}
                    onChange={(e) => setCloseFrom(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  Close to
                  <input
                    type="date"
                    value={closeTo}
                    onChange={(e) => setCloseTo(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-border bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="mt-5 overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-soft)]">
            <div className="overflow-x-auto">
              <div className="min-w-[1200px] text-sm">
                <div
                  className="grid items-center gap-2 bg-secondary/60 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                  style={{
                    gridTemplateColumns: "80px 1.4fr 1fr 1fr 1fr 0.8fr 0.9fr 1fr 110px 90px",
                  }}
                >
                  {(
                    [
                      ["id", "ID", ""],
                      ["company", isAr ? "اسم العميل" : "Lead Name", ""],
                      ["project", t("project") ?? "Account", ""],
                      ["contact", t("contact"), ""],
                      ["city", t("city"), ""],
                      ["expectedCloseDate", isAr ? "تاريخ الإغلاق" : "Close Date", ""],
                      ["status", `${t("status")} / %`, ""],
                      ["owner", t("owner"), ""],
                      ["value", t("value"), "justify-end"],
                    ] as const
                  ).map(([k, label, align]) => (
                    <button
                      key={k}
                      onClick={() => toggleSort(k)}
                      className={`inline-flex items-center gap-1 text-start uppercase ${align} hover:text-foreground`}
                    >
                      <span>{label}</span>
                      {sortKey === k ? (
                        sortDir === "asc" ? (
                          <ArrowUp className="h-3 w-3" />
                        ) : (
                          <ArrowDown className="h-3 w-3" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
                      )}
                    </button>
                  ))}
                  <div className="text-end">{t("action")}</div>
                </div>
                <div className="divide-y divide-border">
                  {paginated.map((l) => (
                    <div
                      key={l.id}
                      className={`grid items-center gap-2 px-4 py-3 transition-colors ${
                        (l.value || 0) === 0
                          ? "bg-rose-50/50 hover:bg-rose-50"
                          : "hover:bg-primary/5"
                      }`}
                      style={{
                        gridTemplateColumns: "80px 1.4fr 1fr 1fr 1fr 0.8fr 0.9fr 1fr 110px 90px",
                      }}
                    >
                      <Link
                        to="/admin/leads/$leadId"
                        params={{ leadId: l.id }}
                        className="font-mono text-xs text-muted-foreground hover:text-primary"
                      >
                        {shortId(l.id)}
                      </Link>
                      <Link to="/admin/leads/$leadId" params={{ leadId: l.id }} className="min-w-0">
                        <span className="font-semibold text-foreground">{l.code || l.company}</span>
                        <div className="text-xs text-muted-foreground">{l.industry}</div>
                      </Link>
                      <div className="min-w-0">
                        <select
                          value={getLinkedProjectId(l) ?? ""}
                          onChange={(e) => {
                            const next = e.target.value || undefined;
                            if (next === getLinkedProjectId(l)) return;
                            actions.updateLead(l.id, { projectId: next });
                            toast.success(
                              next
                                ? `Linked to ${projectById.get(next)?.name ?? "account"}`
                                : "Account unlinked",
                            );
                          }}
                          aria-label="Lead project"
                          className={`h-8 w-full rounded-md border bg-card px-2 text-xs font-medium focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 ${leadValidation[l.id]?.kind === "mismatch" ? "border-amber-400 text-amber-700" : "border-border text-foreground"}`}
                          title={
                            leadValidation[l.id]?.kind === "mismatch"
                              ? leadValidation[l.id].message
                              : undefined
                          }
                        >
                          <option value="">— {t("project") ?? "Account"} —</option>
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        {leadValidation[l.id]?.kind === "mismatch" && (
                          <div className="mt-1 text-[10px] font-semibold text-amber-700">
                            ⚠ {leadValidation[l.id].message}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-foreground">{l.contact}</div>
                        {(() => {
                          const relatedProject = projects.find(
                            (p) => p.id === (l as any).projectId || p.id === (l as any).project_id,
                          );
                          const displayPhone = l.phone || relatedProject?.clientPhone;
                          return displayPhone ? (
                            <div className="text-xs text-muted-foreground opacity-90">
                              {displayPhone}
                            </div>
                          ) : null;
                        })()}
                      </div>
                      <div className="text-muted-foreground">{cityLabel(l.city)}</div>
                      <div className="text-muted-foreground font-mono text-xs">
                        {formatDate(l.expectedCloseDate)}
                      </div>
                      <div>
                        <StatusBadge status={l.status} label={stageLabel(l.status)} />
                        {(() => {
                          const isWon = l.status === "won";
                          const isLost = l.status === "lost";
                          const pct = getLeadProbability(l);
                          const barColor = isWon
                            ? "bg-emerald-500"
                            : isLost
                              ? "bg-rose-500"
                              : pct >= 70
                                ? "bg-emerald-500"
                                : pct >= 40
                                  ? "bg-amber-500"
                                  : "bg-sky-500";
                          const textColor = isWon
                            ? "text-emerald-600"
                            : isLost
                              ? "text-rose-600"
                              : "text-muted-foreground";
                          return (
                            <div className="mt-1.5">
                              <div className="flex items-center gap-1.5">
                                <div className="h-1 flex-1 overflow-hidden rounded-full bg-secondary">
                                  <div
                                    className={`h-full transition-all duration-500 ease-out ${barColor}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className={`text-[10px] font-semibold ${textColor}`}>
                                  {pct}%
                                </span>
                              </div>
                              <div className="mt-1 text-[9px] text-muted-foreground">
                                {l.updatedAt}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                      <div className="flex items-center gap-2">
                        {(l as any).ownerPhoto ? (
                          <img
                            src={(l as any).ownerPhoto}
                            alt={`${l.owner} avatar`}
                            className="h-6 w-6 rounded-full object-cover"
                          />
                        ) : (
                          <div
                            role="img"
                            aria-label={`${l.owner} avatar`}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary"
                          >
                            {l.owner
                              .split(" ")
                              .map((w: string) => w[0])
                              .join("")}
                          </div>
                        )}
                        <span className="text-foreground">{l.owner}</span>
                      </div>
                      <div className="text-end font-mono font-semibold">
                        {(l.value || 0) === 0 ? (
                          <div className="flex flex-col items-end">
                            <span className="text-rose-600">{fmtMoney(0)}</span>
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[9px] uppercase tracking-wider text-rose-500 font-sans">
                              <span aria-hidden>⚠</span> {t("noValue" as any) || "No Value"}
                            </span>
                          </div>
                        ) : (
                          <span className="text-foreground">{fmtMoney(l.value)}</span>
                        )}
                      </div>
                      <div className="flex items-center justify-end gap-1">
                        {l.status === "won" ? (
                          <span
                            className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200"
                            title={t("won") as string}
                          >
                            🔒 {t("won")}
                          </span>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                const linkedPid = getLinkedProjectId(l);
                                const relProj = projects.find(
                                  (p) =>
                                    p.id === linkedPid ||
                                    p.id === (l as any).projectId ||
                                    p.id === (l as any).project_id,
                                );
                                setEditing({
                                  ...l,
                                  projectId: linkedPid || l.projectId,
                                  phone: l.phone || relProj?.clientPhone || "",
                                });
                              }}
                              aria-label={t("edit")}
                              className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={async () => {
                                if (
                                  await confirm({ message: `${t("confirmDelete")} (${l.company})` })
                                )
                                  actions.removeLead(l.id);
                              }}
                              aria-label={t("delete")}
                              className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                  {paginated.length === 0 && (
                    <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                      {t("noLeadsMatch")}
                    </div>
                  )}
                </div>
              </div>
            </div>
            {totalPages > 1 && (
              <div className="border-t border-border p-4">
                <div className="flex items-center justify-between">
                  <div className="text-xs text-muted-foreground">
                    Showing {(page - 1) * pageSize + 1} to{" "}
                    {Math.min(page * pageSize, sorted.length)} of {sorted.length} entries
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="rounded-md border border-border bg-card px-2.5 py-1 text-xs font-semibold hover:bg-accent disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <div className="px-2 text-xs font-semibold">
                      {page} / {totalPages}
                    </div>
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      className="rounded-md border border-border bg-card px-2.5 py-1 text-xs font-semibold hover:bg-accent disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {editing && (
        <LeadFormModal
          initial={editing === "new" ? null : editing}
          locations={settings.locations}
          onClose={() => setEditing(null)}
        />
      )}
      {showImport && <ExcelImportModal type="leads" onClose={() => setShowImport(false)} />}
      <ConfirmDialog />
    </AppShell>
  );
}
