import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useStoreState, type HistoryEntry } from "@/lib/store";

/**
 * Returns a Map<leadId, approvedIsoDate> for all leads in the `won` stage,
 * resolving from Supabase `history` ("Approved Won" or Won stage moves)
 * merged with live store history, falling back to updatedAtIso / createdAt.
 */
export function useApprovedDates(leads: any[]) {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const { history } = useStoreState();
  const [dbWonHistory, setDbWonHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    let active = true;
    supabase
      .from("history")
      .select(
        "id, created_at, module, target_en, target_ar, target_id, action_en, action_ar, details_en, details_ar",
      )
      .or('action_en.in.("Approved Won"),action_en.ilike.%won%,details_en.ilike.%won%')
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (!active || !data) return;
        setDbWonHistory(
          data.map((h: any) => ({
            id: h.id,
            ts: h.created_at,
            module: h.module,
            actor: "",
            target: (isAr ? h.target_ar || h.target_en : h.target_en || h.target_ar) ?? "",
            targetId: h.target_id ?? undefined,
            action: h.action_en ?? (isAr ? h.action_ar : h.action_en) ?? "",
            details:
              (isAr ? h.details_ar || h.details_en : h.details_en || h.details_ar) ?? undefined,
          })),
        );
      });
    return () => {
      active = false;
    };
  }, [isAr]);

  return useMemo(() => {
    const mergedMap = new Map<string, HistoryEntry>();
    for (const h of dbWonHistory) mergedMap.set(h.id, h);
    for (const h of history) mergedMap.set(h.id, h);
    const allHistory = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime(),
    );
    const norm = (v?: string | null) => (v ?? "").trim().toLowerCase();
    const map = new Map<string, string>();

    for (const l of leads) {
      if (l.status !== "won") continue;
      const matches = (h: HistoryEntry) =>
        h.targetId
          ? h.targetId === l.id
          : [norm(l.company), norm(l.code), norm(l.id)].includes(norm(h.target));
      const match =
        allHistory.find((h) => h.action === "Approved Won" && matches(h)) ??
        allHistory.find(
          (h) =>
            h.action !== "Requested Won Approval" &&
            h.action !== "Added note" &&
            matches(h) &&
            /\bwon\b/i.test(`${h.action} ${h.details ?? ""}`),
        );
      const ts = match?.ts ?? l.updatedAtIso ?? l.createdAt;
      if (ts) map.set(l.id, ts);
    }
    return map;
  }, [leads, history, dbWonHistory]);
}
