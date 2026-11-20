import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { AdvancedReportsView } from "@/components/advanced-reports/AdvancedReportsView";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/admin/advanced-reports")({
  component: AdminAdvancedReportsPage,
  head: () => ({ meta: [{ title: "Advanced Reports & BI · Admin · INT-CRM" }] }),
});

function AdminAdvancedReportsPage() {
  const { t } = useI18n();

  return (
    <AppShell
      panel="admin"
      user={{
        name: "",
        role: t("admin"),
        initials: "HR",
        photo: "https://cdn.pixabay.com/photo/2022/03/11/06/14/indian-man-7061278_1280.jpg",
      }}
      pageTitle={t("advancedReports" as any) || "Advanced Reports"}
    >
      <AdvancedReportsView panel="admin" />
    </AppShell>
  );
}
