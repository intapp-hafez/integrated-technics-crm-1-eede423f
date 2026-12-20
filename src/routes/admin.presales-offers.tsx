import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileBadge,
  Layers,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { useI18n } from "@/lib/i18n";
import { useRole } from "@/lib/role";
import { useStoreState } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";
import type {
  LivePresalesOffer,
  LivePresalesOffersResponse,
  PresalesOfferFile,
} from "@/components/leads/PresalesOffersTab";

export const Route = createFileRoute("/admin/presales-offers")({
  component: AdminPresalesOffersPage,
  head: () => ({ meta: [{ title: "Presales Offers · INT-CRM" }] }),
});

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

function getProxyBase() {
  const envUrl = (import.meta as any).env?.VITE_PRESALES_PROXY_URL as string | undefined;
  return envUrl ? envUrl.replace(/\/$/, "") : "";
}

type FlatOfferItem = {
  leadId: string;
  allSystemsReady: boolean;
  offer: LivePresalesOffer;
};

function AdminPresalesOffersPage() {
  const { t, lang } = useI18n();
  const isAr = lang === "ar";
  const { role } = useRole();
  const qc = useQueryClient();
  const { leads, catalogItems } = useStoreState();

  const [q, setQ] = useState("");
  const [readinessFilter, setReadinessFilter] = useState<"all" | "ready" | "partial">("all");
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const leadIds = useMemo(() => leads.map((l) => l.id).filter(Boolean), [leads]);

  const offersQuery = useQuery({
    queryKey: ["presales-offers-batch", leadIds.length],
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    enabled: leadIds.length > 0,
    retry: false,
    queryFn: async (): Promise<FlatOfferItem[]> => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return [];

      const resp = await fetch(`${getProxyBase()}/api/presales/offers/batch`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ leadIds }),
      });

      if (!resp.ok) {
        let msg = `HTTP ${resp.status}`;
        if (resp.status === 405 || resp.status === 406) {
          msg = isAr
            ? `خادم IIS لم يوجّه الطلب إلى الوسيط (${resp.status}). تأكد من تحديث web.config وتفعيل IIS ARR Proxy.`
            : `IIS returned HTTP ${resp.status} instead of forwarding /api/presales to port 5003. Deploy updated dist/web.config and enable IIS ARR Server Proxy.`;
        } else {
          try {
            const b = await resp.json();
            if (b?.error) msg = b.error;
          } catch {}
        }
        throw new Error(msg);
      }

      const json = (await resp.json()) as { items?: LivePresalesOffersResponse[] };
      const out: FlatOfferItem[] = [];
      for (const item of json?.items ?? []) {
        for (const offer of item.offers ?? []) {
          out.push({
            leadId: item.lead_id,
            allSystemsReady: Boolean(item.all_systems_ready),
            offer,
          });
        }
      }
      return out.sort(
        (a, b) =>
          new Date(b.offer.submitted_at).getTime() - new Date(a.offer.submitted_at).getTime(),
      );
    },
  });

  const deptOfSystem = (systemName: string): "AV" | "LC" | null => {
    const norm = systemName.trim().toLowerCase();
    const match = catalogItems.find((c) => c.name.trim().toLowerCase() === norm);
    return match?.department ?? null;
  };

  const rows = useMemo(() => {
    const raw = offersQuery.data ?? [];
    return raw
      .map(({ leadId, allSystemsReady, offer }) => {
        const lead = leads.find((l) => l.id === leadId);
        const leadName = lead?.code || lead?.company || offer.project || leadId;
        const accountName = lead?.company || offer.project || "—";
        const systemList =
          Array.isArray(offer.systems) && offer.systems.length > 0
            ? offer.systems
            : offer.system
              ? [offer.system]
              : ["General"];
        return { leadId, allSystemsReady, offer, leadName, accountName, systemList };
      })
      .filter(({ allSystemsReady, offer, leadName, accountName, systemList }) => {
        if (readinessFilter === "ready" && !allSystemsReady) return false;
        if (readinessFilter === "partial" && allSystemsReady) return false;
        if (!q.trim()) return true;
        const needle = q.toLowerCase();
        return [leadName, accountName, systemList.join(" "), offer.submitted_by ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      });
  }, [offersQuery.data, leads, q, readinessFilter]);

  const stats = useMemo(() => {
    const raw = offersQuery.data ?? [];
    const readyLeadIds = new Set(raw.filter((r) => r.allSystemsReady).map((r) => r.leadId));
    const partialLeadIds = new Set(
      raw.filter((r) => !r.allSystemsReady && !readyLeadIds.has(r.leadId)).map((r) => r.leadId),
    );
    const totalFiles = raw.reduce(
      (sum, r) => sum + (Array.isArray(r.offer.files) ? r.offer.files.length : 0),
      0,
    );
    return {
      totalOffers: raw.length,
      readyLeads: readyLeadIds.size,
      partialLeads: partialLeadIds.size,
      totalFiles,
    };
  }, [offersQuery.data]);

  const handleDownload = async (leadId: string, version: number, file: PresalesOfferFile) => {
    if (!file.url) {
      toast.error(isAr ? "رابط الملف غير متاح" : "File link unavailable");
      return;
    }
    const key = `${leadId}-${version}-${file.type}-${file.name}`;
    setDownloadingKey(key);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast.error(isAr ? "يجب تسجيل الدخول أولاً" : "Authentication required");
        return;
      }
      const resp = await fetch(
        `${getProxyBase()}/api/presales/file?url=${encodeURIComponent(file.url)}`,
        { headers: { Authorization: `Bearer ${session.access_token}` } },
      );
      if (resp.status === 410) {
        await offersQuery.refetch();
        toast.info(isAr ? "تم تحديث الرابط، أعد المحاولة" : "Link refreshed, please click Download again");
        return;
      }
      if (!resp.ok) {
        toast.error(`Download failed (HTTP ${resp.status})`);
        return;
      }
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <AppShell
      panel={role}
      user={{
        name: "",
        role: t(role as any),
        initials: "AD",
      }}
      pageTitle={isAr ? "عروض ما قبل البيع" : "Presales Offers"}
    >
      {/* Summary Cards */}
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {isAr ? "إجمالي العروض" : "Submitted Offers"}
          </div>
          <div className="mt-1 font-display text-2xl font-extrabold text-foreground">
            {stats.totalOffers}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {isAr ? "فرص جاهزة بالكامل" : "All Systems Ready"}
          </div>
          <div className="mt-1 font-display text-2xl font-extrabold text-emerald-600">
            {stats.readyLeads}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {isAr ? "بانتظار أنظمة" : "Partial Readiness"}
          </div>
          <div className="mt-1 font-display text-2xl font-extrabold text-amber-600">
            {stats.partialLeads}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {isAr ? "إجمالي الملفات" : "Attached Files"}
          </div>
          <div className="mt-1 font-display text-2xl font-extrabold text-primary">
            {stats.totalFiles}
          </div>
        </div>
      </div>

      {/* Filters & Actions */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "all", label: isAr ? "الكل" : "All" },
              { key: "ready", label: isAr ? "جاهز بالكامل" : "All Systems Ready" },
              { key: "partial", label: isAr ? "جزئي" : "Partial" },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setReadinessFilter(f.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                readinessFilter === f.key
                  ? "bg-orange-500 text-white shadow-sm"
                  : "bg-card text-foreground ring-1 ring-border hover:bg-accent"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              style={{ insetInlineStart: "0.75rem" }}
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={isAr ? "بحث بالفرصة أو النظام..." : "Search lead, system, engineer..."}
              className="h-9 w-64 rounded-lg border border-border bg-card text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              style={{ paddingInlineStart: "2.25rem", paddingInlineEnd: "0.75rem" }}
            />
          </div>
          <button
            type="button"
            onClick={() => void qc.invalidateQueries({ queryKey: ["presales-offers-batch"] })}
            disabled={offersQuery.isFetching}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-bold text-foreground hover:bg-accent disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${offersQuery.isFetching ? "animate-spin" : ""}`} />
            <span>{isAr ? "تحديث" : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <FileBadge className="h-4 w-4 text-orange-500" />
            <span>{isAr ? "عروض ما قبل البيع المرسلة" : "Presales Submissions"}</span>
            <span className="rounded-full bg-orange-500/10 px-2 py-0.5 text-[11px] font-bold text-orange-600">
              {rows.length}
            </span>
          </div>
        </div>

        {offersQuery.isLoading ? (
          <div className="flex items-center justify-center p-12 text-sm text-muted-foreground">
            <Loader2 className="me-2 h-4 w-4 animate-spin" />
            {isAr ? "جاري التحميل..." : "Fetching live Presales offers..."}
          </div>
        ) : offersQuery.isError ? (
          <div className="p-8 text-center text-sm text-rose-600">
            {(offersQuery.error as Error)?.message || "Failed to load Presales offers"}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-start text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="px-5 py-3 text-start">{isAr ? "الفرصة / الحساب" : "Lead / Account"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "الأنظمة والقسم" : "Systems & Dept"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "الجاهزية" : "Readiness"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "الإصدار" : "Version"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "المرسل" : "Submitted By"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "الملفات" : "Files"}</th>
                  <th className="px-5 py-3 text-end">{isAr ? "إجراء" : "Action"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map(({ leadId, allSystemsReady, offer, leadName, accountName, systemList }, idx) => {
                  const files = Array.isArray(offer.files) ? offer.files : [];
                  return (
                    <tr key={`${leadId}-${offer.version}-${idx}`} className="hover:bg-muted/30 transition-colors">
                      <td className="px-5 py-3">
                        <Link
                          to="/admin/leads/$leadId"
                          params={{ leadId }}
                          className="font-semibold text-primary hover:underline"
                        >
                          {leadName}
                        </Link>
                        <div className="text-xs text-muted-foreground">{accountName}</div>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {systemList.map((sys) => {
                            const dept = deptOfSystem(sys);
                            return (
                              <span
                                key={sys}
                                className="inline-flex items-center gap-1 rounded-md bg-secondary/80 px-2 py-0.5 text-xs font-semibold text-foreground"
                              >
                                <span>{sys}</span>
                                {dept && (
                                  <span
                                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                                      dept === "AV"
                                        ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-400"
                                        : "bg-teal-500/15 text-teal-700 dark:text-teal-400"
                                    }`}
                                  >
                                    {dept}
                                  </span>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        {allSystemsReady ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            {isAr ? "جاهز" : "All Systems Ready"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-400">
                            <Clock className="h-3 w-3" />
                            {isAr ? "جزئي" : "Partial"}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-xs font-bold text-foreground">
                          v{offer.version}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <div className="text-xs font-semibold text-foreground">
                          {offer.submitted_by || "—"}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {fmtDateTime(offer.submitted_at)}
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {files.map((f) => {
                            const dlKey = `${leadId}-${offer.version}-${f.type}-${f.name}`;
                            const busy = downloadingKey === dlKey;
                            return (
                              <button
                                key={dlKey}
                                type="button"
                                onClick={() => void handleDownload(leadId, offer.version, f)}
                                disabled={busy}
                                title={f.name}
                                className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[10px] font-bold uppercase text-foreground hover:border-orange-500/50 hover:text-orange-600 disabled:opacity-60"
                              >
                                {busy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Download className="h-3 w-3" />
                                )}
                                {f.type}
                              </button>
                            );
                          })}
                          {files.length === 0 && (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-end">
                        <Link
                          to="/admin/leads/$leadId"
                          params={{ leadId }}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
                        >
                          <span>{isAr ? "عرض" : "View Lead"}</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-sm text-muted-foreground">
                      <Layers className="mx-auto mb-2 h-6 w-6 opacity-40" />
                      {isAr ? "لا توجد عروض ما قبل البيع مطابقة" : "No Presales offers found"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
