import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { UserPermissionsPanel } from "@/components/admin/settings/UserPermissionsPanel";

export const Route = createFileRoute("/admin/user-permissions")({
  component: UserPermissionsPage,
  head: () => ({ meta: [{ title: "Admin User Permissions · INT-CRM" }] }),
});

function UserPermissionsPage() {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const { isSuperAdmin } = useAuth();
  if (!isSuperAdmin) return null;

  return (
    <AppShell
      panel="admin"
      user={{ name: "", role: "superadmin", initials: "SA" }}
      pageTitle={isAr ? "صلاحيات المستخدمين والمديرين" : "Admin & User Permissions"}
    >
      <UserPermissionsPanel />
    </AppShell>
  );
}
