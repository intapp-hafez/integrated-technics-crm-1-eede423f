import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  FileType2,
  Layers,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useStoreState } from "@/lib/store";

export type PresalesOfferFileType = "financial" | "quotation" | "bom" | "datasheet";

export interface PresalesOfferFile {
  type: PresalesOfferFileType;
  name: string;
  size?: number | null;
  url?: string;
  storage_path?: string;
}

export interface LivePresalesOffer {
  system?: string;
  systems?: string[];
  project?: string;
  version: number;
  status?: string;
  submitted_at: string;
  submitted_by?: string | null;
  files: PresalesOfferFile[];
}

export interface LivePresalesOffersResponse {
  lead_id: string;
  all_systems_ready: boolean;
  link_expires_in_seconds?: number;
  offers: LivePresalesOffer[];
}

export interface PresalesOfferRow {
  id: string;
  lead_id: string;
  system_name: string;
  systems: string[];
  project_name: string | null;
  version: number;
  is_latest: boolean;
  status: string;
  submitted_at: string;
  submitted_by: string | null;
  all_systems_ready: boolean;
  files: PresalesOfferFile[];
  synced_at: string;
}

const FILE_SLOT_META: {
  type: PresalesOfferFileType;
  labelEn: string;
  labelAr: string;
  ext: string;
  tone: string;
  iconBg: string;
  Icon: typeof FileText;
}[] = [
  {
    type: "financial",
    labelEn: "Financial Offer",
    labelAr: "العرض المالي",
    ext: ".docx",
    tone: "text-blue-600 dark:text-blue-400",
    iconBg: "bg-blue-500/10",
    Icon: FileType2,
  },
  {
    type: "quotation",
    labelEn: "Quotation Sheet",
    labelAr: "جدول التسعير",
    ext: ".xlsx",
    tone: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-500/10",
    Icon: FileSpreadsheet,
  },
  {
    type: "bom",
    labelEn: "Bill of Materials (BOM)",
    labelAr: "قائمة المواد (BOM)",
    ext: ".pdf",
    tone: "text-rose-600 dark:text-rose-400",
    iconBg: "bg-rose-500/10",
    Icon: FileText,
  },
  {
    type: "datasheet",
    labelEn: "Datasheets",
    labelAr: "المواصفات الفنية",
    ext: ".pdf",
    tone: "text-amber-600 dark:text-amber-400",
    iconBg: "bg-amber-500/10",
    Icon: FileText,
  },
];

function fmtBytes(n?: number | null) {
  if (!n && n !== 0) return "—";
  if (n < 1024) return `${n} B`;
  const kb = n / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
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

function getProxyBase() {
  const envUrl = (import.meta as any).env?.VITE_PRESALES_PROXY_URL as string | undefined;
  return envUrl ? envUrl.replace(/\/$/, "") : "";
}

export function PresalesOffersTab({ leadId }: { leadId: string }) {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const qc = useQueryClient();
  const { catalogItems, leadCatalogItems } = useStoreState();
  const [showAllVersions, setShowAllVersions] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const offersQuery = useQuery({
    queryKey: ["presales-live-offers", leadId, showAllVersions],
    // Never cache expiring links across visits: fetch fresh on every mount
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    queryFn: async (): Promise<{
      allSystemsReady: boolean;
      offers: LivePresalesOffer[];
      fetchedAt: string;
    }> => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error(isAr ? "يجب تسجيل الدخول أولاً" : "Authentication required");
      }

      const qs = showAllVersions ? "?all_versions=1" : "";
      const resp = await fetch(
        `${getProxyBase()}/api/presales/leads/${encodeURIComponent(leadId)}/offers${qs}`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            Accept: "application/json",
          },
        },
      );

      // 404 = lead has no offers in Presales yet (normal empty state)
      if (resp.status === 404) {
        return {
          allSystemsReady: false,
          offers: [],
          fetchedAt: new Date().toISOString(),
        };
      }

      if (!resp.ok) {
        let errMsg = `HTTP ${resp.status}`;
        try {
          const text = await resp.text();
          if (text.includes("Only HTML requests are supported here")) {
            errMsg = isAr
              ? "خادم وسيط عروض ما قبل البيع غير مشغّل أو غير مربوط على المسار /api/presales"
              : "Presales proxy is not running or not routed at /api/presales (start server/presales-proxy.mjs on port 5003).";
          } else if (resp.status === 405 || resp.status === 406) {
            errMsg = isAr
              ? `خادم IIS لم يوجّه الطلب إلى الوسيط (${resp.status}). تأكد من تحديث web.config وتفعيل IIS ARR Proxy.`
              : `IIS returned HTTP ${resp.status} instead of forwarding /api/presales to port 5003. Deploy updated dist/web.config and enable IIS ARR Server Proxy.`;
          } else if (resp.status === 500 && !text.trim()) {
            errMsg = isAr
              ? "تعذر الاتصال بالخادم الوسيط (المنفذ 5003 غير مشغّل)"
              : "Presales proxy is not running on port 5003. Run: node server/presales-proxy.mjs";
          } else {
            const body = JSON.parse(text);
            if (body?.error) errMsg = body.error;
          }
        } catch {}
        throw new Error(errMsg);
      }

      const json = (await resp.json()) as LivePresalesOffersResponse;
      return {
        allSystemsReady: Boolean(json?.all_systems_ready),
        offers: Array.isArray(json?.offers) ? json.offers : [],
        fetchedAt: new Date().toISOString(),
      };
    },
    enabled: Boolean(leadId),
    retry: false,
  });

  const offers = offersQuery.data?.offers ?? [];
  const allSystemsReady = offersQuery.data?.allSystemsReady ?? false;
  const lastFetched = offersQuery.data?.fetchedAt ?? null;

  const linkedSystemsCount = useMemo(
    () => leadCatalogItems.filter((lci) => lci.leadId === leadId).length,
    [leadCatalogItems, leadId],
  );

  const deptOfSystem = (systemName: string): "AV" | "LC" | null => {
    const norm = systemName.trim().toLowerCase();
    const match = catalogItems.find((c) => c.name.trim().toLowerCase() === norm);
    return match?.department ?? null;
  };

  const handleRefresh = async () => {
    await qc.invalidateQueries({ queryKey: ["presales-live-offers", leadId] });
    toast.success(isAr ? "تم تحديث عروض ما قبل البيع" : "Presales offers refreshed");
  };

  const downloadViaProxy = async (fileUrl: string, fileName: string, token: string) => {
    const resp = await fetch(
      `${getProxyBase()}/api/presales/file?url=${encodeURIComponent(fileUrl)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (resp.status === 410) {
      return { expired: true as const };
    }
    if (!resp.ok) {
      throw new Error(`Download failed (HTTP ${resp.status})`);
    }
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
    return { expired: false as const };
  };

  const handleDownload = async (offer: LivePresalesOffer, offerIdx: number, file: PresalesOfferFile) => {
    if (!file.url) {
      toast.error(isAr ? "رابط الملف غير متاح" : "File link unavailable");
      return;
    }
    const key = `${offerIdx}-${offer.version}-${file.type}-${file.name}`;
    setDownloadingKey(key);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast.error(isAr ? "يجب تسجيل الدخول أولاً" : "Authentication required");
        return;
      }

      const firstTry = await downloadViaProxy(file.url, file.name, session.access_token);
      if (firstTry.expired) {
        // 410 link expired -> re-fetch fresh links and retry once
        const refreshed = await offersQuery.refetch();
        const freshOffer = refreshed.data?.offers?.[offerIdx];
        const freshFile = freshOffer?.files?.find(
          (f) => f.type === file.type && f.name === file.name,
        ) ?? freshOffer?.files?.find((f) => f.type === file.type);

        if (!freshFile?.url) {
          toast.error(isAr ? "انتهت صلاحية الرابط وتعذر التجديد" : "Link expired; please refresh offers");
          return;
        }
        const secondTry = await downloadViaProxy(freshFile.url, freshFile.name, session.access_token);
        if (secondTry.expired) {
          toast.error(isAr ? "انتهت صلاحية الرابط" : "Link expired; please refresh offers");
        }
      }
    } catch (err: any) {
      toast.error(err?.message || (isAr ? "فشل تحميل الملف" : "Failed to download file"));
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/10 text-orange-600">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-display text-base font-bold text-foreground">
                {isAr ? "عروض ما قبل البيع" : "Presales Offers"}
              </h3>
              {offers.length > 0 ? (
                allSystemsReady ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isAr ? "جميع الأنظمة جاهزة" : "All Systems Ready"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-400">
                    <Clock className="h-3.5 w-3.5" />
                    {isAr
                      ? "بانتظار باقي الأنظمة"
                      : `Partial (${offers.length}${linkedSystemsCount > 0 ? ` of ${linkedSystemsCount}` : ""} offers)`}
                  </span>
                )
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  {isAr ? "بانتظار الإرسال من ما قبل البيع" : "Awaiting Submission"}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isAr ? "آخر تحديث:" : "Last fetched:"} {fmtDateTime(lastFetched)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground">
            <input
              type="checkbox"
              checked={showAllVersions}
              onChange={(e) => setShowAllVersions(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-border text-orange-500 focus:ring-orange-500/30"
            />
            <span>{isAr ? "عرض كل الإصدارات" : "Show all revisions"}</span>
          </label>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={offersQuery.isFetching}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-orange-600 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${offersQuery.isFetching ? "animate-spin" : ""}`} />
            <span>{isAr ? "تحديث العروض" : "Refresh Offers"}</span>
          </button>
        </div>
      </div>

      {/* Loading / Error / Empty / Offers */}
      {offersQuery.isLoading ? (
        <div className="flex items-center justify-center rounded-2xl border border-border bg-card p-12 text-sm text-muted-foreground">
          <Loader2 className="me-2 h-4 w-4 animate-spin" />
          {isAr ? "جاري تحميل عروض ما قبل البيع..." : "Fetching live Presales offers..."}
        </div>
      ) : offersQuery.isError ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <div className="text-sm font-bold text-rose-700 dark:text-rose-400">
                {isAr ? "تعذر الاتصال بخادم عروض ما قبل البيع" : "Could not load Presales offers"}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {(offersQuery.error as Error)?.message || "Unknown error"}
              </p>
            </div>
          </div>
        </div>
      ) : offers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <Layers className="mx-auto mb-3 h-8 w-8 text-muted-foreground/50" />
          <div className="text-sm font-bold text-foreground">
            {isAr ? "لا توجد عروض مرسلة من ما قبل البيع بعد" : "No Presales offers submitted yet"}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {isAr
              ? "ستظهر العروض هنا بمجرد ضغط مهندس ما قبل البيع على (Send to Sales)."
              : "Offers will appear here once a Presales engineer presses Send to Sales."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {offers.map((offer, offerIdx) => {
            const systemList =
              Array.isArray(offer.systems) && offer.systems.length > 0
                ? offer.systems
                : offer.system
                  ? [offer.system]
                  : ["General"];
            const filesByType = new Map<PresalesOfferFileType, PresalesOfferFile>();
            for (const f of Array.isArray(offer.files) ? offer.files : []) {
              if (f?.type) filesByType.set(f.type, f);
            }
            return (
              <div
                key={`${offerIdx}-${offer.version}-${offer.submitted_at}`}
                className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {systemList.map((sys) => {
                      const dept = deptOfSystem(sys);
                      return (
                        <span
                          key={sys}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-secondary/70 px-2.5 py-1 text-xs font-bold text-foreground"
                        >
                          <span>{sys}</span>
                          {dept && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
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
                    <span className="rounded-full bg-orange-500/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-orange-600">
                      v{offer.version}
                    </span>
                    {offer.status && (
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                        {offer.status}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {offer.submitted_by && (
                      <span className="font-semibold text-foreground">{offer.submitted_by}</span>
                    )}
                    {offer.submitted_by && " • "}
                    <span className="font-mono">{fmtDateTime(offer.submitted_at)}</span>
                  </div>
                </div>

                {/* 4 Typed File Slots */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {FILE_SLOT_META.map((slot) => {
                    const file = filesByType.get(slot.type);
                    const Icon = slot.Icon;
                    const dlKey = file ? `${offerIdx}-${offer.version}-${file.type}-${file.name}` : "";
                    const isDownloading = downloadingKey === dlKey;

                    if (!file) {
                      return (
                        <div
                          key={slot.type}
                          className="flex flex-col justify-between rounded-xl border border-dashed border-border bg-secondary/15 p-3.5 opacity-60"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${slot.iconBg} ${slot.tone}`}>
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-foreground">
                                {isAr ? slot.labelAr : slot.labelEn}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {isAr ? "غير مرفق" : "Not included"}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={slot.type}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background/60 p-3.5 transition hover:border-primary/40 hover:bg-secondary/20"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${slot.iconBg} ${slot.tone}`}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-foreground">
                              {isAr ? slot.labelAr : slot.labelEn}
                            </div>
                            <div className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground" title={file.name}>
                              {file.name}
                            </div>
                            <div className="mt-1 text-[10px] font-semibold text-muted-foreground">
                              {slot.ext} · {fmtBytes(file.size)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDownload(offer, offerIdx, file)}
                          disabled={isDownloading}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-bold text-foreground transition hover:border-orange-500/50 hover:bg-orange-500/10 hover:text-orange-600 disabled:opacity-60"
                        >
                          {isDownloading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          <span>{isAr ? "تحميل" : "Download"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
