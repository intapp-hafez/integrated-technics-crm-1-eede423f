import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Crown,
  Eye,
  Lock,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { APP_PAGES, type CrudOp } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";

interface AdminUserRow {
  user_id: string;
  email: string | null;
  full_name_en: string | null;
  full_name_ar: string | null;
  avatar_url: string | null;
  active: boolean | null;
  roles: string[];
}

interface UserPermRow {
  user_id: string;
  page: string;
  can_create: boolean;
  can_read: boolean;
  can_update: boolean;
  can_delete: boolean;
}

type PageCrudState = Record<string, { create: boolean; read: boolean; update: boolean; delete: boolean }>;

const CRUD: CrudOp[] = ["create", "read", "update", "delete"];
const MANAGEABLE_PAGES = APP_PAGES.filter((p) => p !== "settings" && p !== "security");

function buildDefaultState(readOnly = false): PageCrudState {
  const state: PageCrudState = {};
  for (const p of MANAGEABLE_PAGES) {
    state[p] = {
      create: !readOnly,
      read: true,
      update: !readOnly,
      delete: !readOnly,
    };
  }
  return state;
}

export function UserPermissionsPanel() {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const { user: currentUser, isSuperAdmin } = useAuth();
  const qc = useQueryClient();

  const [filterMode, setFilterMode] = useState<"admins" | "all">("admins");
  const [search, setSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PageCrudState>(() => buildDefaultState(false));
  const [dirty, setDirty] = useState(false);

  const usersQ = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_users_list" as any);
      if (error) throw error;
      return (data ?? []) as unknown as AdminUserRow[];
    },
  });

  const permsQ = useQuery({
    queryKey: ["user-permissions-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_permissions" as any)
        .select("user_id,page,can_create,can_read,can_update,can_delete");
      if (error) throw error;
      return (data ?? []) as unknown as UserPermRow[];
    },
  });

  const permsByUser = useMemo(() => {
    const map = new Map<string, UserPermRow[]>();
    for (const row of permsQ.data ?? []) {
      const arr = map.get(row.user_id) ?? [];
      arr.push(row);
      map.set(row.user_id, arr);
    }
    return map;
  }, [permsQ.data]);

  const filteredUsers = useMemo(() => {
    return (usersQ.data ?? []).filter((u) => {
      if (u.roles?.includes("superadmin")) return false;
      if (filterMode === "admins" && !u.roles?.includes("admin")) return false;
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return (
        (u.email ?? "").toLowerCase().includes(q) ||
        (u.full_name_en ?? "").toLowerCase().includes(q) ||
        (u.full_name_ar ?? "").includes(q)
      );
    });
  }, [usersQ.data, filterMode, search]);

  useEffect(() => {
    if (!selectedUserId && filteredUsers.length > 0) {
      setSelectedUserId(filteredUsers[0].user_id);
    }
  }, [filteredUsers, selectedUserId]);

  const selectedUser = useMemo(
    () => (usersQ.data ?? []).find((u) => u.user_id === selectedUserId) ?? null,
    [usersQ.data, selectedUserId],
  );

  useEffect(() => {
    if (!selectedUserId) return;
    const rows = permsByUser.get(selectedUserId);
    if (!rows || rows.length === 0) {
      setDraft(buildDefaultState(false));
      setDirty(false);
      return;
    }
    const next = buildDefaultState(false);
    for (const r of rows) {
      if (next[r.page]) {
        next[r.page] = {
          create: r.can_create,
          read: r.can_read,
          update: r.can_update,
          delete: r.can_delete,
        };
      }
    }
    setDraft(next);
    setDirty(false);
  }, [selectedUserId, permsByUser]);

  const saveMut = useMutation({
    mutationFn: async () => {
      if (!selectedUserId) return;
      const payload = MANAGEABLE_PAGES.map((page) => ({
        user_id: selectedUserId,
        page,
        can_create: draft[page]?.create ?? false,
        can_read: draft[page]?.read ?? true,
        can_update: draft[page]?.update ?? false,
        can_delete: draft[page]?.delete ?? false,
        updated_by: currentUser?.id ?? null,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase
        .from("user_permissions" as any)
        .upsert(payload, { onConflict: "user_id,page" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(isAr ? "تم حفظ صلاحيات المستخدم" : "User permissions saved");
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["user-permissions-all"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to save permissions"),
  });

  const resetMut = useMutation({
    mutationFn: async () => {
      if (!selectedUserId) return;
      const { error } = await supabase
        .from("user_permissions" as any)
        .delete()
        .eq("user_id", selectedUserId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(isAr ? "تمت استعادة الصلاحيات الافتراضية" : "Reset to role default");
      setDraft(buildDefaultState(false));
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["user-permissions-all"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to reset permissions"),
  });

  const opStyles: Record<CrudOp, { active: string; label: string; labelAr: string }> = {
    create: {
      active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40",
      label: "Create",
      labelAr: "إنشاء",
    },
    read: {
      active: "bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/40",
      label: "Read",
      labelAr: "قراءة",
    },
    update: {
      active: "bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/40",
      label: "Update",
      labelAr: "تعديل",
    },
    delete: {
      active: "bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/40",
      label: "Delete",
      labelAr: "حذف",
    },
  };

  if (!isSuperAdmin) return null;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: User list */}
      <div className="space-y-3 lg:col-span-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="mb-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterMode("admins")}
              className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filterMode === "admins"
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              {isAr ? "المديرون (Admins)" : "Admins Only"}
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filterMode === "all"
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              {isAr ? "كل المستخدمين" : "All Users"}
            </button>
          </div>

          <div className="relative mb-3">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isAr ? "بحث بالاسم أو البريد..." : "Search name or email..."}
              className="h-9 w-full rounded-lg border border-border bg-background ps-8 pe-3 text-xs focus:border-primary focus:outline-none"
            />
          </div>

          <div className="max-h-[480px] space-y-1.5 overflow-y-auto">
            {filteredUsers.map((u) => {
              const active = u.user_id === selectedUserId;
              const overrides = permsByUser.get(u.user_id);
              const hasOverrides = Boolean(overrides && overrides.length > 0);
              const isReadOnly =
                hasOverrides &&
                overrides!.every((r) => !r.can_create && !r.can_update && !r.can_delete);
              const displayName =
                (isAr ? u.full_name_ar || u.full_name_en : u.full_name_en || u.full_name_ar) ||
                u.email ||
                "—";
              return (
                <button
                  key={u.user_id}
                  type="button"
                  onClick={() => setSelectedUserId(u.user_id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-start transition ${
                    active
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                      : "border-transparent hover:bg-secondary/50"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-foreground">{displayName}</div>
                    <div className="truncate text-[11px] text-muted-foreground">{u.email}</div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase text-foreground">
                      {u.roles?.[0] ?? "employee"}
                    </span>
                    {hasOverrides && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isReadOnly
                            ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {isReadOnly ? (isAr ? "قراءة فقط" : "Read-Only") : isAr ? "مخصص" : "Custom"}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
            {filteredUsers.length === 0 && (
              <div className="py-8 text-center text-xs text-muted-foreground">
                {isAr ? "لا يوجد مستخدمون مطابقون" : "No matching users"}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right: Selected user's CRUD matrix */}
      <div className="lg:col-span-8">
        {selectedUser ? (
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  <span className="font-display text-sm font-bold text-foreground">
                    {selectedUser.full_name_en || selectedUser.email}
                  </span>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                    {selectedUser.roles?.[0] ?? "employee"}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground">{selectedUser.email}</div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(buildDefaultState(true));
                    setDirty(true);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {isAr ? "قراءة فقط" : "Read-Only"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(buildDefaultState(false));
                    setDirty(true);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition hover:bg-accent"
                >
                  {isAr ? "صلاحيات كاملة" : "Full Access"}
                </button>
                <button
                  type="button"
                  disabled={resetMut.isPending}
                  onClick={() => resetMut.mutate()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-muted-foreground transition hover:bg-accent hover:text-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {isAr ? "افتراضي" : "Reset"}
                </button>
                <button
                  type="button"
                  disabled={!dirty || saveMut.isPending}
                  onClick={() => saveMut.mutate()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saveMut.isPending ? (isAr ? "جاري الحفظ..." : "Saving...") : isAr ? "حفظ" : "Save"}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-3 text-start">{isAr ? "الصفحة" : "Page"}</th>
                    {CRUD.map((op) => (
                      <th key={op} className="px-3 py-3 text-center">
                        {isAr ? opStyles[op].labelAr : opStyles[op].label}
                      </th>
                    ))}
                    <th className="px-4 py-3 text-end">{isAr ? "سريع" : "Quick"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {MANAGEABLE_PAGES.map((page) => {
                    const row = draft[page] ?? {
                      create: false,
                      read: true,
                      update: false,
                      delete: false,
                    };
                    const allOn = CRUD.every((op) => row[op]);
                    return (
                      <tr key={page} className="transition-colors hover:bg-secondary/20">
                        <td className="px-4 py-2.5 font-semibold capitalize text-foreground">
                          {page}
                        </td>
                        {CRUD.map((op) => {
                          const active = row[op];
                          return (
                            <td key={op} className="px-3 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setDraft((prev) => ({
                                    ...prev,
                                    [page]: { ...row, [op]: !active },
                                  }));
                                  setDirty(true);
                                }}
                                className={`inline-flex h-7 w-16 cursor-pointer items-center justify-center rounded-lg text-[11px] font-semibold transition ${
                                  active
                                    ? opStyles[op].active
                                    : "bg-secondary/50 text-muted-foreground/60 hover:bg-secondary"
                                }`}
                              >
                                {active ? (
                                  <Check className="h-3 w-3" />
                                ) : (
                                  <X className="h-3 w-3 opacity-40" />
                                )}
                              </button>
                            </td>
                          );
                        })}
                        <td className="px-4 py-2 text-end">
                          <button
                            type="button"
                            onClick={() => {
                              const val = !allOn;
                              setDraft((prev) => ({
                                ...prev,
                                [page]: { create: val, read: val, update: val, delete: val },
                              }));
                              setDirty(true);
                            }}
                            className="rounded-md bg-secondary/70 px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-accent"
                          >
                            {allOn ? (isAr ? "إلغاء" : "Clear") : isAr ? "الكل" : "All"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {(["settings", "security"] as const).map((lockedPage) => (
                    <tr key={lockedPage} className="bg-secondary/10 opacity-70">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold capitalize text-foreground">
                            {lockedPage}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                            <Lock className="h-2.5 w-2.5" />
                            Superadmin Only
                          </span>
                        </div>
                      </td>
                      {CRUD.map((op) => (
                        <td key={op} className="px-3 py-2 text-center">
                          <span className="inline-flex h-7 w-16 items-center justify-center rounded-lg bg-secondary/40 text-muted-foreground/40">
                            <X className="h-3 w-3" />
                          </span>
                        </td>
                      ))}
                      <td className="px-4 py-2 text-end text-[11px] text-muted-foreground">
                        <Crown className="inline h-3 w-3 text-violet-500" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center text-sm text-muted-foreground">
            {isAr ? "اختر مستخدماً لتعديل صلاحياته" : "Select a user to configure permissions"}
          </div>
        )}
      </div>
    </div>
  );
}
