import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { useI18n } from "@/lib/i18n";
import { KpisWeightsSetupPanel } from "@/components/kpi-engine/KpisWeightsSetupPanel";

export const Route = createFileRoute("/admin/kpis")({
  component: KPIsSetupPage,
  head: () => ({ meta: [{ title: "KPIs Setup · INT-CRM" }] }),
});

function KPIsSetupPage() {
  const { t } = useI18n();

  const user = {
    name: "",
    role: t("admin"),
    initials: "AD",
  };

  return (
    <AppShell panel="admin" user={user} pageTitle={t("kpisSetup")}>
      <KpisWeightsSetupPanel />
    </AppShell>
  );
}
