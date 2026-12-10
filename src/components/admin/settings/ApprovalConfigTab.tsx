import { useEffect, useMemo, useState } from "react";
import { Check, ShieldCheck, UserCheck, Users, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { actions, useStoreState } from "@/lib/store";
import { Header } from "./shared";

export function ApprovalConfigTab() {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const { user, profile } = useAuth();
  const { users, settings } = useStoreState();

  const savedIds = settings.leadApprovalConfig?.authorizedAdminIds ?? [];
  const [selectedIds, setSelectedIds] = useState<string[]>(savedIds);
  const [pickerValue, setPickerValue] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSelectedIds(settings.leadApprovalConfig?.authorizedAdminIds ?? []);
  }, [settings.leadApprovalConfig]);

  const adminUsers = useMemo(() => {
    return users
      .filter((u: any) => {
        const roles: string[] = Array.isArray(u.roles) ? u.roles : u.role ? [u.role] : [];
        return roles.includes("admin");
      })
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [users]);

  const availableAdmins = useMemo(
    () => adminUsers.filter((u) => !selectedIds.includes(u.id)),
    [adminUsers, selectedIds],
  );

  const selectedAdmins = useMemo(
    () =>
      selectedIds.map((id) => {
        const found = adminUsers.find((u) => u.id === id) ?? users.find((u) => u.id === id);
        return {
          id,
          name: found?.name || id,
          email: found?.email || "",
        };
      }),
    [selectedIds, adminUsers, users],
  );

  const dirty =
    selectedIds.length !== savedIds.length ||
    selectedIds.some((id, idx) => id !== savedIds[idx]);

  const handleAddAdmin = (adminId: string) => {
    if (!adminId || selectedIds.includes(adminId)) return;
    setSelectedIds((prev) => [...prev, adminId]);
    setPickerValue("");
  };

  const handleRemoveAdmin = (adminId: string) => {
    setSelectedIds((prev) => prev.filter((id) => id !== adminId));
  };

  const handleSave = async () => {
    setSaving(true);
    const actor = profile?.full_name_en || user?.email || "Admin";
    const ok = await actions.setLeadApprovalConfig(selectedIds, actor);
    setSaving(false);
    if (ok) {
      toast.success(
        isAr
          ? "تم حفظ صلاحيات اعتماد الفرص في قاعدة البيانات بنجاح"
          : "Lead approval configuration saved to database",
      );
    }
  };

  const handleResetAll = () => {
    setSelectedIds([]);
  };

  return (
    <section>
      <Header
        title={isAr ? "إعدادات الموافقات على الفرص" : "Approval Configuration"}
        hint={
          isAr
            ? "حدد المسؤولين (Admins) المصرح لهم باعتماد طلبات الفوز بالفرص. إذا لم يتم تحديد أي مسؤول، يُسمح لجميع المسؤولين بالاعتماد."
            : "Select which Admins have authority to approve Won lead requests. When none are selected, all Admins can approve."
        }
      />

      <div className="space-y-5">
        {/* Dropdown Selector */}
        <div className="rounded-xl border border-border bg-background p-4">
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {isAr ? "إضافة مسؤول مصرح له بالاعتماد" : "Grant Lead Approval Authority"}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={pickerValue}
              onChange={(e) => {
                const v = e.target.value;
                setPickerValue(v);
                if (v) handleAddAdmin(v);
              }}
              className="h-10 flex-1 rounded-lg border border-border bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">
                {availableAdmins.length > 0
                  ? isAr
                    ? "— اختر مسؤولاً من القائمة —"
                    : "— Select an Admin from the list —"
                  : isAr
                    ? "تمت إضافة جميع المسؤولين المتاحين"
                    : "All available Admins are already selected"}
              </option>
              {availableAdmins.map((admin) => (
                <option key={admin.id} value={admin.id}>
                  {admin.name}
                  {admin.email ? ` (${admin.email})` : ""}
                </option>
              ))}
            </select>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
              >
                <Users className="h-3.5 w-3.5" />
                {isAr ? "السماح لجميع المسؤولين" : "Allow All Admins"}
              </button>
            )}
          </div>
        </div>

        {/* Current Authorized Approvers */}
        <div className="rounded-xl border border-border bg-background p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>
                {isAr ? "المسؤولون المصرح لهم باعتماد الفرص" : "Authorized Lead Approvers"}
              </span>
            </div>
            <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
              {selectedAdmins.length === 0
                ? isAr
                  ? "جميع المسؤولين (افتراضي)"
                  : "All Admins (Default)"
                : isAr
                  ? `${selectedAdmins.length} محدد`
                  : `${selectedAdmins.length} selected`}
            </span>
          </div>

          {selectedAdmins.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-muted/20 p-5 text-center text-sm text-muted-foreground">
              {isAr
                ? "لم يتم تقييد الصلاحية — يمكن لجميع المسؤولين (Admins) اعتماد طلبات الفرص حالياً."
                : "No restriction set — all Admins currently have authority to approve leads."}
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {selectedAdmins.map((admin) => (
                <div
                  key={admin.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
                      <UserCheck className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-foreground">
                        {admin.name}
                      </div>
                      {admin.email && (
                        <div className="truncate text-xs text-muted-foreground">{admin.email}</div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAdmin(admin.id)}
                    className="rounded-md p-1 text-muted-foreground hover:bg-rose-50 hover:text-rose-600 transition-colors"
                    aria-label={`Remove ${admin.name}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Save Bar */}
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={handleSave}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              dirty && !saving
                ? "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            }`}
          >
            <Check className="h-4 w-4" />
            {saving ? (isAr ? "جاري الحفظ..." : "Saving...") : isAr ? "حفظ الإعدادات" : "Save Configuration"}
          </button>
        </div>
      </div>
    </section>
  );
}
