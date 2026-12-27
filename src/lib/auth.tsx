import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";

export type Role = "superadmin" | "admin" | "manager" | "finance" | "presales" | "employee";
export type Panel = "admin" | "manager" | "finance" | "presales" | "employee";
// All roles in DB enum (including `hr`) that we surface as raw strings
export type DbRole = Role | "hr";

export const ROLE_PRIORITY: Role[] = [
  "superadmin",
  "admin",
  "manager",
  "finance",
  "presales",
  "employee",
];
export const PANEL_PATH: Record<Role, string> = {
  superadmin: "/admin",
  admin: "/admin",
  manager: "/manager",
  finance: "/finance",
  presales: "/presales",
  employee: "/employee",
};

const STORAGE_KEY = "int-crm:role";

export function getStoredRole(): Role | null {
  if (typeof window === "undefined") return null;
  const v = localStorage.getItem(STORAGE_KEY);
  return v && (ROLE_PRIORITY as string[]).includes(v) ? (v as Role) : null;
}
export function setStoredRole(r: Role | null) {
  if (typeof window === "undefined") return;
  if (r) localStorage.setItem(STORAGE_KEY, r);
  else localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new CustomEvent("int-crm:role-change", { detail: r }));
}

export interface Profile {
  id: string;
  user_id: string;
  full_name_en: string | null;
  full_name_ar: string | null;
  email: string | null;
  avatar_url: string | null;
  title_en: string | null;
  title_ar: string | null;
}

export type UserCrudMap = Record<
  string,
  { create: boolean; read: boolean; update: boolean; delete: boolean }
>;

interface AuthCtx {
  loading: boolean;
  user: User | null;
  profile: Profile | null;
  roles: Role[];
  role: Role | null;
  panel: Panel | null;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  hasFullAdminAccess: boolean;
  isManager: boolean;
  isFinance: boolean;
  isPresales: boolean;
  userPermissions: UserCrudMap;
  can: (page: string, op: "create" | "read" | "update" | "delete") => boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [userPermissions, setUserPermissions] = useState<UserCrudMap>({});
  const navigate = useNavigate();

  async function load(currentUser: User | null) {
    if (!currentUser) {
      setProfile(null);
      setRoles([]);
      setUserPermissions({});
      setStoredRole(null);
      return;
    }
    const [{ data: profileRow }, { data: roleRows }, permRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id,user_id,full_name_en,full_name_ar,email,avatar_url,title_en,title_ar,active")
        .eq("user_id", currentUser.id)
        .maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", currentUser.id),
      supabase
        .from("user_permissions" as any)
        .select("page,can_create,can_read,can_update,can_delete")
        .eq("user_id", currentUser.id),
    ]);
    if ((profileRow as { active?: boolean } | null)?.active === false) {
      await supabase.auth.signOut();
      setUser(null);
      setProfile(null);
      setRoles([]);
      setUserPermissions({});
      setStoredRole(null);
      return;
    }
    setProfile((profileRow as Profile) ?? null);
    const allRoles = (roleRows ?? []).map((r) => String(r.role).toLowerCase());
    const known = allRoles.filter((r): r is Role => (ROLE_PRIORITY as string[]).includes(r));
    const resolved: Role[] =
      known.length > 0 ? known : allRoles.length > 0 ? ["employee"] : [];
    setRoles(resolved);
    const top = ROLE_PRIORITY.find((r) => resolved.includes(r)) ?? null;
    setStoredRole(top);

    const permMap: UserCrudMap = {};
    if (!permRes.error && Array.isArray(permRes.data)) {
      for (const row of permRes.data as any[]) {
        if (row?.page) {
          permMap[row.page] = {
            create: Boolean(row.can_create),
            read: Boolean(row.can_read),
            update: Boolean(row.can_update),
            delete: Boolean(row.can_delete),
          };
        }
      }
    }
    setUserPermissions(permMap);
  }

  useEffect(() => {
    // Listener FIRST to avoid missed events
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      // Defer reload to avoid deadlocks in onAuthStateChange
      setTimeout(() => {
        load(session?.user ?? null);
      }, 0);
    });
    // Then bootstrap initial session
    supabase.auth.getSession().then(async ({ data }) => {
      setUser(data.session?.user ?? null);
      await load(data.session?.user ?? null);
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto sign-out after 60 minutes of inactivity to enforce session hygiene
  useEffect(() => {
    if (!user) return;
    const IDLE_TIMEOUT_MS = 60 * 60 * 1000;
    let lastActivity = Date.now();
    const touch = () => {
      lastActivity = Date.now();
    };
    const events: (keyof WindowEventMap)[] = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((ev) => window.addEventListener(ev, touch, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivity >= IDLE_TIMEOUT_MS) {
        supabase.auth.signOut().finally(() => {
          setStoredRole(null);
          setUser(null);
          setProfile(null);
          setRoles([]);
          navigate({ to: "/" });
        });
      }
    }, 60 * 1000);
    return () => {
      window.clearInterval(timer);
      events.forEach((ev) => window.removeEventListener(ev, touch));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const role = ROLE_PRIORITY.find((r) => roles.includes(r)) ?? null;
  const panel: Panel | null = role === "superadmin" ? "admin" : role;

  const refresh = async () => {
    await load(user);
  };

  const hasFullAdminAccess =
    role === "superadmin" ||
    (role === "admin" &&
      (Object.keys(userPermissions).length === 0 ||
        Object.values(userPermissions).every((p) => p.create && p.read && p.update && p.delete)));

  const can = (page: string, op: "create" | "read" | "update" | "delete"): boolean => {
    if (role === "superadmin") return true;
    if (page === "settings" || page === "security" || page === "user-permissions") return false;
    const override = userPermissions[page];
    if (override) return override[op];
    return role === "admin";
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setStoredRole(null);
    setUser(null);
    setProfile(null);
    setRoles([]);
    setUserPermissions({});
    navigate({ to: "/", replace: true });
  };

  return (
    <Ctx.Provider
      value={{
        loading,
        user,
        profile,
        roles,
        role,
        panel,
        isSuperAdmin: role === "superadmin",
        isAdmin: role === "admin" || role === "superadmin",
        hasFullAdminAccess,
        isManager: role === "manager",
        isFinance: role === "finance",
        isPresales: role === "presales",
        userPermissions,
        can,
        refresh,
        signOut,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}
