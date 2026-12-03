import { createFileRoute } from "@tanstack/react-router";
import { KpisManagementView } from "@/components/kpis-management/KpisManagementView";

export const Route = createFileRoute("/admin/kpis-management")({
  component: AdminKPIsManagementPage,
  head: () => ({ meta: [{ title: "KPIs Management · INT-CRM" }] }),
});

function AdminKPIsManagementPage() {
  return <KpisManagementView mode="admin" />;
}
