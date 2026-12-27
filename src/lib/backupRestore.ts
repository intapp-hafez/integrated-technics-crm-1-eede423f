import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const TABLES_TO_BACKUP = [
  "activities",
  "activity_types_config",
  "admin_task_activities",
  "admin_tasks",
  "attachments",
  "attendance",
  "automation_rules",
  "catalog_categories",
  "catalog_items",
  "clients",
  "consultants",
  "crm_kpi_assignments",
  "crm_kpi_evaluation_items",
  "crm_kpi_evaluations",
  "crm_kpi_metrics",
  "crm_kpi_periods",
  "crm_kpi_review_actions",
  "departments",
  "email_delivery_logs",
  "email_jobs",
  "employee_custody",
  "history",
  "ip_blocklist",
  "ip_whitelist",
  "kpi_evaluations",
  "lead_catalog_items",
  "lead_notes",
  "leads",
  "locations",
  "messages",
  "notification_templates",
  "notifications",
  "pipeline_stages",
  "positions",
  "presales_boq_items",
  "presales_cases",
  "presales_cost_items",
  "presales_financial_offers",
  "presales_handover_records",
  "presales_offers",
  "profiles",
  "project_members",
  "project_requests",
  "projects",
  "quotation_items",
  "quotations",
  "rate_limit_counters",
  "registered_accounts",
  "role_permissions",
  "security_audit_logs",
  "security_events",
  "security_scan_runs",
  "activities_monitoring_settings",
  "smtp_settings",
  "sticky_notes",
  "sys_locations",
  "sys_nationalities",
  "system_settings",
  "user_roles",
];

const TABLES_ALLOWLIST = new Set(TABLES_TO_BACKUP);

export async function createBackup(tablesToBackup?: string[]) {
  const backupData: Record<string, any[]> = {};

  // Dynamically check existing tables via RPC if available
  let dbTables: string[] | null = null;
  try {
    const { data } = await supabase.rpc("get_all_tables" as any);
    if (data && Array.isArray(data)) {
      dbTables = data.map((d: any) => d.table_name);
    }
  } catch {
    /* RPC might not exist or fail — fall back to requested list */
  }

  const baseList = tablesToBackup ?? Array.from(new Set([...TABLES_TO_BACKUP, ...(dbTables ?? [])])).sort();
  const validTables = dbTables
    ? baseList.filter((t) => dbTables.includes(t))
    : baseList;

  let failedCount = 0;

  for (const table of validTables) {
    const { data, error } = await supabase.from(table as any).select("*");
    if (error) {
      console.warn(`[backup] Table ${table} select failed:`, error);
      // Code 42P01 indicates the table/relation does not exist
      if ((error as any).code !== "42P01") {
        toast.error(`Warning: Could not backup ${table}`);
        failedCount++;
      }
      continue;
    }
    backupData[table] = data || [];
  }

  if (Object.keys(backupData).length === 0 && failedCount > 0) {
    return null;
  }

  return backupData;
}

export async function restoreBackup(backupData: Record<string, any[]>) {
  const tables = Object.keys(backupData).filter(
    (t) => TABLES_ALLOWLIST.has(t) && Array.isArray(backupData[t]) && backupData[t].length > 0,
  );

  let successCount = 0;
  for (const table of tables) {
    const records = backupData[table];
    if (!records || records.length === 0) continue;

    const batchSize = 500;
    let tableFailed = false;
    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);
      const { error } = await supabase.from(table as any).upsert(batch);
      if (error) {
        console.error(`Failed to restore table ${table}`, error);
        toast.error(`Failed to restore ${table}: ${error.message}`);
        tableFailed = true;
        break;
      }
    }
    if (!tableFailed) {
      successCount++;
    }
  }

  toast.success(`Successfully restored ${successCount} tables`);
  return true;
}
