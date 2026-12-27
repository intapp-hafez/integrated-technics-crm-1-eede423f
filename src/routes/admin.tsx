import { createFileRoute, Outlet, Link, Navigate, useRouterState } from "@tanstack/react-router";
import { useAuth, PANEL_PATH } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { ShieldAlert, Loader2 } from "lucide-react";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

const SHARED_DETAIL_PATTERNS = [
  /^\/admin\/leads\/[^/]+\/?$/,
  /^\/admin\/projects\/[^/]+\/?$/,
  /^\/admin\/activities\/[^/]+\/?$/,
];

const SHARED_LIST_REDIRECTS: Record<string, string> = {
  "/admin/leads": "leads",
  "/admin/pipeline": "pipeline",
  "/admin/projects": "projects",
  "/admin/activities": "activities",
};

const SUPERADMIN_ONLY_PREFIXES = ["/admin/settings", "/admin/security", "/admin/user-permissions"];

function AdminLayout() {
  const { loading, user, panel, isAdmin, isSuperAdmin, userPermissions } = useAuth();
  const { t, lang } = useI18n();
  const isAr = lang === "ar";
  const path = useRouterState({ select: (s) => s.location.pathname });

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!user) return <Navigate to="/" replace />;
  if (!panel) return <Navigate to="/" replace />;

  const requiresSuperAdmin = SUPERADMIN_ONLY_PREFIXES.some(
    (p) => path === p || path.startsWith(p + "/"),
  );
  if (isAdmin && requiresSuperAdmin && !isSuperAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-10 text-center shadow-[var(--shadow-soft)]">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="font-display text-xl font-bold text-foreground">
            {isAr ? "صلاحية Superadmin مطلوبة" : "Superadmin Access Required"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {isAr
              ? "صفحة الإعدادات والأمان متاحة فقط لحساب Superadmin."
              : "Settings and Security Center are restricted to the Superadmin role."}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Link
              to="/admin"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              {isAr ? "العودة للوحة الإدارة" : "Back to Admin Panel"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (isAdmin) {
    const pageKey = path === "/admin" ? "dashboard" : path.replace(/^\/admin\//, "").split("/")[0];
    if (!isSuperAdmin && pageKey && userPermissions[pageKey] && !userPermissions[pageKey].read) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-10 text-center shadow-[var(--shadow-soft)]">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h2 className="font-display text-xl font-bold text-foreground">
              {isAr ? "لا توجد صلاحية وصول" : "Access Restricted"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {isAr
                ? "تم تقييد صلاحية القراءة لهذه الصفحة لهذا الحساب."
                : "Read permission for this page has been restricted for your account."}
            </p>
            <div className="mt-5 flex justify-center">
              <Link
                to="/admin"
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                {isAr ? "العودة للوحة الإدارة" : "Back to Admin Panel"}
              </Link>
            </div>
          </div>
        </div>
      );
    }
    return <Outlet />;
  }

  // Non-admin: redirect shared list URLs (/admin/leads etc.) to their own panel,
  // and only allow shared detail pages (/admin/leads/:id, /admin/projects/:id, /admin/activities/:id)
  const cleanPath = path.replace(/\/+$/, "") || "/admin";
  const listTarget = SHARED_LIST_REDIRECTS[cleanPath];
  if (listTarget) {
    const dest =
      panel === "employee" || panel === "manager"
        ? `/${panel}/${listTarget}`
        : panel === "finance" && listTarget === "pipeline"
          ? "/finance/pipeline"
          : PANEL_PATH[panel];
    return <Navigate to={dest as any} replace />;
  }
  const allowedDetail = SHARED_DETAIL_PATTERNS.some((re) => re.test(path));
  if (allowedDetail) return <Outlet />;

  const homeLink = PANEL_PATH[panel];
  const homeLinkLabel =
    panel === "manager"
      ? t("managerPanel")
      : panel === "finance"
        ? t("financePanel")
        : t("goToEmployeePanel");
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-10 text-center shadow-[var(--shadow-soft)]">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h2 className="font-display text-xl font-bold text-foreground">
          {t("adminAccessRequired")}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("adminAccessMsg")}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Link
            to={homeLink}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {homeLinkLabel}
          </Link>
          <Link
            to="/"
            className="rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold hover:bg-accent"
          >
            {t("switchAccount")}
          </Link>
        </div>
      </div>
    </div>
  );
}
