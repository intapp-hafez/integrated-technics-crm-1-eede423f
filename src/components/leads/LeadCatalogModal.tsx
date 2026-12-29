import { useMemo, useState } from "react";
import { Loader2, X, Search, Check, Mail, Plus, Layers } from "lucide-react";
import { toast } from "sonner";
import { sbAddLeadCatalogItem } from "@/lib/supabaseWrites";
import { useStoreState, type CatalogItem } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LeadCatalogModal({
  leadId,
  catalogItems,
  isAr,
  onClose,
}: {
  leadId: string;
  catalogItems: CatalogItem[];
  isAr: boolean;
  onClose: () => void;
}) {
  const { catalogCategories = [], leads = [], leadCatalogItems = [] } = useStoreState();
  const { user } = useAuth();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selectedItems, setSelectedItems] = useState<Record<string, number>>({});
  const [ccInput, setCcInput] = useState("");
  const [ccEmails, setCcEmails] = useState<string[]>([]);
  const [sendNotification, setSendNotification] = useState(true);
  const [saving, setSaving] = useState(false);

  const lead = useMemo(() => leads.find((l) => l.id === leadId), [leads, leadId]);
  const existingItemIds = useMemo(
    () => new Set(leadCatalogItems.filter((lci) => lci.leadId === leadId).map((lci) => lci.catalogItemId)),
    [leadCatalogItems, leadId],
  );

  // Map category name (lowercased) -> managers { name, email }[]
  const managersByCategory = useMemo(() => {
    const map = new Map<string, { name: string; email: string }[]>();
    for (const cat of catalogCategories) {
      if (cat.name) {
        map.set(
          cat.name.trim().toLowerCase(),
          (cat.managers ?? []).filter((m) => m.email?.trim()),
        );
      }
    }
    return map;
  }, [catalogCategories]);

  // Map category name (lowercased) -> sibling items
  const itemsByCategory = useMemo(() => {
    const map = new Map<string, CatalogItem[]>();
    for (const item of catalogItems) {
      const key = (item.category || "").trim().toLowerCase();
      if (!key) continue;
      const arr = map.get(key) ?? [];
      arr.push(item);
      map.set(key, arr);
    }
    return map;
  }, [catalogItems]);

  const filtered = catalogItems.filter((c) => {
    const q = search.toLowerCase();
    const catManagers = managersByCategory.get((c.category || "").trim().toLowerCase()) ?? [];
    const matchesSearch =
      c.name.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      catManagers.some(
        (m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q),
      );
    const matchesType = typeFilter === "all" || c.type === typeFilter;
    return matchesSearch && matchesType;
  });

  // Collect all unique manager emails for currently selected items
  const selectedManagerEmails = useMemo(() => {
    const seen = new Set<string>();
    const list: { name: string; email: string; category: string }[] = [];
    for (const id of Object.keys(selectedItems)) {
      const item = catalogItems.find((c) => c.id === id);
      if (!item) continue;
      const mgrs = managersByCategory.get((item.category || "").trim().toLowerCase()) ?? [];
      for (const m of mgrs) {
        const em = m.email.trim().toLowerCase();
        if (em && !seen.has(em)) {
          seen.add(em);
          list.push({ name: m.name, email: m.email.trim(), category: item.category });
        }
      }
    }
    return list;
  }, [selectedItems, catalogItems, managersByCategory]);

  // Collect related items in the same categories as selected items (excluding already selected)
  const relatedItems = useMemo(() => {
    const selectedIds = new Set(Object.keys(selectedItems));
    const seen = new Set<string>();
    const rel: CatalogItem[] = [];
    for (const id of selectedIds) {
      const item = catalogItems.find((c) => c.id === id);
      if (!item) continue;
      const siblings = itemsByCategory.get((item.category || "").trim().toLowerCase()) ?? [];
      for (const s of siblings) {
        if (!selectedIds.has(s.id) && !seen.has(s.id)) {
          seen.add(s.id);
          rel.push(s);
        }
      }
    }
    return rel;
  }, [selectedItems, catalogItems, itemsByCategory]);

  const toggleItem = (item: CatalogItem) => {
    setSelectedItems((prev) => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        next[item.id] = 1;
      }
      return next;
    });
  };

  const updateQuantity = (item: CatalogItem, qty: number) => {
    if (qty < 1) return;
    setSelectedItems((prev) => ({ ...prev, [item.id]: qty }));
  };

  const addCcEmail = () => {
    const candidates = ccInput
      .split(/[,\s;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (candidates.length === 0) return;

    const invalid = candidates.filter((e) => !EMAIL_RE.test(e));
    if (invalid.length > 0) {
      toast.error(
        isAr ? `بريد غير صالح: ${invalid[0]}` : `Invalid email address: ${invalid[0]}`,
      );
      return;
    }

    setCcEmails((prev) => Array.from(new Set([...prev, ...candidates])));
    setCcInput("");
  };

  const removeCcEmail = (email: string) => {
    setCcEmails((prev) => prev.filter((e) => e !== email));
  };

  const handleConfirm = async () => {
    const keys = Object.keys(selectedItems);
    if (keys.length === 0) return onClose();

    setSaving(true);
    try {
      for (const id of keys) {
        await sbAddLeadCatalogItem({
          leadId,
          catalogItemId: id,
          quantity: selectedItems[id],
        });
      }

      const allRecipients = Array.from(
        new Set([
          ...selectedManagerEmails.map((m) => m.email.toLowerCase()),
          ...ccEmails.map((e) => e.toLowerCase()),
        ]),
      );

      if (sendNotification && allRecipients.length > 0) {
        const esc = (v: string) =>
          v
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");

        const leadTitle = lead?.code || lead?.company || leadId;
        const accountName = lead?.company || "—";
        const leadOwner = lead?.owner || "—";
        const assignedBy = user?.user_metadata?.full_name || user?.email || "INT-CRM";
        const assignedAt = new Date().toLocaleString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });

        const systemRowsHtml = keys
          .map((id, idx) => {
            const it = catalogItems.find((c) => c.id === id);
            const name = it?.name || id;
            const category = it?.category || "—";
            const type = it?.type || "—";
            const qty = selectedItems[id];
            const mgrs = (managersByCategory.get(category.trim().toLowerCase()) ?? [])
              .map((m) => (m.name ? `${m.name} (${m.email})` : m.email))
              .join(", ");
            const bg = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
            return `
              <tr style="background-color:${bg};">
                <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;font-size:13px;">${esc(name)}</td>
                <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:12px;">${esc(category)}</td>
                <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:12px;text-transform:capitalize;">${esc(type)}</td>
                <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;text-align:center;">
                  <span style="display:inline-block;background-color:#fff7ed;color:#ea580c;border:1px solid #fed7aa;border-radius:999px;padding:2px 10px;font-weight:700;font-size:12px;">×${qty}</span>
                </td>
                <td style="padding:12px 14px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:12px;">${mgrs ? esc(mgrs) : "—"}</td>
              </tr>`;
          })
          .join("");

        const ccHtml =
          ccEmails.length > 0
            ? `<div style="margin-top:18px;padding:12px 16px;background-color:#fffbeb;border:1px solid #fde68a;border-radius:10px;">
                <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#92400e;margin-bottom:6px;">CC Recipients</div>
                <div>
                  ${ccEmails
                    .map(
                      (em) =>
                        `<span style="display:inline-block;margin:2px 6px 2px 0;padding:3px 10px;background-color:#ffffff;border:1px solid #fcd34d;border-radius:999px;font-size:12px;color:#78350f;font-weight:600;">${esc(em)}</span>`,
                    )
                    .join("")}
                </div>
              </div>`
            : "";

        const subject = `Systems Assigned · ${leadTitle} (${keys.length})`;
        const body = `
          <div style="margin:0;padding:28px 16px;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:640px;margin:0 auto;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
              <tr>
                <td style="height:5px;background:linear-gradient(90deg,#f97316,#ea580c);"></td>
              </tr>
              <tr>
                <td style="padding:24px 28px 18px;border-bottom:1px solid #e2e8f0;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                    <tr>
                      <td>
                        <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#ea580c;">INT-CRM · SYSTEMS ASSIGNMENT</div>
                        <h1 style="margin:6px 0 0;font-size:20px;font-weight:800;color:#0f172a;">${esc(leadTitle)}</h1>
                      </td>
                      <td style="text-align:right;vertical-align:top;">
                        <span style="display:inline-block;background-color:#fff7ed;color:#c2410c;border:1px solid #fdba74;border-radius:999px;padding:4px 12px;font-size:11px;font-weight:700;">${keys.length} System${keys.length > 1 ? "s" : ""} Added</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:20px 28px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:20px;">
                    <tr>
                      <td style="padding:12px 16px;width:50%;border-bottom:1px solid #e2e8f0;">
                        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b;letter-spacing:0.5px;">Account</div>
                        <div style="margin-top:3px;font-size:13px;font-weight:600;color:#0f172a;">${esc(accountName)}</div>
                      </td>
                      <td style="padding:12px 16px;width:50%;border-bottom:1px solid #e2e8f0;">
                        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b;letter-spacing:0.5px;">Lead Owner</div>
                        <div style="margin-top:3px;font-size:13px;font-weight:600;color:#0f172a;">${esc(leadOwner)}</div>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding:12px 16px;width:50%;">
                        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b;letter-spacing:0.5px;">Assigned By</div>
                        <div style="margin-top:3px;font-size:13px;font-weight:600;color:#0f172a;">${esc(assignedBy)}</div>
                      </td>
                      <td style="padding:12px 16px;width:50%;">
                        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b;letter-spacing:0.5px;">Date &amp; Time</div>
                        <div style="margin-top:3px;font-size:13px;font-weight:600;color:#0f172a;">${esc(assignedAt)}</div>
                      </td>
                    </tr>
                  </table>

                  <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#475569;margin-bottom:10px;">Assigned Systems &amp; Services</div>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;border-collapse:separate;">
                    <thead>
                      <tr style="background-color:#f1f5f9;">
                        <th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;color:#475569;border-bottom:1px solid #e2e8f0;">System</th>
                        <th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;color:#475569;border-bottom:1px solid #e2e8f0;">Category</th>
                        <th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;color:#475569;border-bottom:1px solid #e2e8f0;">Type</th>
                        <th style="padding:10px 14px;text-align:center;font-size:11px;font-weight:700;text-transform:uppercase;color:#475569;border-bottom:1px solid #e2e8f0;">Qty</th>
                        <th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:700;text-transform:uppercase;color:#475569;border-bottom:1px solid #e2e8f0;">Manager</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${systemRowsHtml}
                    </tbody>
                  </table>
                  ${ccHtml}
                </td>
              </tr>
              <tr>
                <td style="padding:14px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;font-size:11px;color:#64748b;">
                  Automated notification from <strong style="color:#0f172a;">INT-CRM</strong> · Integrated Technics
                </td>
              </tr>
            </table>
          </div>`;

        const { error: mailErr } = await supabase.from("email_jobs").insert({
          recipients: allRecipients,
          subject,
          body,
          status: "queued",
          created_by: user?.id ?? null,
        } as any);
        if (mailErr) {
          console.warn("[LeadCatalogModal] email_jobs insert failed:", mailErr);
        } else {
          supabase.functions.invoke("email-dispatch", { body: {} }).catch(() => {});
        }
      }

      toast.success(isAr ? "تمت الإضافة بنجاح" : "Systems added successfully");
      onClose();
    } catch (e: any) {
      toast.error(e.message || "Error saving items");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <div className="w-[95vw] max-w-5xl rounded-xl border border-border bg-card shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-border p-4">
          <h3 className="font-semibold text-foreground">
            {isAr ? "إضافة أنظمة / خدمات" : "Add Systems"}
          </h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 border-b border-border flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder={
                isAr
                  ? "ابحث بالاسم أو التصنيف أو البريد..."
                  : "Search by name, category, or email..."
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-secondary/50 border border-border rounded-lg text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-32 bg-secondary/50 border border-border rounded-lg text-sm focus:outline-none focus:border-primary px-3 py-2"
          >
            <option value="all">{isAr ? "الكل" : "All"}</option>
            <option value="item">{isAr ? "منتجات" : "Items"}</option>
            <option value="service">{isAr ? "خدمات" : "Services"}</option>
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="text-center text-sm text-muted-foreground py-8">
              {isAr ? "لا توجد نتائج" : "No items found"}
            </div>
          ) : (
            <div className="grid gap-2.5">
              {filtered.map((item) => {
                const isSelected = !!selectedItems[item.id];
                const alreadyOnLead = existingItemIds.has(item.id);
                const catKey = (item.category || "").trim().toLowerCase();
                const catManagers = managersByCategory.get(catKey) ?? [];
                const siblings = (itemsByCategory.get(catKey) ?? []).filter(
                  (s) => s.id !== item.id,
                );
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col gap-2 p-3 rounded-xl border transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/5"
                        : "border-border bg-card hover:border-primary/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div
                        className="flex-1 flex items-center gap-3 cursor-pointer"
                        onClick={() => toggleItem(item)}
                      >
                        <div
                          className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? "bg-primary border-primary text-primary-foreground"
                              : "border-muted-foreground/30"
                          }`}
                        >
                          {isSelected && <Check className="h-3.5 w-3.5" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground text-sm">{item.name}</span>
                            {alreadyOnLead && (
                              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                {isAr ? "مضاف" : "Added"}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {item.category} • {item.type}
                          </div>
                        </div>
                      </div>
                      {isSelected && (
                        <div className="flex items-center gap-2">
                          <label className="text-xs text-muted-foreground">
                            {isAr ? "الكمية:" : "Qty:"}
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={selectedItems[item.id]}
                            onChange={(e) => updateQuantity(item, parseInt(e.target.value) || 1)}
                            className="w-16 rounded border border-border bg-background px-2 py-1 text-sm outline-none focus:border-primary"
                          />
                        </div>
                      )}
                    </div>

                    {/* Related items & category manager emails */}
                    {(catManagers.length > 0 || siblings.length > 0) && (
                      <div className="ps-8 flex flex-col gap-1.5 text-[11px]">
                        {catManagers.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
                              <Mail className="h-3 w-3 text-primary" />
                              {isAr ? "البريد المرتبط:" : "Emails:"}
                            </span>
                            {catManagers.map((m, idx) => (
                              <span
                                key={`${m.email}-${idx}`}
                                className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                              >
                                {m.name ? `${m.name} (${m.email})` : m.email}
                              </span>
                            ))}
                          </div>
                        )}
                        {siblings.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
                              <Layers className="h-3 w-3 text-amber-600" />
                              {isAr ? "عناصر مرتبطة:" : "Related items:"}
                            </span>
                            {siblings.slice(0, 4).map((sib) => (
                              <button
                                key={sib.id}
                                type="button"
                                onClick={() => toggleItem(sib)}
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition ${
                                  selectedItems[sib.id]
                                    ? "bg-primary/15 text-primary ring-1 ring-primary/40"
                                    : "bg-secondary text-muted-foreground hover:text-foreground"
                                }`}
                                title={isAr ? "انقر للتحديد" : "Click to select"}
                              >
                                {sib.name}
                              </button>
                            ))}
                            {siblings.length > 4 && (
                              <span className="text-[10px] text-muted-foreground">
                                +{siblings.length - 4}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* CC Emails & Selected Summary */}
        <div className="border-t border-border bg-secondary/20 px-4 py-3 space-y-2.5">
          {relatedItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold text-muted-foreground">
                {isAr ? "مقترحات مرتبطة:" : "Suggested related:"}
              </span>
              {relatedItems.slice(0, 5).map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => toggleItem(rel)}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-[10px] font-semibold text-foreground transition hover:border-primary hover:text-primary"
                >
                  <Plus className="h-2.5 w-2.5" />
                  {rel.name}
                </button>
              ))}
            </div>
          )}

          {/* Sleek Email Notification & CC Card */}
          <div className="rounded-xl border border-border bg-card p-3 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Mail className="h-3.5 w-3.5" />
                </span>
                <span className="text-xs font-bold text-foreground">
                  {isAr ? "إشعار البريد الإلكتروني و CC" : "Email Notification & CC"}
                </span>
                {(selectedManagerEmails.length > 0 || ccEmails.length > 0) && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                    {selectedManagerEmails.length + ccEmails.length}
                  </span>
                )}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={sendNotification}
                onClick={() => setSendNotification((v) => !v)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer"
              >
                <span className="text-[11px] text-muted-foreground">
                  {isAr ? "إرسال إشعار" : "Notify by email"}
                </span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    sendNotification ? "bg-primary" : "bg-muted-foreground/30"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      sendNotification ? "translate-x-4.5 rtl:-translate-x-4.5" : "translate-x-1 rtl:-translate-x-1"
                    }`}
                  />
                </span>
              </button>
            </div>

            {selectedManagerEmails.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {isAr ? "تلقائي:" : "To:"}
                </span>
                {selectedManagerEmails.map((m) => (
                  <span
                    key={m.email}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                  >
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-sky-500/20 text-[9px] font-bold uppercase">
                      {(m.name || m.email)[0]}
                    </span>
                    {m.email}
                  </span>
                ))}
              </div>
            )}

            {/* Unified CC Tag Input Box */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground me-0.5">
                CC:
              </span>
              {ccEmails.map((em) => (
                <span
                  key={em}
                  className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-800 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-300"
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-orange-500/20 text-[9px] font-bold uppercase">
                    {em[0]}
                  </span>
                  {em}
                  <button
                    type="button"
                    onClick={() => removeCcEmail(em)}
                    className="rounded-full p-0.5 text-orange-600/70 transition hover:bg-orange-500/20 hover:text-orange-900"
                    aria-label={`Remove ${em}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                type="email"
                value={ccInput}
                onChange={(e) => setCcInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addCcEmail();
                  } else if (e.key === "Backspace" && !ccInput && ccEmails.length > 0) {
                    setCcEmails((prev) => prev.slice(0, -1));
                  }
                }}
                placeholder={
                  isAr
                    ? "اكتب البريد واضغط Enter..."
                    : "Type email and press Enter..."
                }
                className="min-w-[180px] flex-1 bg-transparent py-0.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              {ccInput.trim() && (
                <button
                  type="button"
                  onClick={addCcEmail}
                  className="inline-flex h-6 items-center gap-1 rounded-md bg-primary/10 px-2 text-[11px] font-semibold text-primary transition hover:bg-primary/20"
                >
                  <Plus className="h-3 w-3" />
                  {isAr ? "إضافة" : "Add"}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-border p-4 flex justify-end gap-3 bg-card/50">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
          >
            {isAr ? "إلغاء" : "Cancel"}
          </button>
          <button
            onClick={handleConfirm}
            disabled={saving || Object.keys(selectedItems).length === 0}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 inline-flex items-center gap-2 transition-colors"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isAr ? "تأكيد الإضافة" : "Confirm Addition"}
          </button>
        </div>
      </div>
    </div>
  );
}
