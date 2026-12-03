import { createFileRoute } from "@tanstack/react-router";
import { KpisManagementView } from "@/components/kpis-management/KpisManagementView";

export const Route = createFileRoute("/manager/kpis-management")({
  component: ManagerKPIsManagementPage,
  head: () => ({ meta: [{ title: "KPIs Management · INT-CRM" }] }),
});

function ManagerKPIsManagementPage() {
  return <KpisManagementView mode="manager" />;
}
