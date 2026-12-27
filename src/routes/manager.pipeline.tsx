import { formatDate } from "@/lib/utils";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { useI18n } from "@/lib/i18n";
import { fmtMoney } from "@/lib/mock-data";
import { useStoreState, getProbabilityForStatus, getLeadProbability, type LeadStatus } from "@/lib/store";
import { useApprovedDates } from "@/lib/useApprovedDates";
import { useRole } from "@/lib/role";
import { useMyTeam } from "@/lib/useMyTeam";
import { MultiSelect } from "@/components/pipeline/PipelineFilters";
import { GripVertical, ExternalLink, ChevronLeft, ChevronRight, LayoutGrid, Table as TableIcon, DollarSign, Briefcase, CheckCircle2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  StageTransitionDialog,
  type StageTransitionPayload,
} from "@/components/pipeline/StageTransitionDialog";

export const Route = createFileRoute("/manager/pipeline")({
  component: PipelinePage,
  head: () => ({ meta: [{ title: "Pipeline · INT-CRM" }] }),
});

function PipelinePage() {
  const { t, lang } = useI18n();
  const isAr = lang === "ar";
  const { leads, settings } = useStoreState();
  const approvedDateByLeadId = useApprovedDates(leads);
  const { teamNames } = useMyTeam();
  const navigate = useNavigate();
  const { role } = useRole();
  const panel = role;
  const user = {
    name: "",
    role: t(role as any),
    initials: "HR",
    photo: "https://cdn.pixabay.com/photo/2022/03/11/06/14/indian-man-7061278_1280.jpg",
  };
  const [view, setView] = useState<"board" | "table">("board");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<LeadStatus | null>(null);
  const [activeStage, setActiveStage] = useState<string | null>(null);
  const [employeeFilter, setEmployeeFilter] = useState<string[]>([]);
  const [stageFilter, setStageFilter] = useState<string[]>([]);
  const [stagePages, setStagePages] = useState<Record<string, number>>({});
  const STAGE_PAGE_SIZE = 10;
  const [pending, setPending] = useState<StageTransitionPayload | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollBy = (dir: 1 | -1) =>
    scrollRef.current?.scrollBy({ left: dir * 320, behavior: "smooth" });

  const allStages = settings.stages.filter((s) => s.key !== "archived");
  const stages =
    stageFilter.length === 0 ? allStages : allStages.filter((s) => stageFilter.includes(s.key));

  // Manager only sees team leads (must have an owner in the team)
  const teamLeads = leads.filter((l) => l.owner && teamNames.has(l.owner));

  const employeeOptions = Array.from(teamNames)
    .sort((a, b) => a.localeCompare(b))
    .map((n) => ({ value: n, label: n }));
  const stageOptions = allStages.map((s) => ({
    value: s.key,
    label: (t(s.key as any) as string) ?? s.label,
  }));

  const visibleLeads =
    employeeFilter.length === 0
      ? teamLeads
      : teamLeads.filter((l) => employeeFilter.includes(l.owner));

  const isEmployeeFiltered = employeeFilter.length > 0;
  const employeeActiveLeads = isEmployeeFiltered
    ? teamLeads.filter((l) => {
        if (!employeeFilter.includes(l.owner)) return false;
        const st = (l.status || "").toLowerCase().trim();
        const stage = ((l as any).stage || "").toLowerCase().trim();
        return (
          st !== "won" &&
          st !== "lost" &&
          st !== "archived" &&
          stage !== "won" &&
          stage !== "lost" &&
          stage !== "archived"
        );
      })
    : [];
  const employeeTotalValueAllStages = employeeActiveLeads.reduce(
    (sum, l) => sum + (Number(l.value) || 0),
    0,
  );
  const employeeTotalCount = employeeActiveLeads.length;

  return (
    <AppShell panel={panel} user={user} pageTitle={t("pipeline")}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {isEmployeeFiltered && (
            <div className="inline-flex items-center gap-2.5 rounded-xl border-2 border-primary/40 bg-primary/15 dark:bg-primary/25 px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-sm ring-1 ring-primary/20">
              <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              <span className="flex items-center gap-1.5">
                <span className="font-bold text-foreground">
                  {(t("sumOfActiveStages" as any) as string) || (t("sumOfAllStages" as any) as string) || "Active Pipeline Sum"}:
                </span>
                <span className="font-mono text-base font-black text-primary tracking-tight">
                  {fmtMoney(employeeTotalValueAllStages)}
                </span>
              </span>
              <span className="rounded-md border border-primary/30 bg-primary/25 dark:bg-primary/35 px-2.5 py-0.5 text-xs font-extrabold text-primary shadow-2xs">
                {employeeTotalCount}{" "}
                {(t("deals" as any) as string) || (t("leads" as any) as string) || "Deals"}
              </span>
            </div>
          )}
          {view === "board" && (
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <GripVertical className="h-3.5 w-3.5" />
              {t("dragCardHint")}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setView("board")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${view === "board" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              title={(t("board" as any) as string) || "Board"}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{(t("board" as any) as string) || "Board"}</span>
            </button>
            <button
              type="button"
              onClick={() => setView("table")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${view === "table" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              title={(t("table" as any) as string) || "Table"}
            >
              <TableIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{(t("table" as any) as string) || "Table"}</span>
            </button>
          </div>
          <MultiSelect
            label={(t("employee") as string) ?? "Employee"}
            options={employeeOptions}
            selected={employeeFilter}
            onChange={setEmployeeFilter}
          />
          <MultiSelect
            label={(t("stage") as string) ?? "Stage"}
            options={stageOptions}
            selected={stageFilter}
            onChange={setStageFilter}
          />
          {view === "board" && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                onClick={() => scrollBy(-1)}
                aria-label="Scroll stages left"
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => scrollBy(1)}
                aria-label="Scroll stages right"
              >
                <ChevronRight />
              </Button>
            </div>
          )}
        </div>
      </div>

      {view === "table" ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-soft)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-sm">
              <thead className="bg-secondary/60">
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-3 text-start">{(t("lead" as any) as string) || "Lead"}</th>
                  <th className="px-4 py-3 text-start">{(t("contact" as any) as string) || "Contact"}</th>
                  <th className="px-4 py-3 text-start">{t("owner") || "Owner"}</th>
                  <th className="px-4 py-3 text-start">{t("stage") || "Stage"}</th>
                  <th className="px-4 py-3 text-start">{t("value") || "Value"}</th>
                  <th className="px-4 py-3 text-start">{t("probability") || "Probability"}</th>
                  <th className="px-4 py-3 text-start">{(t("expectedClose" as any) as string) || "Expected Close"}</th>
                  <th className="px-4 py-3 text-end">{(t("actions" as any) as string) || "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {stages.flatMap((stage) =>
                  visibleLeads
                    .filter((l) => l.status === stage.key)
                    .map((l) => {
                      const prob = getLeadProbability(l);
                      return (
                        <tr
                          key={l.id}
                          onClick={() =>
                            navigate({ to: "/manager/leads/$leadId", params: { leadId: l.id } })
                          }
                          className="cursor-pointer hover:bg-primary/5 transition-colors"
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold text-foreground hover:text-primary">
                              {l.code || l.company}
                            </div>
                            <div className="text-xs text-muted-foreground">{l.company}</div>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground text-xs">
                            <div>{l.contact || "—"}</div>
                            {l.phone && <div className="text-[11px] opacity-75">{l.phone}</div>}
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-foreground">
                              {l.owner || "Unassigned"}
                            </span>
                          </td>
                          <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                            <span
                              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                              style={{
                                backgroundColor: `${stage.color}20`,
                                color: stage.color,
                                border: `1px solid ${stage.color}40`,
                              }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: stage.color }}
                              />
                              {t(stage.key as any) ?? stage.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-primary text-xs">
                            {fmtMoney(l.value)}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                              <span
                                className={`h-2 w-2 rounded-full ${prob >= 70 ? "bg-emerald-500" : prob >= 40 ? "bg-amber-500" : "bg-rose-500"}`}
                              />
                              {prob}%
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                            {l.expectedCloseDate ? formatDate(l.expectedCloseDate) : "—"}
                          </td>
                          <td className="px-4 py-3 text-end" onClick={(e) => e.stopPropagation()}>
                            <Link
                              to="/manager/leads/$leadId"
                              params={{ leadId: l.id }}
                              className="inline-flex items-center gap-1 rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-primary transition"
                              title={t("openLead") || "Open Lead"}
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Link>
                          </td>
                        </tr>
                      );
                    }),
                )}
                {visibleLeads.filter((l) => stages.some((s) => s.key === l.status)).length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-sm text-muted-foreground">
                      {t("noLeadsYet") || "No leads to show"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div ref={scrollRef} className="flex gap-4 overflow-x-auto pb-2 scroll-smooth">
          {stages.map((stage) => {
            const stageLeads = visibleLeads.filter((l) => l.status === stage.key);
            const totalValue = stageLeads.reduce((sum, l) => sum + l.value, 0);
            const isOver = overStage === stage.key;
            const isActive = activeStage === stage.key;
            return (
              <div
                key={stage.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOverStage(stage.key as LeadStatus);
                }}
                onDragLeave={() => setOverStage((s) => (s === stage.key ? null : s))}
                onDrop={(e) => {
                  e.preventDefault();
                  const lid = e.dataTransfer.getData("text/lead-id") || dragId;
                  if (lid) {
                    const lead = teamLeads.find((l) => l.id === lid);
                    if (lead && lead.status !== stage.key) {
                      setPending({
                        lead,
                        toStage: stage.key as LeadStatus,
                        toLabel: (t(stage.key as any) as string) ?? stage.label,
                      });
                    }
                  }
                  setDragId(null);
                  setOverStage(null);
                }}
                className={`w-[310px] min-w-[310px] max-w-[310px] shrink-0 rounded-xl p-3 transition border-t-4 shadow-sm ${isOver ? "ring-2 ring-primary" : isActive ? "ring-2 ring-primary/60" : ""}`}
                style={{
                  borderTopColor: stage.color,
                  backgroundColor: isOver
                    ? `${stage.color}20`
                    : isActive
                      ? `${stage.color}15`
                      : `${stage.color}05`,
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveStage((s) => (s === stage.key ? null : stage.key))}
                  className={`sticky top-0 z-10 -mx-3 -mt-3 mb-3 flex w-[calc(100%+1.5rem)] items-center justify-between rounded-t-xl px-4 py-2 text-left backdrop-blur transition`}
                  style={{ backgroundColor: isActive ? `${stage.color}25` : `${stage.color}15` }}
                  aria-pressed={isActive}
                >
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: stage.color }} />
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      {t(stage.key as any) ?? stage.label}
                    </span>
                    <span className="rounded-full bg-background px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground ring-1 ring-border">
                      {stageLeads.length}
                    </span>
                  </div>
                  {isActive && (
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" aria-hidden />
                  )}
                </button>
                <div className="mb-2 px-1 font-mono text-xs font-extrabold text-foreground/85">
                  {fmtMoney(totalValue)}
                </div>
                <div className="min-h-[80px] space-y-2">
                  {(() => {
                    const totalStagePages = Math.max(1, Math.ceil(stageLeads.length / STAGE_PAGE_SIZE));
                    const curStagePage = Math.min(stagePages[stage.key] ?? 1, totalStagePages);
                    const pagedStageLeads = stageLeads.slice(
                      (curStagePage - 1) * STAGE_PAGE_SIZE,
                      curStagePage * STAGE_PAGE_SIZE,
                    );
                    return pagedStageLeads.map((l) => {
                    const isWonOrLost = l.status === "won" || l.status === "lost";
                    return (
                      <div
                        key={l.id}
                        draggable={!isWonOrLost}
                        onDragStart={(e) => {
                          if (isWonOrLost) {
                            e.preventDefault();
                            return;
                          }
                          setDragId(l.id);
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData("text/lead-id", l.id);
                        }}
                        onDragEnd={() => {
                          setDragId(null);
                          setOverStage(null);
                        }}
                        onClick={() => {
                          navigate({ to: "/manager/leads/$leadId", params: { leadId: l.id } });
                        }}
                        className={`group cursor-pointer rounded-lg border bg-card p-3 shadow-sm transition ${!isWonOrLost ? "active:cursor-grabbing" : ""} ${dragId === l.id
                            ? "opacity-50 border-primary"
                            : "border-border hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
                          }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 overflow-hidden">
                            <div className="line-clamp-3 font-semibold text-foreground leading-snug break-words">
                              {l.code || l.company}
                            </div>
                            <div className="truncate text-xs text-muted-foreground">{l.contact}</div>
                          </div>
                          <Link
                            to="/manager/leads/$leadId"
                            params={{ leadId: l.id }}
                            onClick={(e) => e.stopPropagation()}
                            className="text-muted-foreground opacity-0 transition group-hover:opacity-100 hover:text-primary"
                            aria-label={t("openLead")}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                        <div className="mt-3 flex items-center justify-between">
                          <span className="font-mono text-xs font-bold text-primary">
                            {fmtMoney(l.value)}
                          </span>
                          <div
                            className="text-[10px] font-medium text-muted-foreground bg-secondary/50 px-2 py-0.5 rounded-full truncate max-w-[120px]"
                            title={l.owner}
                          >
                            {l.owner}
                          </div>
                        </div>
                        {(() => {
                          const prob = getLeadProbability(l);
                          const approvedTs = l.status === "won" ? approvedDateByLeadId.get(l.id) : undefined;
                          return (
                            <div className="mt-2 space-y-1.5 border-t border-border pt-2 text-[10px] text-muted-foreground">
                              <div className="flex items-center justify-between">
                                <span className="inline-flex items-center gap-1 font-semibold">
                                  <div
                                    className={`h-1.5 w-1.5 rounded-full ${prob >= 70 ? "bg-emerald-500" : prob >= 40 ? "bg-amber-500" : "bg-rose-500"}`}
                                  />
                                  {prob}% {t("probability")}
                                </span>
                                {l.expectedCloseDate && (
                                  <span className="font-mono">{formatDate(l.expectedCloseDate)}</span>
                                )}
                              </div>
                              {approvedTs && (
                                <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                                  <span className="inline-flex items-center gap-1 font-semibold">
                                    <CheckCircle2 className="h-3 w-3" />
                                    {isAr ? "تاريخ الاعتماد" : "Approved"}
                                  </span>
                                  <span className="font-mono font-semibold">{formatDate(approvedTs)}</span>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  });
                  })()}
                  {stageLeads.length === 0 && (
                    <div className="rounded-lg border border-dashed border-border py-6 text-center text-[11px] text-muted-foreground">
                      {t("dropLeadsHere")}
                    </div>
                  )}
                </div>
                {stageLeads.length > STAGE_PAGE_SIZE && (() => {
                  const totalStagePages = Math.ceil(stageLeads.length / STAGE_PAGE_SIZE);
                  const curStagePage = Math.min(stagePages[stage.key] ?? 1, totalStagePages);
                  return (
                    <div className="mt-2.5 flex items-center justify-between border-t border-border/60 pt-2 text-[10px]">
                      <button
                        type="button"
                        disabled={curStagePage <= 1}
                        onClick={() =>
                          setStagePages((prev) => ({ ...prev, [stage.key]: Math.max(1, curStagePage - 1) }))
                        }
                        className="rounded border border-border bg-background px-2 py-0.5 font-semibold hover:bg-accent disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <span className="font-mono font-semibold text-muted-foreground">
                        {curStagePage} / {totalStagePages}
                      </span>
                      <button
                        type="button"
                        disabled={curStagePage >= totalStagePages}
                        onClick={() =>
                          setStagePages((prev) => ({
                            ...prev,
                            [stage.key]: Math.min(totalStagePages, curStagePage + 1),
                          }))
                        }
                        className="rounded border border-border bg-background px-2 py-0.5 font-semibold hover:bg-accent disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      )}
      <StageTransitionDialog open={!!pending} payload={pending} onClose={() => setPending(null)} />
    </AppShell>
  );
}
