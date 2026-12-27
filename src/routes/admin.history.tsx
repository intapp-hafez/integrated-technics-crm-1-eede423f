import { createFileRoute, Link } from "@tanstack/react-router";
import { shortId } from "@/lib/utils";
import { AppShell } from "@/components/AppShell";
import { useI18n } from "@/lib/i18n";
import { useStoreState, type HistoryEntry, type HistoryModule } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useMemo, useState } from "react";
import {
  Filter,
  Workflow,
  Users,
  Briefcase,
  UserCircle2,
  CalendarCheck,
  Settings as SettingsIcon,
  Search,
  ShieldCheck,
  Globe,
  Download,
} from "lucide-react";

export const Route = createFileRoute("/admin/history")({
  component: HistoryPage,
  head: () => ({ meta: [{ title: "Audit & History · INT-CRM" }] }),
});

const MODULES: {
  key: HistoryModule | "all";
  label: string;
  icon: any;
  tone: string;
  i18nKey: any;
}[] = [
  { key: "all", label: "All", icon: Filter, tone: "text-foreground", i18nKey: "all" },
  { key: "lead", label: "Leads", icon: Users, tone: "text-sky-600", i18nKey: "leads" },
  { key: "pipeline", label: "Pipeline", icon: Workflow, tone: "text-primary", i18nKey: "pipeline" },
  {
    key: "project",
    label: "Accounts",
    icon: Briefcase,
    tone: "text-violet-600",
    i18nKey: "projects",
  },
  {
    key: "employee",
    label: "Employees",
    icon: UserCircle2,
    tone: "text-emerald-600",
    i18nKey: "employees",
  },
  {
    key: "activity",
    label: "Activities",
    icon: CalendarCheck,
    tone: "text-amber-600",
    i18nKey: "activities",
  },
  {
    key: "settings",
    label: "Settings",
    icon: SettingsIcon,
    tone: "text-rose-600",
    i18nKey: "settings",
  },
];

function fmtTime(iso: string) {
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return `${Math.floor(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return d.toLocaleString();
}

function fmtDateTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDateOnly(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function fmtTimeOnly(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

type AdvancedLogRow = {
  id: string;
  source: "CRM" | "Security";
  ip: string;
  city: string;
  ts: string;
  action: string;
  details?: string;
  doneBy: string;
};

function HistoryPage() {
  const { t, lang } = useI18n();
  const isAr = lang === "ar";
  const { history, leads, users } = useStoreState();
  const [mod, setMod] = useState<HistoryModule | "all" | "approved_leads" | "advanced">("all");
  const [q, setQ] = useState("");
  const [actor, setActor] = useState("all");
  const [page, setPage] = useState(1);
  const [dbWonHistory, setDbWonHistory] = useState<HistoryEntry[]>([]);
  const [advancedLogs, setAdvancedLogs] = useState<AdvancedLogRow[]>([]);
  const [advLoading, setAdvLoading] = useState(false);
  const pageSize = 15;
  const advPageSize = 25;

  useEffect(() => {
    let active = true;
    supabase
      .from("history")
      .select("*")
      .or('action_en.in.("Approved Won","Requested Won Approval"),action_en.ilike.%won%,details_en.ilike.%won%')
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (!active || !data) return;
        const resolveActor = (actorId?: string | null) => {
          if (!actorId) return "System";
          const u = users.find((usr) => usr.profileId === actorId || usr.id === actorId);
          return u?.name || actorId;
        };
        setDbWonHistory(
          data.map((h: any) => ({
            id: h.id,
            ts: h.created_at,
            module: h.module,
            actor: resolveActor(h.actor_id),
            target: (isAr ? h.target_ar || h.target_en : h.target_en || h.target_ar) ?? "",
            targetId: h.target_id ?? undefined,
            action: h.action_en ?? (isAr ? h.action_ar : h.action_en) ?? "",
            details: (isAr ? h.details_ar || h.details_en : h.details_en || h.details_ar) ?? undefined,
          })),
        );
      });
    return () => {
      active = false;
    };
  }, [users, isAr]);

  const actors = useMemo(() => Array.from(new Set(history.map((h) => h.actor))), [history]);
  const filtered = useMemo(() => {
    return history.filter(
      (h) =>
        (mod === "all" || h.module === mod) &&
        (actor === "all" || h.actor === actor) &&
        (q === "" ||
          [h.target, h.action, h.details ?? ""].join(" ").toLowerCase().includes(q.toLowerCase())),
    );
  }, [history, mod, actor, q]);

  useEffect(() => {
    setPage(1);
  }, [mod, q, actor]);

  useEffect(() => {
    if (mod !== "advanced") return;
    let active = true;
    setAdvLoading(true);
    const resolveActor = (actorId?: string | null, fallbackEmail?: string | null) => {
      if (!actorId && !fallbackEmail) return "System";
      const u = users.find(
        (usr) =>
          (actorId && (usr.profileId === actorId || usr.id === actorId)) ||
          (fallbackEmail && usr.email?.toLowerCase() === fallbackEmail.toLowerCase()),
      );
      if (u?.name) return u.name;
      return fallbackEmail || actorId || "System";
    };

    Promise.all([
      supabase
        .from("history")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("security_audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500),
    ])
      .then(([histRes, secRes]) => {
        if (!active) return;
        const rows: AdvancedLogRow[] = [];

        for (const h of histRes.data ?? []) {
          const hAny = h as any;
          const actionText = (isAr ? hAny.action_ar || hAny.action_en : hAny.action_en || hAny.action_ar) ?? "—";
          const targetText = (isAr ? hAny.target_ar || hAny.target_en : hAny.target_en || hAny.target_ar) ?? "";
          const detailsText = (isAr ? hAny.details_ar || hAny.details_en : hAny.details_en || hAny.details_ar) ?? "";
          rows.push({
            id: `hist-${hAny.id}`,
            source: "CRM",
            ip: hAny.ip_address || "—",
            city: hAny.city || "—",
            ts: hAny.created_at,
            action: targetText ? `${actionText} · ${targetText}` : actionText,
            details: detailsText || undefined,
            doneBy: resolveActor(hAny.actor_id),
          });
        }

        for (const s of secRes.data ?? []) {
          const sAny = s as any;
          const metaCity = sAny.city || sAny.metadata?.city || "—";
          const targetInfo = sAny.resource_type
            ? `${sAny.resource_type}${sAny.resource_id ? ` (${shortId(String(sAny.resource_id))})` : ""}`
            : undefined;
          rows.push({
            id: `sec-${sAny.id}`,
            source: "Security",
            ip: sAny.ip_address || "—",
            city: metaCity,
            ts: sAny.created_at,
            action: sAny.action || "—",
            details: targetInfo,
            doneBy: resolveActor(sAny.actor_user_id, sAny.actor_email),
          });
        }

        rows.sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime());
        setAdvancedLogs(rows);

        // Best-effort city lookup for rows that already have a public IP but no city
        const isPrivateIp = (ip: string) =>
          ip === "—" ||
          ip === "::1" ||
          ip.startsWith("127.") ||
          ip.startsWith("10.") ||
          ip.startsWith("192.168.") ||
          /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
        const ipsToResolve = Array.from(
          new Set(rows.filter((r) => r.city === "—" && !isPrivateIp(r.ip)).map((r) => r.ip)),
        ).slice(0, 15);
        if (ipsToResolve.length > 0) {
          Promise.all(
            ipsToResolve.map(async (ip) => {
              const endpoints = [
                `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`,
                `https://ipwho.is/${encodeURIComponent(ip)}`,
              ];
              for (const url of endpoints) {
                try {
                  const resp = await fetch(url, { signal: AbortSignal.timeout(2500) });
                  if (!resp.ok) continue;
                  const d = await resp.json();
                  if (typeof d?.city === "string" && d.city) return [ip, d.city] as const;
                } catch {
                  // try next
                }
              }
              return [ip, null] as const;
            }),
          ).then((resolved) => {
            if (!active) return;
            const cityByIp = new Map(resolved.filter(([, c]) => Boolean(c)) as [string, string][]);
            if (cityByIp.size === 0) return;
            setAdvancedLogs((prev) =>
              prev.map((r) => (r.city === "—" && cityByIp.has(r.ip) ? { ...r, city: cityByIp.get(r.ip)! } : r)),
            );
          });
        }
      })
      .finally(() => {
        if (active) setAdvLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mod, users, isAr]);

  const filteredAdvanced = useMemo(() => {
    const query = q.trim().toLowerCase();
    return advancedLogs.filter((r) => {
      if (actor !== "all" && r.doneBy !== actor) return false;
      if (!query) return true;
      return [r.ip, r.city, r.action, r.details ?? "", r.doneBy, r.source]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [advancedLogs, q, actor]);

  const advTotalPages = Math.ceil(filteredAdvanced.length / advPageSize);
  const advPaginated = useMemo(
    () => filteredAdvanced.slice((page - 1) * advPageSize, page * advPageSize),
    [filteredAdvanced, page, advPageSize],
  );

  const exportAdvancedCsv = () => {
    const headers = ["IP", "City", "Date", "Time", "Action", "Details", "Done By", "Source"];
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv =
      "\uFEFF" +
      [
        headers,
        ...filteredAdvanced.map((r) => [
          r.ip,
          r.city,
          fmtDateOnly(r.ts),
          fmtTimeOnly(r.ts),
          r.action,
          r.details ?? "",
          r.doneBy,
          r.source,
        ]),
      ]
        .map((row) => row.map(escape).join(","))
        .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `audit-history-advanced-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const approvedLeadsRows = useMemo(() => {
    const mergedMap = new Map<string, HistoryEntry>();
    for (const h of dbWonHistory) mergedMap.set(h.id, h);
    for (const h of history) mergedMap.set(h.id, h);
    const allHistory = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime(),
    );

    const requests = allHistory.filter((h) => h.action === "Requested Won Approval");
    const wonNotes = allHistory.filter(
      (h) => h.action === "Added note" && /^\[won\]/i.test(h.details ?? ""),
    );
    const approvals = allHistory.filter((h) => h.action === "Approved Won");

    const norm = (v?: string | null) => (v ?? "").trim().toLowerCase();

    const matchesLead = (entry: HistoryEntry, lead?: (typeof leads)[number], target?: string) => {
      if (lead && entry.targetId) return entry.targetId === lead.id;
      const et = norm(entry.target);
      if (!et) return false;
      if (lead) {
        return (
          et === norm(lead.company) ||
          et === norm(lead.id) ||
          et === norm(lead.code)
        );
      }
      return Boolean(target && et === norm(target));
    };

    const rows = leads
      .filter((lead) => lead.status === "won")
      .map((lead) => {
        const latestApproval = approvals.find((app) => matchesLead(app, lead));
        const wonMove =
          latestApproval ??
          allHistory.find(
            (h) =>
              h.action !== "Requested Won Approval" &&
              h.action !== "Added note" &&
              matchesLead(h, lead) &&
              /\bwon\b/i.test(`${h.action} ${h.details ?? ""}`),
          );
        const refTime = wonMove ? new Date(wonMove.ts).getTime() : NaN;
        const matchingReq =
          requests.find(
            (r) =>
              matchesLead(r, lead) &&
              (Number.isNaN(refTime) || new Date(r.ts).getTime() <= refTime),
          ) ??
          wonNotes.find(
            (r) =>
              matchesLead(r, lead) &&
              (Number.isNaN(refTime) || new Date(r.ts).getTime() <= refTime),
          );
        const leadAny = lead as any;
        return {
          id: wonMove?.id ?? `won-lead-${lead.id}`,
          leadId: lead.id,
          leadName: lead.code || lead.company || lead.id,
          owner: lead.owner || matchingReq?.actor || "—",
          requestedAt: matchingReq?.ts ?? null,
          approvedAt: wonMove?.ts ?? leadAny.updatedAtIso ?? leadAny.createdAt ?? null,
          approvedBy: wonMove?.actor || "—",
        };
      });

    return rows
      .sort((a, b) => {
        const ta = a.approvedAt ? new Date(a.approvedAt).getTime() : 0;
        const tb = b.approvedAt ? new Date(b.approvedAt).getTime() : 0;
        return tb - ta;
      })
      .filter((row) => {
        if (!q) return true;
        return [row.leadName, row.owner, row.approvedBy]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase());
      });
  }, [history, dbWonHistory, leads, q]);

  const totalPages = Math.ceil(filtered.length / pageSize);
  const paginated = useMemo(() => {
    return filtered.slice((page - 1) * pageSize, page * pageSize);
  }, [filtered, page, pageSize]);

  return (
    <AppShell
      panel="admin"
      user={{
        name: "",
        role: t("admin"),
        initials: "HR",
        photo: "https://cdn.pixabay.com/photo/2022/03/11/06/14/indian-man-7061278_1280.jpg",
      }}
      pageTitle={t("history")}
    >
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {MODULES.map((m) => {
          const Icon = m.icon;
          const active = mod === m.key;
          return (
            <button
              key={m.key}
              onClick={() => setMod(m.key)}
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
                  : "bg-card text-foreground ring-1 ring-border hover:bg-accent"
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? "" : m.tone}`} />
              {t(m.i18nKey) ?? m.label}
            </button>
          );
        })}
        <button
          onClick={() => setMod("approved_leads")}
          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            mod === "approved_leads"
              ? "bg-emerald-600 text-white shadow-sm"
              : "bg-card text-foreground ring-1 ring-border hover:bg-accent"
          }`}
        >
          <ShieldCheck
            className={`h-3.5 w-3.5 ${mod === "approved_leads" ? "" : "text-emerald-600"}`}
          />
          {isAr ? "الفرص المعتمدة" : "Approved Leads"}
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
              mod === "approved_leads"
                ? "bg-white/20 text-white"
                : "bg-emerald-500/10 text-emerald-600"
            }`}
          >
            {approvedLeadsRows.length}
          </span>
        </button>
        <button
          onClick={() => setMod("advanced")}
          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            mod === "advanced"
              ? "bg-violet-600 text-white shadow-sm"
              : "bg-card text-foreground ring-1 ring-border hover:bg-accent"
          }`}
        >
          <Globe className={`h-3.5 w-3.5 ${mod === "advanced" ? "" : "text-violet-600"}`} />
          {isAr ? "متقدم" : "Advanced"}
        </button>
        <div className="relative ms-auto">
          <Search
            className="absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            style={{ insetInlineStart: "0.75rem" }}
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("search")}
            className="h-9 w-56 rounded-lg border border-border bg-card text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            style={{ paddingInlineStart: "2.25rem", paddingInlineEnd: "0.75rem" }}
          />
        </div>
        <select
          value={actor}
          onChange={(e) => setActor(e.target.value)}
          className="h-9 rounded-lg border border-border bg-card px-2 text-sm focus:border-primary focus:outline-none"
        >
          <option value="all">
            {t("all")} — {t("actor")}
          </option>
          {actors.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      {/* Approved Leads Table */}
      {mod === "approved_leads" && (
      <div className="mb-6 rounded-xl border border-border bg-card shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>{isAr ? "الفرص المعتمدة (فوز)" : "Approved Leads"}</span>
            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-600">
              {approvedLeadsRows.length}
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-start text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-3 text-start">{isAr ? "اسم الفرصة" : "Lead Name"}</th>
                <th className="px-5 py-3 text-start">{isAr ? "المالك" : "Owner"}</th>
                <th className="px-5 py-3 text-start">{isAr ? "تاريخ الطلب" : "Requested Date"}</th>
                <th className="px-5 py-3 text-start">{isAr ? "تاريخ الاعتماد" : "Approved Date"}</th>
                <th className="px-5 py-3 text-start">{isAr ? "تم الاعتماد بواسطة" : "Approved By"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {approvedLeadsRows.map((row) => (
                <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-3 font-semibold text-foreground">
                    {row.leadId ? (
                      <Link
                        to="/admin/leads/$leadId"
                        params={{ leadId: row.leadId }}
                        className="text-primary hover:underline"
                      >
                        {row.leadName}
                      </Link>
                    ) : (
                      row.leadName
                    )}
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{row.owner}</td>
                  <td className="px-5 py-3 font-mono text-xs text-muted-foreground">
                    {fmtDateTime(row.requestedAt)}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-foreground">
                    {fmtDateTime(row.approvedAt)}
                  </td>
                  <td className="px-5 py-3 font-medium text-emerald-700 dark:text-emerald-400">
                    {row.approvedBy}
                  </td>
                </tr>
              ))}
              {approvedLeadsRows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-sm text-muted-foreground">
                    {isAr ? "لا توجد فرص معتمدة حتى الآن" : "No approved leads recorded yet"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Advanced Audit Table (IP, City, Date, Time, Action, Done By) */}
      {mod === "advanced" && (
        <div className="mb-6 overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <Globe className="h-4 w-4 text-violet-600" />
              <span>{isAr ? "سجل التدقيق المتقدم" : "Advanced Audit Log"}</span>
              <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[11px] font-bold text-violet-600">
                {filteredAdvanced.length}
              </span>
            </div>
            <button
              onClick={exportAdvancedCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition hover:bg-accent"
            >
              <Download className="h-3.5 w-3.5" />
              {isAr ? "تصدير" : "Export"}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-start text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="px-5 py-3 text-start">{isAr ? "عنوان IP" : "IP"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "المدينة" : "City"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "التاريخ" : "Date"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "الوقت" : "Time"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "الإجراء" : "Action"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "تم بواسطة" : "Done By"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {advLoading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-muted-foreground">
                      {isAr ? "جاري التحميل..." : "Loading audit logs..."}
                    </td>
                  </tr>
                ) : advPaginated.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-muted-foreground">
                      {t("noEntriesMatchFilters")}
                    </td>
                  </tr>
                ) : (
                  advPaginated.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-muted/30">
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-foreground">
                        <span className="rounded bg-secondary px-2 py-0.5">{row.ip}</span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-muted-foreground">{row.city}</td>
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-muted-foreground">
                        {fmtDateOnly(row.ts)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-foreground">
                        {fmtTimeOnly(row.ts)}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              row.source === "Security"
                                ? "bg-violet-500/10 text-violet-600"
                                : "bg-sky-500/10 text-sky-600"
                            }`}
                          >
                            {row.source}
                          </span>
                          <span className="font-medium text-foreground">{row.action}</span>
                        </div>
                        {row.details && (
                          <div className="mt-0.5 text-xs text-muted-foreground">{row.details}</div>
                        )}
                      </td>
                      <td className="px-5 py-3 font-semibold text-foreground">{row.doneBy}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {advTotalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border p-4">
              <div className="text-xs text-muted-foreground">
                Showing {(page - 1) * advPageSize + 1} to{" "}
                {Math.min(page * advPageSize, filteredAdvanced.length)} of {filteredAdvanced.length}{" "}
                entries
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
                  {page} / {advTotalPages}
                </div>
                <button
                  onClick={() => setPage((p) => Math.min(advTotalPages, p + 1))}
                  disabled={page === advTotalPages}
                  className="rounded-md border border-border bg-card px-2.5 py-1 text-xs font-semibold hover:bg-accent disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {mod !== "approved_leads" && mod !== "advanced" && (
      <div className="rounded-xl border border-border bg-card shadow-[var(--shadow-soft)]">
        <div className="border-b border-border px-5 py-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {t("auditLog")} · {filtered.length} entries
        </div>
        <ol className="relative">
          {paginated.map((h, idx) => {
            const m = MODULES.find((x) => x.key === h.module)!;
            const Icon = m.icon;
            return (
              <li
                key={h.id}
                className={`relative flex gap-4 px-5 py-4 ${idx < paginated.length - 1 ? "border-b border-border" : ""}`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary ${m.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-semibold text-foreground">{h.actor}</span>
                    <span className="text-sm text-muted-foreground">{h.action}</span>
                    <span className="font-semibold text-foreground">· {h.target}</span>
                    <span className="ms-auto font-mono text-[11px] text-muted-foreground">
                      {fmtTime(h.ts)}
                    </span>
                  </div>
                  {h.details && (
                    <div className="mt-1 text-sm text-muted-foreground">{h.details}</div>
                  )}
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {t(m.i18nKey) ?? m.label}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {shortId(h.id)}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
          {filtered.length === 0 && (
            <li className="px-5 py-12 text-center text-sm text-muted-foreground">
              {t("noEntriesMatchFilters")}
            </li>
          )}
        </ol>

        {totalPages > 1 && (
          <div className="border-t border-border p-4">
            <div className="flex items-center justify-between">
              <div className="text-xs text-muted-foreground">
                Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, filtered.length)}{" "}
                of {filtered.length} entries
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
      )}
    </AppShell>
  );
}
