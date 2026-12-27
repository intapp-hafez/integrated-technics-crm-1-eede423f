import { Link, useRouter } from "@tanstack/react-router";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { LocationPicker } from "@/components/shared/LocationPicker";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtMoney } from "@/lib/mock-data";
import { shortId, formatDate } from "@/lib/utils";
import { CopyIdButton } from "@/components/shared/CopyIdButton";
import {
  StageTransitionDialog,
  type StageTransitionPayload,
} from "@/components/pipeline/StageTransitionDialog";
import { PresalesOffersTab } from "@/components/leads/PresalesOffersTab";
import { actions, useStoreState, getLeadProbability, canUserApproveLeads } from "@/lib/store";
import { useRole } from "@/lib/role";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  sbListLeadNotes,
  sbAddNote,
  sbDeleteNote,
  sbListLeadAttachments,
  sbUploadLeadAttachment,
  sbDeleteLeadAttachment,
  sbSignedAttachmentUrl,
  validateLeadAttachment,
  LEAD_ATTACHMENT_ALLOWED_EXT,
} from "@/lib/supabaseWrites";

import {
  ArrowLeft,
  Paperclip,
  FileText,
  FileDown,
  Plus,
  MapPin,
  Building2,
  User,
  DollarSign,
  History as HistoryIcon,
  CalendarCheck,
  Workflow,
  Clock4,
  Timer,
  Trash2,
  Download,
  Loader2,
  AlertCircle,
  TrendingUp,
  Target,
  Mail,
  Phone,
  Globe,
  ChevronDown,
  Box,
  ClipboardList,
  Check,
  FileCheck,
} from "lucide-react";
import { supabase as rawSupabase } from "@/integrations/supabase/client";
const supabase = rawSupabase as any;

import { sbDeleteLeadCatalogItem } from "@/lib/supabaseWrites";
import { LeadCatalogModal } from "./LeadCatalogModal";

const RECEIVED_DOCUMENT_OPTIONS = [
  { id: "BOQ", label: "BOQ", labelAr: "جدول الكميات" },
  { id: "SLD", label: "SLD", labelAr: "مخطط أحادي الخط" },
  { id: "Specs", label: "Specs", labelAr: "المواصفات" },
  { id: "Layouts", label: "Layouts", labelAr: "المخططات" },
  { id: "Elevations", label: "Elevations", labelAr: "الواجهات" },
  { id: "3D", label: "3D", labelAr: "ثلاثي الأبعاد" },
  { id: "Presentation", altId: "Presentation", label: "Presentation", labelAr: "عرض تقديمي" },
  { id: "Other", label: "Other", labelAr: "أخرى" },
];

const isUuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const newId = () => {
  if (typeof crypto !== "undefined" && (crypto as any).randomUUID) {
    return (crypto as any).randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};
function fmtBytes(n?: number | null) {
  if (!n && n !== 0) return "—";
  if (n < 1024) return `${n} B`;
  const kb = n / 1024;
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb.toFixed(0)} KB`;
}

function fmtTime(iso: string) {
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return `${Math.floor(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  // Stable, locale-independent format to avoid SSR/client hydration mismatch
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function LeadDetailsPage({ leadId }: { leadId: string }) {
  const { t, lang } = useI18n();
  const isAr = lang === "ar";
  const router = useRouter();
  const { role, isFinance } = useRole();
  const panel = role === "superadmin" ? "admin" : role;
  const isFinancePanel =
    Boolean(isFinance) ||
    panel === "finance" ||
    (typeof window !== "undefined" && window.location.pathname.startsWith("/finance")) ||
    Boolean(router.state?.location?.pathname?.startsWith("/finance"));
  const isAdmin = role === "admin" || role === "superadmin";
  const { user: authUser, profile, hasFullAdminAccess } = useAuth();
  const user = {
    name: profile?.full_name_en || profile?.full_name_ar || "",
    role: t(role as any),
    initials: (profile?.full_name_en || profile?.full_name_ar || "U")
      .split(" ")
      .map((s: string) => s[0])
      .join("")
      .substring(0, 2)
      .toUpperCase(),
  };
  const {
    leads,
    projects,
    activities,
    history,
    settings,
    leadDistricts,
    leadCatalogItems,
    catalogItems,
  } = useStoreState();
  const lead = leads.find((l) => l.id === leadId);
  const relatedProject = projects.find(
    (p) => p.id === (lead as any)?.projectId || p.id === (lead as any)?.project_id,
  );
  const displayPhone = (lead as any)?.phone || relatedProject?.clientPhone;
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [transitionPayload, setTransitionPayload] = useState<StageTransitionPayload | null>(null);
  const [changingStatus, setChangingStatus] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [detailTab, setDetailTab] = useState<"overview" | "presales_offers">("overview");
  const [timelinePage, setTimelinePage] = useState(1);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const persistable = isUuid(leadId);
  const isFrozen =
    (panel === "employee" && (lead?.status === "won" || lead?.status === "lost")) ||
    isFinancePanel;

  const notesQuery = useQuery({
    queryKey: ["lead-notes", leadId],
    queryFn: () => sbListLeadNotes(leadId),
    enabled: persistable,
  });
  const filesQuery = useQuery({
    queryKey: ["lead-attachments", leadId],
    queryFn: () => sbListLeadAttachments(leadId),
    enabled: persistable,
  });

  const { data: presalesCase, refetch: refetchPresalesCase } = useQuery({
    queryKey: ["presales_case_for_lead", leadId],
    queryFn: async () => {
      if (panel !== "presales") return null;
      const { data, error } = await supabase
        .from("presales_cases")
        .select("id,code,status,priority,title_en,title_ar")
        .eq("lead_id", leadId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) return null;
      return data as {
        id: string;
        code: string;
        status: string;
        priority: string;
        title_en?: string;
        title_ar?: string;
      } | null;
    },
    enabled: panel === "presales" && Boolean(leadId),
  });

  const [creatingCase, setCreatingCase] = useState(false);

  const handleCreatePresalesCase = async () => {
    if (!lead) return;
    setCreatingCase(true);
    try {
      const code = `PSC-${String(Date.now()).slice(-4)}`;
      const { data, error } = await supabase
        .from("presales_cases")
        .insert({
          code,
          title_en: lead.company ? `Technical Review - ${lead.company}` : `Presales Case ${code}`,
          title_ar: lead.company ? `دراسة فنية - ${lead.company}` : `دراسة فنية ${code}`,
          status: "new",
          priority: "medium",
          lead_id: lead.id,
          technical_notes: `Initiated from CRM Lead ${lead.code || ""}. Stage: ${lead.status}`,
        })
        .select()
        .single();

      if (!error && data) {
        toast.success(lang === "ar" ? `تم إنشاء دراسة فنية (${code})` : `Technical study ${code} created`);
        await refetchPresalesCase();
        router.navigate({
          to: "/presales/cases/$caseId",
          params: { caseId: data.id },
        } as any);
      } else if (error) {
        toast.error(error.message || "Failed to create technical case");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to create technical case");
    } finally {
      setCreatingCase(false);
    }
  };

  const [otherDocsText, setOtherDocsText] = useState(lead?.receivedDocumentsOther || "");

  const handleToggleDocument = (docId: string, altId?: string) => {
    if (!lead || isFrozen) return;
    const currentDocs = lead.receivedDocuments || [];
    const isChecked = currentDocs.includes(docId) || (altId ? currentDocs.includes(altId) : false);
    const nextDocs = isChecked
      ? currentDocs.filter((d) => d !== docId && d !== altId)
      : [...currentDocs, docId];

    actions.updateLead(lead.id, { receivedDocuments: nextDocs }, user.name);
    toast.success(lang === "ar" ? "تم تحديث المستندات المستلمة" : "Received documents updated");
  };

  const handleSaveOtherDocs = () => {
    if (!lead || isFrozen) return;
    if (otherDocsText !== (lead.receivedDocumentsOther || "")) {
      actions.updateLead(lead.id, { receivedDocumentsOther: otherDocsText }, user.name);
      toast.success(lang === "ar" ? "تم حفظ ملاحظات المستندات الأخرى" : "Other documents saved");
    }
  };

  if (!lead) {
    const backTo =
      panel === "presales"
        ? "/presales"
        : panel === "manager"
          ? "/manager/leads"
          : panel === "employee"
            ? "/employee/leads"
            : panel === "finance"
              ? "/finance"
              : "/admin/leads";

    return (
      <AppShell panel={panel} user={user} pageTitle="Lead">
        <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center">
          <p className="text-sm text-muted-foreground">
            Lead <span className="font-mono">{leadId}</span> not found.
          </p>
          <Link
            to={backTo as any}
            search={panel === "presales" ? ({ tab: "crm" } as any) : undefined}
            className="mt-3 inline-block text-sm font-semibold text-primary"
          >
            {t("backToLeads")}
          </Link>
        </div>
      </AppShell>
    );
  }

  const leadNotes = notesQuery.data ?? [];

  const handleDownloadNotesPdf = () => {
    const BRAND = [245, 130, 32] as [number, number, number]; // #F58220
    const DARK = [15, 23, 42] as [number, number, number]; // slate-900
    const MUTED = [100, 116, 139] as [number, number, number]; // slate-500
    const WHITE = [255, 255, 255] as [number, number, number];
    const LIGHT = [249, 250, 251] as [number, number, number]; // gray-50

    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const W = doc.internal.pageSize.getWidth();
    const logoData =
      "data:image/png;base64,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";

    // ── Header bar ──────────────────────────────────────────────
    doc.setFillColor(...DARK);
    doc.rect(0, 0, W, 28, "F");

    // Logo (max 20×20mm, aligned left)
    doc.addImage(logoData, "PNG", 10, 4, 20, 20);

    // App name
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...WHITE);
    doc.text("Integrated Technics CRM", 34, 14);

    // Report type tag
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BRAND);
    doc.text("LEAD NOTES REPORT", 34, 20);

    // Date printed (right-aligned)
    const now = new Date();
    const dateStr = now.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    doc.setFontSize(8);
    doc.setTextColor(180, 190, 200);
    doc.text(`Printed: ${dateStr}`, W - 10, 20, { align: "right" });

    // ── Company name (hero) ──────────────────────────────────────
    let y = 36;
    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...DARK);
    doc.text(lead.company, 14, y);

    // Status pill
    const statusLabel = lead.status.charAt(0).toUpperCase() + lead.status.slice(1);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setFillColor(...BRAND);
    const pillW = doc.getTextWidth(statusLabel) + 6;
    doc.roundedRect(W - 14 - pillW, y - 5.5, pillW, 7, 1.5, 1.5, "F");
    doc.setTextColor(...WHITE);
    doc.text(statusLabel, W - 14 - pillW / 2, y - 0.5, { align: "center" });

    y += 4;
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    doc.text(`Contact: ${lead.contact || "—"}`, 14, y);

    // ── Divider ──────────────────────────────────────────────────
    y += 6;
    doc.setDrawColor(...BRAND);
    doc.setLineWidth(0.5);
    doc.line(14, y, W - 14, y);

    // ── Lead Details grid (2 columns) ────────────────────────────
    y += 8;
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BRAND);
    doc.text("LEAD DETAILS", 14, y);
    y += 5;

    const fields: [string, string][] = [
      ["Stage", lead.status || "—"],
      ["Owner", lead.owner || "—"],
      ["Industry", lead.industry || "—"],
      ["Email", (lead as any).email || "—"],
      ["Source", (lead as any).source || "—"],
      ["Value", fmtMoney(lead.value)],
      ["Probability", `${getLeadProbability(lead)}%`],
      ["Expected Close", formatDate((lead as any).expectedCloseDate)],
      ["Location", [lead.city, leadDistricts[lead.id]].filter(Boolean).join(", ") || "—"],
      ["Phone", displayPhone || "—"],
    ];

    const colW = (W - 28) / 2;
    const rowH = 9;
    fields.forEach(([label, value], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 14 + col * colW;
      const rowY = y + row * rowH;

      // Zebra background
      if (Math.floor(i / 2) % 2 === 0) {
        doc.setFillColor(...LIGHT);
        doc.rect(x, rowY - 4.5, colW - 2, rowH, "F");
      }

      doc.setFontSize(7.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...MUTED);
      doc.text(label.toUpperCase(), x + 2, rowY);

      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...DARK);
      doc.text(value, x + 2, rowY + 4.5);
    });

    const detailRows = Math.ceil(fields.length / 2);
    y += detailRows * rowH + 6;

    // ── Divider ──────────────────────────────────────────────────
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, y, W - 14, y);
    y += 8;

    // ── Notes table ──────────────────────────────────────────────
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BRAND);
    doc.text("NOTES", 14, y);
    y += 5;

    const tableData = leadNotes.map((n) => [fmtTime(n.created_at), n.text_en || n.text_ar || ""]);

    if (tableData.length === 0) {
      doc.setFontSize(9);
      doc.setFont("helvetica", "italic");
      doc.setTextColor(...MUTED);
      doc.text("No notes recorded for this lead.", 14, y + 4);
    } else {
      autoTable(doc, {
        startY: y,
        head: [["Date / Time", "Note"]],
        body: tableData,
        theme: "grid",
        headStyles: {
          fillColor: DARK,
          textColor: WHITE,
          fontSize: 9,
          fontStyle: "bold",
          cellPadding: 4,
        },
        alternateRowStyles: { fillColor: LIGHT },
        styles: { fontSize: 9, cellPadding: 4, textColor: DARK },
        columnStyles: {
          0: { cellWidth: 38, fontStyle: "bold" },
          1: { cellWidth: "auto" },
        },
      });
    }

    // ── Footer ───────────────────────────────────────────────────
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let p = 1; p <= pageCount; p++) {
      doc.setPage(p);
      const footY = doc.internal.pageSize.getHeight() - 8;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.line(14, footY - 3, W - 14, footY - 3);
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...MUTED);
      doc.text("Integrated Technics CRM — Confidential", 14, footY);
      doc.text(`Page ${p} of ${pageCount}`, W - 14, footY, { align: "right" });
    }

    doc.save(`${lead.company.replace(/\s+/g, "_")}_Notes.pdf`);
  };

  const leadFiles = filesQuery.data ?? [];
  const leadActivities = activities.filter((a) => a.leadId === leadId);
  const leadItems = leadCatalogItems.filter((l) => l.leadId === leadId);
  const leadHistory = history.filter((h) => h.target === lead.company);
  const stageHistory = leadHistory.filter((h) => h.module === "pipeline");

  const timelineLimit = 6;
  const paginatedTimeline = leadHistory.slice(
    (timelinePage - 1) * timelineLimit,
    timelinePage * timelineLimit,
  );
  const totalTimelinePages = Math.ceil(leadHistory.length / timelineLimit);

  async function handleAddNote() {
    const text = noteText.trim();
    if (!text) return;
    if (!persistable) {
      setNoteError("This lead can't store notes (not synced yet).");
      return;
    }
    setSavingNote(true);
    setNoteError(null);
    try {
      const id = newId();
      await sbAddNote(id, leadId, text);
      setNoteText("");
      await qc.invalidateQueries({ queryKey: ["lead-notes", leadId] });
    } catch (e: any) {
      setNoteError(e?.message ?? "Failed to save note");
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteNote(noteId: string) {
    try {
      await sbDeleteNote(noteId);
      await qc.invalidateQueries({ queryKey: ["lead-notes", leadId] });
    } catch (e: any) {
      setNoteError(e?.message ?? "Failed to delete note");
    }
  }

  async function handleUpload(file: File) {
    if (!persistable) {
      setUploadError("This lead can't store files (not synced yet).");
      return;
    }
    const invalid = validateLeadAttachment(file);
    if (invalid) {
      setUploadError(invalid);
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      await sbUploadLeadAttachment(leadId, file);
      toast.success("Uploaded");
      await qc.invalidateQueries({ queryKey: ["lead-attachments", leadId] });
    } catch (e: any) {
      setUploadError(e?.message ?? "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteFile(attId: string, path: string) {
    try {
      const ok = await sbDeleteLeadAttachment(attId, path);
      if (ok) await qc.invalidateQueries({ queryKey: ["lead-attachments", leadId] });
    } catch (e: any) {
      setUploadError(e?.message ?? "Failed to delete file");
    }
  }

  async function handleDownload(path: string, name: string) {
    const url = await sbSignedAttachmentUrl(path);
    if (!url) {
      toast.error("Could not generate download link");
      return;
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.target = "_blank";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // Time spent per employee on this lead
  const timeByOwner = new Map<string, { mins: number; count: number }>();
  for (const a of leadActivities) {
    const cur = timeByOwner.get(a.owner) ?? { mins: 0, count: 0 };
    cur.mins += a.estMinutes ?? 0;
    cur.count += 1;
    timeByOwner.set(a.owner, cur);
  }
  const totalMins = Array.from(timeByOwner.values()).reduce((s, v) => s + v.mins, 0);
  const fmtH = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return mins ? (h ? `${h}h ${m ? `${m}m` : ""}`.trim() : `${m}m`) : "0";
  };

  return (
    <AppShell panel={panel} user={user} pageTitle={lead.code || lead.company}>
      <button
        onClick={() => {
          if (window.history.length > 1) {
            router.history.back();
          } else {
            router.navigate({
              to:
                panel === "presales"
                  ? "/presales"
                  : panel === "manager"
                    ? "/manager/leads"
                    : panel === "employee"
                      ? "/employee/leads"
                      : panel === "finance"
                        ? "/finance"
                        : "/admin/leads",
              search: panel === "presales" ? ({ tab: "crm" } as any) : undefined,
            } as any);
          }
        }}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-primary transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" /> {t("backToLeads")}
      </button>

      {/* Waiting for Admin Approval Banner */}
      {lead.pendingWonApproval && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-bold text-amber-800">
                {lang === "ar" ? "بانتظار موافقة الإدارة" : "Waiting for Admin Approval"}
              </h3>
              <p className="mt-1 text-sm text-amber-700">
                {lang === "ar"
                  ? "استوفت هذه الفرصة جميع الشروط، وطلب الموظف تحويلها إلى فائزة. في انتظار موافقة الإدارة."
                  : "This lead has met all requirements, and an employee has requested to mark it as Won. Pending admin approval."}
              </p>
              {(() => {
                const linked = leadCatalogItems.filter((lci) => lci.leadId === lead.id);
                const depts = Array.from(
                  new Set(
                    linked
                      .map((lci) => catalogItems.find((c) => c.id === lci.catalogItemId)?.department)
                      .filter(Boolean) as string[],
                  ),
                ).sort();
                return (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-amber-800">
                      {lang === "ar" ? "الأقسام:" : "Routing Departments:"}
                    </span>
                    {depts.length > 0 ? (
                      depts.map((d) => (
                        <span
                          key={d}
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${d === "AV"
                            ? "bg-indigo-500/15 text-indigo-700"
                            : "bg-teal-500/15 text-teal-700"
                            }`}
                        >
                          {d}
                        </span>
                      ))
                    ) : (
                      <span className="text-amber-700/80">
                        {lang === "ar" ? "غير محدد" : "Unassigned (no AV/LC systems linked)"}
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
            {canUserApproveLeads(
              hasFullAdminAccess,
              authUser?.id,
              profile?.id,
              settings?.leadApprovalConfig?.authorizedAdminIds,
            ) && (
                <button
                  onClick={() => actions.approveWon(lead.id, user.name)}
                  className="shrink-0 rounded-lg bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700 transition-colors shadow-sm"
                >
                  Approve as won
                </button>
              )}
          </div>
        </div>
      )}

      {/* Hero Header */}
      <div className="mb-6 rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="font-display text-2xl font-extrabold text-foreground">
                {lead.code || lead.company}
              </h2>
              {lead.tag && (
                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
                  {lead.tag}
                </span>
              )}
              <StatusBadge status={lead.status} label={t(lead.status as any)} />
            </div>
            <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-foreground">Account:</span>{" "}
                {relatedProject?.name || lead.company || "—"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-foreground">Contact Person:</span>{" "}
                {lead.contact || relatedProject?.contactName || "—"} {displayPhone ? `- ${displayPhone}` : ""}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <DollarSign className="h-3.5 w-3.5" /> {fmtMoney(lead.value)}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-xs">
                {shortId(lead.id)}
                <CopyIdButton value={lead.id} />
              </span>
            </div>
            {panel !== "presales" && (
              <LocationPicker
                cities={settings.locations}
                city={lead.city}
                district={leadDistricts[lead.id] ?? ""}
                onChange={(city, district) => actions.setLeadLocation(lead.id, city, district)}
              />
            )}
          </div>

          {/* Header Action Buttons: Technical Study for Presales Panel */}
          {panel === "presales" && (
            <div className="flex flex-wrap items-center gap-2.5">
              {presalesCase ? (
                <button
                  onClick={() => {
                    router.navigate({
                      to: "/presales/cases/$caseId",
                      params: { caseId: presalesCase.id },
                    } as any);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 shadow-sm hover:bg-emerald-100 hover:border-emerald-400 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 transition"
                  title={lang === "ar" ? `الانتقال إلى الدراسة الفنية (${presalesCase.code || ""})` : `Go to Technical Study (${presalesCase.code || ""})`}
                >
                  <ClipboardList className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {lang === "ar"
                      ? `الدراسة الفنية (${presalesCase.code || "PSC"})`
                      : `Technical Study (${presalesCase.code || "PSC"})`}
                  </span>
                </button>
              ) : (
                <button
                  onClick={handleCreatePresalesCase}
                  disabled={creatingCase}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-[var(--shadow-brand)] hover:bg-primary/90 transition disabled:opacity-50"
                  title={lang === "ar" ? "إنشاء دراسة فنية / حالة لهذه الصفقة" : "Create Technical Study / Case"}
                >
                  {creatingCase ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  <span>{lang === "ar" ? "إنشاء دراسة فنية" : "Create Technical Study"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Detail Tabs */}
      <div className="mb-5 flex items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setDetailTab("overview")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold transition ${detailTab === "overview"
            ? "bg-primary text-primary-foreground shadow-[var(--shadow-brand)]"
            : "bg-card text-foreground ring-1 ring-border hover:bg-accent"
            }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>{lang === "ar" ? "نظرة عامة" : "Overview"}</span>
        </button>
        <button
          type="button"
          onClick={() => setDetailTab("presales_offers")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold transition ${detailTab === "presales_offers"
            ? "bg-orange-500 text-white shadow-sm"
            : "bg-card text-foreground ring-1 ring-border hover:bg-accent"
            }`}
        >
          <ClipboardList className="h-3.5 w-3.5" />
          <span>{lang === "ar" ? "عروض ما قبل البيع" : "Presales Offers"}</span>
        </button>
      </div>

      {detailTab === "presales_offers" ? (
        <PresalesOffersTab leadId={leadId} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left: Timeline */}
          <div className="lg:col-span-2">
            <Section title={t("timeline")} icon={HistoryIcon}>
              <ol className="relative ms-3 border-s border-border ps-5">
                {leadHistory.length === 0 && (
                  <li className="text-sm text-muted-foreground">No history yet.</li>
                )}
                {paginatedTimeline.map((h) => (
                  <li key={h.id} className="relative pb-5 last:pb-0">
                    <span className="absolute -start-[27px] top-1 h-3 w-3 rounded-full bg-primary ring-4 ring-background" />
                    <div className="text-xs text-muted-foreground">
                      {fmtTime(h.ts)} ·{" "}
                      <span className="font-semibold text-foreground">{h.actor}</span>
                    </div>
                    <div className="text-sm font-semibold text-foreground">{h.action}</div>
                    {h.details && <div className="text-xs text-muted-foreground">{h.details}</div>}
                  </li>
                ))}
              </ol>
              {totalTimelinePages > 1 && (
                <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
                  <button
                    onClick={() => setTimelinePage((p) => Math.max(1, p - 1))}
                    disabled={timelinePage === 1}
                    className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-50"
                  >
                    {isAr ? "السابق" : "Previous"}
                  </button>
                  <span className="text-xs text-muted-foreground">
                    {isAr ? "صفحة" : "Page"} {timelinePage} {isAr ? "من" : "of"} {totalTimelinePages}
                  </span>
                  <button
                    onClick={() => setTimelinePage((p) => Math.min(totalTimelinePages, p + 1))}
                    disabled={timelinePage === totalTimelinePages}
                    className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-50"
                  >
                    {isAr ? "التالي" : "Next"}
                  </button>
                </div>
              )}
            </Section>

            <Section title={t("relatedActivities")} icon={CalendarCheck}>
              {leadActivities.length > 0 && (
                <div className="mb-4 rounded-xl bg-secondary/50 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      <Clock4 className="h-3.5 w-3.5 text-primary" /> Time spent on this lead
                    </div>
                    <div className="font-mono text-lg font-bold text-foreground">
                      {fmtH(totalMins)}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {Array.from(timeByOwner.entries()).map(([owner, v]) => (
                      <div key={owner} className="flex items-center justify-between text-xs">
                        <span className="text-foreground">
                          {owner} <span className="text-muted-foreground">· {v.count} action(s)</span>
                        </span>
                        <span className="font-mono font-bold text-primary">{fmtH(v.mins)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {leadActivities.length === 0 && (
                <p className="text-sm text-muted-foreground">No activities linked to this lead.</p>
              )}
              <div className="space-y-2">
                {leadActivities.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center gap-3 rounded-lg border border-border p-3"
                  >
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {a.type}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-foreground">{a.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatDate(a.dueDate)} {a.time} · {a.owner}
                      </div>
                    </div>
                    {a.estMinutes != null && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary ring-1 ring-primary/20">
                        <Timer className="h-3 w-3" /> {fmtH(a.estMinutes)}
                      </span>
                    )}
                    <span className="text-xs font-semibold capitalize text-muted-foreground">
                      {a.status.replace("_", " ")}
                    </span>
                  </div>
                ))}
              </div>
            </Section>

            <Section title={t("stageHistory")} icon={Workflow}>
              {stageHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No stage changes yet — drag this lead on the Pipeline board to log one.
                </p>
              ) : (
                <ol className="relative ms-3 border-s border-border ps-5">
                  {stageHistory.map((h) => {
                    const parts = (h.details || "").split("→").map((s) => s.trim());
                    const fromLabel = parts[0] || "";
                    const toLabel = parts[1] || h.action.replace(/^Moved to\s*/i, "");
                    const stageColor = (label: string) =>
                      settings.stages.find((st) => st.label.toLowerCase() === label.toLowerCase())
                        ?.color ?? "#64748b";
                    return (
                      <li key={h.id} className="relative pb-5 last:pb-0">
                        <span className="absolute -start-[27px] top-1 h-3 w-3 rounded-full bg-primary ring-4 ring-background" />
                        <div className="text-xs text-muted-foreground">
                          {fmtTime(h.ts)} ·{" "}
                          <span className="font-semibold text-foreground">{h.actor}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                          {fromLabel && (
                            <span
                              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ring-1"
                              style={{
                                background: `${stageColor(fromLabel)}1A`,
                                color: stageColor(fromLabel),
                                borderColor: stageColor(fromLabel),
                              }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ background: stageColor(fromLabel) }}
                              />
                              {fromLabel}
                            </span>
                          )}
                          <span className="text-muted-foreground">→</span>
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-bold ring-1"
                            style={{
                              background: `${stageColor(toLabel)}1A`,
                              color: stageColor(toLabel),
                              borderColor: stageColor(toLabel),
                            }}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ background: stageColor(toLabel) }}
                            />
                            {toLabel}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Section>

            <Section
              title={isAr ? "الأنظمة المطلوبة" : "Required Systems"}
              icon={Box}
              action={
                <button
                  onClick={() => setShowCatalogModal(true)}
                  disabled={isFrozen}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${isFrozen ? "bg-secondary text-muted-foreground cursor-not-allowed opacity-60" : "bg-primary/10 text-primary hover:bg-primary/20"}`}
                >
                  <Plus className="h-3.5 w-3.5" /> {isAr ? "إضافة أنظمة" : "Add Systems"}
                </button>
              }
            >
              {leadItems.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-4">
                  {isAr ? "لا توجد أنظمة مضافة." : "No systems added yet."}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-sm">
                    <thead className="bg-secondary/50 text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 text-start font-semibold uppercase tracking-wider text-[11px]">
                          {isAr ? "الاسم" : "Name"}
                        </th>
                        <th className="px-4 py-3 text-start font-semibold uppercase tracking-wider text-[11px]">
                          {isAr ? "التصنيف" : "Category"}
                        </th>
                        <th className="px-4 py-3 text-end font-semibold uppercase tracking-wider text-[11px]">
                          {isAr ? "الكمية" : "Quantity"}
                        </th>
                        <th className="px-4 py-3 text-end font-semibold uppercase tracking-wider text-[11px]">
                          {isAr ? "السعر" : "Price"}
                        </th>
                        <th className="px-4 py-3 text-end font-semibold uppercase tracking-wider text-[11px]">
                          {isAr ? "الإجمالي" : "Total"}
                        </th>
                        <th className="px-4 py-3 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {leadItems.map((item: any) => {
                        const catalogItem = catalogItems.find((c) => c.id === item.catalogItemId);
                        if (!catalogItem) return null;
                        const price = catalogItem.costPrice || 0;
                        const total = price * item.quantity;
                        return (
                          <tr key={item.id} className="transition hover:bg-secondary/20">
                            <td className="px-4 py-3 font-medium text-foreground">
                              {catalogItem.name}
                            </td>
                            <td className="px-4 py-3 text-muted-foreground">
                              {catalogItem.category}
                            </td>
                            <td className="px-4 py-3 text-end font-mono text-foreground">
                              {item.quantity}
                            </td>
                            <td className="px-4 py-3 text-end font-mono text-muted-foreground">
                              {price ? `$${price.toFixed(2)}` : "-"}
                            </td>
                            <td className="px-4 py-3 text-end font-mono font-medium text-primary">
                              {total ? `$${total.toFixed(2)}` : "-"}
                            </td>
                            <td className="px-4 py-3 text-end">
                              <button
                                disabled={isFrozen}
                                onClick={async () => {
                                  if (confirm(isAr ? "حذف العنصر؟" : "Delete item?")) {
                                    try {
                                      await sbDeleteLeadCatalogItem(item.id);
                                      toast.success(isAr ? "تم حذف العنصر" : "Item removed");
                                    } catch (e: any) {
                                      toast.error(e.message || "Error removing item");
                                    }
                                  }
                                }}
                                className={`inline-flex items-center justify-center rounded-lg p-2 transition-colors ${isFrozen ? "text-muted-foreground/30 cursor-not-allowed" : "text-rose-500 hover:bg-rose-50 hover:text-rose-700"}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>

            <Section
              title={t("notes")}
              icon={FileText}
              action={
                <button
                  onClick={handleDownloadNotesPdf}
                  disabled={leadNotes.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1.5 text-xs font-semibold text-foreground transition hover:bg-accent hover:text-primary disabled:opacity-50"
                >
                  <FileDown className="h-3.5 w-3.5" /> Download PDF
                </button>
              }
            >
              <div className="mb-3 flex gap-2">
                <input
                  value={noteText}
                  disabled={isFrozen}
                  onChange={(e) => setNoteText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddNote();
                  }}
                  placeholder="Add a quick note..."
                  className="h-10 flex-1 rounded-lg border border-border bg-background px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <button
                  disabled={isFrozen || savingNote || !noteText.trim()}
                  onClick={handleAddNote}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {savingNote ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}{" "}
                  {t("addNote")}
                </button>
              </div>
              {!persistable && (
                <p className="mb-2 rounded-md bg-amber-50 px-2 py-1 text-[11px] text-amber-800">
                  This lead isn't synced to the database yet, so notes can't be saved.
                </p>
              )}
              {noteError && (
                <div className="mb-2 flex items-start gap-1.5 rounded-md bg-rose-50 px-2 py-1.5 text-[11px] text-rose-700">
                  <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" /> <span>{noteError}</span>
                </div>
              )}
              <div className="space-y-2">
                {notesQuery.isLoading && (
                  <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading notes…
                  </p>
                )}
                {notesQuery.isError && !notesQuery.isLoading && (
                  <div className="flex items-start gap-1.5 rounded-md bg-rose-50 p-2 text-xs text-rose-700">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div className="flex-1">
                      <div className="font-semibold">Couldn't load notes</div>
                      <div className="opacity-80">
                        {(notesQuery.error as any)?.message ?? "Please try again."}
                      </div>
                    </div>
                    <button onClick={() => notesQuery.refetch()} className="font-semibold underline">
                      Retry
                    </button>
                  </div>
                )}
                {!notesQuery.isLoading && !notesQuery.isError && leadNotes.length === 0 && (
                  <p className="text-sm text-muted-foreground">No notes yet.</p>
                )}
                {leadNotes.map((n) => (
                  <div key={n.id} className="group rounded-lg border border-border bg-background p-3">
                    <div className="text-sm text-foreground">{n.text_en || n.text_ar}</div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{fmtTime(n.created_at)}</span>
                      <button
                        onClick={() => handleDeleteNote(n.id)}
                        disabled={isFrozen}
                        className={`font-semibold opacity-0 hover:underline group-hover:opacity-100 ${isFrozen ? "text-muted-foreground/50 cursor-not-allowed" : "text-rose-600"}`}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Section>

            <Section title={t("attachments")} icon={Paperclip}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  handleUpload(file);
                  e.target.value = "";
                }}
              />
              <button
                disabled={isFrozen || uploading || !persistable}
                onClick={() => fileInputRef.current?.click()}
                className="mb-2 inline-flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-background py-6 text-sm font-semibold text-muted-foreground transition hover:border-primary hover:text-primary disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Paperclip className="h-4 w-4" />
                )}{" "}
                {uploading ? "Uploading…" : `${t("upload")} — saved to the cloud`}
              </button>
              <p className="mb-3 text-[11px] text-muted-foreground">
                Allowed: {LEAD_ATTACHMENT_ALLOWED_EXT.join(", ").toUpperCase()} · Max 3 MB
              </p>
              {!persistable && (
                <p className="mb-2 rounded-md bg-amber-50 px-2 py-1 text-[11px] text-amber-800">
                  This lead isn't synced to the database yet, so files can't be uploaded.
                </p>
              )}
              {uploadError && (
                <div className="mb-2 flex items-start gap-1.5 rounded-md bg-rose-50 px-2 py-1.5 text-[11px] text-rose-700">
                  <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" /> <span>{uploadError}</span>
                </div>
              )}
              <div className="space-y-2">
                {filesQuery.isLoading && (
                  <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading files…
                  </p>
                )}
                {filesQuery.isError && !filesQuery.isLoading && (
                  <div className="flex items-start gap-1.5 rounded-md bg-rose-50 p-2 text-xs text-rose-700">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div className="flex-1">
                      <div className="font-semibold">Couldn't load files</div>
                      <div className="opacity-80">
                        {(filesQuery.error as any)?.message ?? "Please try again."}
                      </div>
                    </div>
                    <button onClick={() => filesQuery.refetch()} className="font-semibold underline">
                      Retry
                    </button>
                  </div>
                )}
                {!filesQuery.isLoading && !filesQuery.isError && leadFiles.length === 0 && (
                  <p className="text-sm text-muted-foreground">No files yet.</p>
                )}
                {leadFiles.map((f) => (
                  <div
                    key={f.id}
                    className="group flex items-center gap-3 rounded-lg border border-border bg-background p-3"
                  >
                    <FileText className="h-4 w-4 text-primary" />
                    <div className="min-w-0 flex-1">
                      <button
                        onClick={() => handleDownload(f.storage_path, f.name_en)}
                        className="truncate block text-start text-sm font-semibold text-foreground hover:text-primary"
                      >
                        {f.name_en}
                      </button>
                      <div className="text-[11px] text-muted-foreground">
                        {fmtBytes(f.size_bytes)} · {fmtTime(f.created_at)}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDownload(f.storage_path, f.name_en)}
                      title="Download"
                      className="rounded p-1 text-muted-foreground opacity-0 hover:bg-accent hover:text-primary group-hover:opacity-100"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteFile(f.id, f.storage_path)}
                      title="Delete"
                      className="rounded p-1 text-rose-600 opacity-0 hover:bg-rose-50 group-hover:opacity-100"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </Section>
          </div>

          {/* Right: Info + Notes + Attachments */}
          <div>
            {/* Lead Info Card */}
            <div className="mb-5 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
              <div className="mb-4 flex items-center gap-2">
                <Target className="h-4 w-4 text-primary" />
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                  Lead Details
                </h3>
              </div>
              <div className="space-y-0">
                {/* Pipeline Status */}
                <div className="flex items-start gap-3 py-2.5 border-b border-border">
                  <div className="flex items-center gap-1.5 w-32 shrink-0 text-[11px] font-bold uppercase tracking-wider text-muted-foreground pt-0.5">
                    <Workflow className="h-3.5 w-3.5" />
                    Stage
                  </div>
                  {panel === "presales" || isFinancePanel ? (
                    <div className="flex-1 py-0.5">
                      <StatusBadge
                        status={lead.status}
                        label={settings.stages.find((s) => s.key === lead.status)?.label ?? t(lead.status as any)}
                      />
                    </div>
                  ) : (
                    <div className="flex-1 relative inline-flex">
                      <select
                        value={lead.status}
                        disabled={isFrozen || changingStatus}
                        onChange={(e) => {
                          if (isFinancePanel) return;
                          const next = e.target.value as any;
                          if (next === lead.status) return;
                          setTransitionPayload({
                            lead,
                            toStage: next,
                            toLabel: settings.stages.find((s) => s.key === next)?.label ?? next,
                            actor: user.name,
                          });
                        }}
                        className="h-8 w-full appearance-none rounded-lg border bg-card pe-7 ps-3 text-xs font-semibold shadow-sm transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 hover:border-primary/50 disabled:opacity-60"
                        style={{
                          borderColor:
                            (settings.stages.find((s) => s.key === lead.status)?.color ?? "#64748b") +
                            "99",
                          color: settings.stages.find((s) => s.key === lead.status)?.color ?? "inherit",
                        }}
                      >
                        {settings.stages.map((s) => (
                          <option key={s.key} value={s.key} style={{ color: s.color }}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute end-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  )}
                </div>
                {panel === "presales" && (
                  <InfoRow label={lang === "ar" ? "الدراسة الفنية" : "Technical Study"} icon={ClipboardList}>
                    {presalesCase ? (
                      <button
                        onClick={() => {
                          router.navigate({
                            to: "/presales/cases/$caseId",
                            params: { caseId: presalesCase.id },
                          } as any);
                        }}
                        className="font-mono text-xs font-bold text-primary hover:underline inline-flex items-center gap-1.5"
                      >
                        <span>{presalesCase.code || "PSC"}</span>
                        <span className="text-[10px] text-muted-foreground font-sans uppercase">
                          ({presalesCase.status})
                        </span>
                      </button>
                    ) : (
                      <button
                        onClick={handleCreatePresalesCase}
                        disabled={creatingCase}
                        className="text-xs text-primary font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{lang === "ar" ? "إنشاء دراسة فنية" : "Create Study"}</span>
                      </button>
                    )}
                  </InfoRow>
                )}
                <InfoRow label="Account" icon={Building2}>
                  {relatedProject?.name || lead.company || "—"}
                </InfoRow>
                <InfoRow label="Contact Person" icon={User}>
                  {lead.contact || relatedProject?.contactName || "—"}
                </InfoRow>
                <InfoRow label="Owner" icon={User}>
                  {lead.owner || "—"}
                </InfoRow>
                <InfoRow label="Industry" icon={Building2}>
                  {lead.industry || "—"}
                </InfoRow>
                <InfoRow label="Email" icon={Mail}>
                  {(lead as any).email ? (
                    <a
                      href={`mailto:${(lead as any).email}`}
                      className="text-primary hover:underline font-mono text-xs break-all"
                    >
                      {(lead as any).email}
                    </a>
                  ) : (
                    "—"
                  )}
                </InfoRow>
                <InfoRow label="Phone" icon={Phone}>
                  {displayPhone ? (
                    <a
                      href={`tel:${displayPhone}`}
                      className="text-primary hover:underline font-mono text-xs"
                    >
                      {displayPhone}
                    </a>
                  ) : (
                    "—"
                  )}
                </InfoRow>
                <InfoRow label="Value" icon={DollarSign}>
                  <span className="font-mono font-bold text-primary">{fmtMoney(lead.value)}</span>
                  <span className="ml-2 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                    {getLeadProbability(lead)}%
                  </span>
                </InfoRow>
                <InfoRow label="Expected Close" icon={CalendarCheck}>
                  {formatDate((lead as any).expectedCloseDate)}
                </InfoRow>
                <InfoRow label="Location" icon={MapPin}>
                  {[lead.city, leadDistricts[lead.id], (lead as any).street]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </InfoRow>
                <InfoRow label="Created At" icon={Clock4}>
                  {(lead as any).createdAt ? new Date((lead as any).createdAt).toLocaleString() : "—"}
                </InfoRow>
                <InfoRow label="Last Updated" icon={HistoryIcon}>
                  {lead.updatedAt ? new Date(lead.updatedAt).toLocaleString() : "—"}
                </InfoRow>
                {(lead as any).description && (
                  <div className="mt-3 border-t border-border pt-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                      Description
                    </div>
                    <p className="text-sm text-foreground whitespace-pre-wrap">
                      {(lead as any).description}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Received Documents from client Card */}
            <div className="mb-5 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileCheck className="h-4 w-4 text-primary" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                    {lang === "ar" ? "المستندات المستلمة من العميل" : "Recieved Documents from client"}
                  </h3>
                </div>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 font-mono text-xs font-bold text-primary">
                  {(lead.receivedDocuments || []).length} / {RECEIVED_DOCUMENT_OPTIONS.length}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {RECEIVED_DOCUMENT_OPTIONS.map((doc) => {
                  const currentDocs = lead.receivedDocuments || [];
                  const checked =
                    currentDocs.includes(doc.id) || (doc.altId ? currentDocs.includes(doc.altId) : false);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      disabled={isFrozen}
                      onClick={() => handleToggleDocument(doc.id, doc.altId)}
                      className={`group relative flex items-center gap-2.5 rounded-xl border p-2.5 text-start transition-all ${checked
                        ? "border-primary/40 bg-primary/10 text-primary shadow-xs"
                        : "border-border/70 bg-card hover:border-border hover:bg-secondary/40 text-foreground"
                        } ${isFrozen ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
                    >
                      <div
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${checked
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-muted-foreground/40 bg-background group-hover:border-muted-foreground"
                          }`}
                      >
                        {checked && <Check className="h-3 w-3 stroke-[3]" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="truncate block text-xs font-semibold">{doc.label}</span>
                        {isAr && doc.labelAr && (
                          <span className="block text-[10px] text-muted-foreground truncate">
                            {doc.labelAr}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Other details field if "Other" is checked */}
              {(lead.receivedDocuments || []).includes("Other") && (
                <div className="mt-3 border-t border-border/70 pt-3">
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {lang === "ar" ? "تفاصيل مستندات أخرى" : "Other Documents Details"}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      disabled={isFrozen}
                      value={otherDocsText}
                      onChange={(e) => setOtherDocsText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveOtherDocs();
                      }}
                      onBlur={handleSaveOtherDocs}
                      placeholder={lang === "ar" ? "حدد المستندات الأخرى..." : "Specify other documents..."}
                      className="h-8 flex-1 rounded-lg border border-border bg-background px-3 text-xs focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                    {otherDocsText !== (lead.receivedDocumentsOther || "") && (
                      <button
                        type="button"
                        onClick={handleSaveOtherDocs}
                        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors shadow-xs"
                      >
                        {lang === "ar" ? "حفظ" : "Save"}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <StageTransitionDialog
        open={!!transitionPayload}
        payload={transitionPayload}
        onClose={() => setTransitionPayload(null)}
      />

      {showCatalogModal && (
        <LeadCatalogModal
          leadId={leadId}
          catalogItems={catalogItems}
          isAr={lang === "ar"}
          onClose={() => setShowCatalogModal(false)}
        />
      )}
    </AppShell>
  );
}

function Section({
  title,
  icon: Icon,
  children,
  action,
}: {
  title: string;
  icon: any;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-primary" />
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
            {title}
          </h3>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function InfoRow({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon?: any;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-border last:border-0">
      <div className="flex items-center gap-1.5 w-32 shrink-0 text-[11px] font-bold uppercase tracking-wider text-muted-foreground pt-0.5">
        {Icon && <Icon className="h-3.5 w-3.5" />}
        {label}
      </div>
      <div className="flex-1 min-w-0 break-words text-sm text-foreground">{children}</div>
    </div>
  );
}
