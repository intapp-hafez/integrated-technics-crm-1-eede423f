# INT CRM — Business Intelligence & Agent Skills Architecture Review
**Document Version:** 1.0.0  
**Target:** [skills.md](file:///d:/int/int-crm/skills.md) Review & Implementation Strategy  
**System:** INT CRM (Integrated Technics)  
**Role:** Senior CRM Business Intelligence Architect & Antigravity Agent Skills Engineer  
**Date:** November 20, 2026  

---

## 1. Executive Summary

This review analyzes the mission and operational requirements defined in `skills.md`. The objective is to design and implement **10 reusable, production-grade custom Agent Skills** under `.agents/skills/` tailored to Integrated Technics' CRM. These skills will transform raw operational data (`leads`, `activities`, `projects`, `profiles`, `quotations`) into strategic business intelligence, predictive forecasting, risk alerts, and structured executive reports.

The implementation strictly adheres to a **non-destructive analysis-first approach**: establishing skills and specifications without modifying production schemas or business logic without prior approval.

---

## 2. Core Pillars of the Mission

| Pillar | Requirement | Architectural Implementation |
| :--- | :--- | :--- |
| **Agent Skills** | 10 modular `SKILL.md` packages | Standalone directories under `.agents/skills/` with YAML frontmatter, activation conditions, analytical formulas, and validation logic. |
| **Data Integrity** | Rely exclusively on verified schema fields | Audit Supabase tables (`leads`, `activities`, `projects`, `profiles`, `quotations`, `settings`) with zero metric fabrication. |
| **Tiered Intelligence** | 4 Management Dashboard Specifications | Specific views for CEO, Sales Director, Sales Manager, and Team Leader. |
| **Decision Framework** | 6-Question Actionable Model | Every generated insight answers: *What happened? Why? Impact? Action? Owner? Success metric?* |
| **Reporting Spectrum** | Multi-frequency & multi-format | Daily, weekly, monthly, quarterly, and custom periods with PDF/Excel export readiness and role-based access control. |

---

## 3. Current CRM Data & Architecture Assessment

Based on the INT CRM codebase analysis, the following database and store entities form the foundation for analytics:

### 3.1 Existing Data Entities
1. **Leads (`leads`)**:
   - `id`, `code`, `company` (client account), `contact`, `phone`, `email`
   - `status` (`qualification`, `needs_analysis`, `proposal`, `negotiation`, `won`, `lost`, `archived`)
   - `value`, `probability` (weighted conversion likelihood), `expectedCloseDate`
   - `owner`, `city`, `district`, `receivedDocuments`, `tag`
2. **Activities (`activities`)**:
   - `id`, `title`, `type` (`Call`, `Meeting`, `Site Visit`, `Follow-up`, `Inspection`, `Email`)
   - `status` (`pending`, `in_progress`, `done`, `cancelled`, `delayed`)
   - `dueDate`, `time`, `estMinutes`, `notes`
   - `leadId`, `projectId`, `owner`, `approvalStatus` (`pending`, `approved`, `rejected`)
3. **Accounts & Projects (`projects`)**:
   - `id`, `name`, `client`, `clientPhone`, `status`, `progress`, `budget`, `teamMembers`
4. **Quotations & Financials (`quotations`, `quotation_items`)**:
   - `id`, `code`, `lead_id`, `client`, `owner`, `value`, `status`, `submissionDate`
5. **Profiles & Targets (`profiles`)**:
   - `user_id`, `role` (`admin`, `manager`, `employee`, `finance`, `presales`), quarterly and monthly targets.

### 3.2 Identified Reporting Gaps to Address
* **Stage Velocity & Bottlenecks:** Lack of automated dwell-time tracking across intermediate deal stages.
* **Predictive Forecasting:** Revenue forecasting currently relies on static probability rather than historical velocity and win-loss decay curves.
* **Leakage Detection:** No proactive warnings for deals stuck in `negotiation` with overdue activities or uncontacted qualified leads.
* **Data Hygiene Metrics:** No automated audit score for missing phone/email, orphaned activities, or unassigned accounts.

---

## 4. The 10 Target Agent Skills Specification

Each skill will be authored as an isolated Antigravity Skill in `.agents/skills/<skill-name>/SKILL.md`:

```mermaid
graph TD
    A["1. crm-data-quality-audit (Foundation)"] --> B["2. crm-business-intelligence"]
    B --> C["3. manager-decision-support"]
    B --> D["4. sales-performance-analysis"]
    B --> E["5. sales-forecasting"]
    B --> F["6. pipeline-health-analysis"]
    B --> G["7. lead-conversion-analysis"]
    B --> H["8. sales-team-productivity"]
    B --> I["9. revenue-leakage-detection"]
    C & D & E & F & G & H & I --> J["10. executive-report-generator"]
```

### Detailed Breakdown:

1. **`crm-data-quality-audit` (Initial Priority)**
   - *Purpose:* Audits database health, detecting duplicate contacts, missing mandatory fields (phone, value, close date), stale records (>30 days inactive), and invalid stage-status mismatches.
   - *Outputs:* Data Health Score (0–100%), list of high-priority record anomalies, remediation playbook.

2. **`crm-business-intelligence` (Second Priority)**
   - *Purpose:* High-level executive KPI aggregation: Gross Pipeline, Weighted Pipeline, Win Rate %, Average Deal Size (ACV), Target Attainment %, and QoQ / MoM growth curves.
   - *Outputs:* Executive summary matrix, period comparison tables, macro sales trajectory charts.

3. **`manager-decision-support` (Third Priority)**
   - *Purpose:* Real-time decision triage for managers: identifies top 5 closing opportunities needing executive sponsorship, coaching recommendations for struggling reps, and pipeline risk interventions.
   - *Outputs:* Prioritized action matrix with confidence scores, impact ratings, and designated owners.

4. **`sales-performance-analysis`**
   - *Purpose:* Rep-level, team-level, and department-level quota attainment, conversion velocity, revenue contribution, and activity effectiveness rankings.
   - *Outputs:* Performance league tables, target vs. actual variance analysis, performance quartile grouping.

5. **`sales-forecasting`**
   - *Purpose:* Probability-weighted pipeline forecasting, best-case vs. committed vs. pipeline scenario projections, and expected monthly/quarterly closing values.
   - *Outputs:* Stage-weighted forecast tables, confidence interval bands, closing slippage risks.

6. **`pipeline-health-analysis`**
   - *Purpose:* Pinpoints stage bottlenecks, deal aging (>45 days in proposal/negotiation), stage conversion drop-offs, and pipeline coverage ratios (target vs. 3x pipeline rule).
   - *Outputs:* Pipeline hygiene index, bottleneck heatmaps, deal stagnation warning lists.

7. **`lead-conversion-analysis`**
   - *Purpose:* Channel and source attribution analysis (Referral, Inbound, Cold Call, Exhibition), qualification speed, and stage-by-stage funnel conversion ratios.
   - *Outputs:* Funnel conversion waterfall, CAC/lead value attribution, best performing lead acquisition channels.

8. **`sales-team-productivity`**
   - *Purpose:* Tracks activity volume and quality: Meeting-to-Deal ratios, overdue activities, call/site visit completion velocity, and team workload distribution.
   - *Outputs:* Rep activity capacity index, scheduled vs. completed ratios, neglected account warnings.

9. **`revenue-leakage-detection`**
   - *Purpose:* Identifies lost revenue drivers: deals lost in final negotiation, unquoted proposals, dormant client accounts with no activity in 60+ days, and discounted margin erosion.
   - *Outputs:* Leakage audit register, root-cause categorization, lost revenue recovery targets.

10. **`executive-report-generator`**
    - *Purpose:* Synthesizes outputs from all skills into standardized, C-suite ready briefings across 4 intervals: Daily Standup, Weekly Flash, Monthly Operations Review, and Quarterly Business Review (QBR).
    - *Outputs:* Clean markdown and HTML executive reports formatted for instant presentation, PDF printing, and spreadsheet export.

---

## 5. Management Dashboard Architecture (Step 3)

### 1. CEO Executive Dashboard
* **Target Audience:** Chief Executive Officer, Managing Director, Board.
* **Core Metrics:** Total Pipeline Value, YTD Revenue vs. Target, Weighted Q4 Forecast, Win Rate %, Top 5 Enterprise Accounts, 12-Month Run-Rate.
* **Key Visuals:** High-level revenue progress bar, revenue trajectory trendlines, revenue by business segment.

### 2. Sales Director Dashboard
* **Target Audience:** VP of Sales, Commercial Director.
* **Core Metrics:** Department Target Attainment, Total Open Deals, Win/Loss Ratio, Rep Quota Distribution, Channel Conversion %, Average Sales Cycle Length (Days).
* **Key Visuals:** Multi-team quota attainment comparisons, pipeline waterfall chart, stage conversion drop-off.

### 3. Sales Manager Dashboard
* **Target Audience:** Regional Sales Managers, Unit Managers.
* **Core Metrics:** Team Target Attainment, Active Leads, Stalled Negotiation Deals, Overdue Activities Count, Approval Queue Pending, Monthly Activity Breakdown.
* **Key Visuals:** Team member performance ranking, aging deals warning list, weekly activity velocity tracker.

### 4. Team Leader Dashboard
* **Target Audience:** Field Supervisors, Team Leads.
* **Core Metrics:** Daily/Weekly Activity Completion Rate, Meetings Scheduled vs. Held, Immediate Follow-ups Due Today, Fresh Leads Pending Contact (<24h).
* **Key Visuals:** Daily activity schedule matrix, individual rep workload gauges, deal action item checklist.

---

## 6. Decision-Oriented Reporting Framework (Step 4)

Every analytical finding generated across any skill or report must answer the mandatory 6-question framework:

```
┌─────────────────────────────────────────────────────────────┐
│ 1. WHAT HAPPENED?                                           │
│    Objective data finding with exact numbers and metrics.   │
├─────────────────────────────────────────────────────────────┤
│ 2. WHY DID IT HAPPEN?                                       │
│    Root-cause analysis supported by CRM activity & history. │
├─────────────────────────────────────────────────────────────┤
│ 3. WHAT IS THE BUSINESS IMPACT?                             │
│    Financial, pipeline, or operational consequence in $.    │
├─────────────────────────────────────────────────────────────┤
│ 4. WHAT ACTION SHOULD MANAGEMENT TAKE?                      │
│    Concrete, actionable recommendation (not generic advice).│
├─────────────────────────────────────────────────────────────┤
│ 5. WHO SHOULD BE RESPONSIBLE?                               │
│    Specific role or individual owner (e.g. Sales Manager).  │
├─────────────────────────────────────────────────────────────┤
│ 6. HOW WILL SUCCESS BE MEASURED?                            │
│    Verifiable KPI and target completion date.               │
└─────────────────────────────────────────────────────────────┘
```

---

## 7. Phased Implementation Roadmap

```mermaid
gantt
    title INT CRM BI & Skills Implementation
    dateFormat  YYYY-MM-DD
    section Phase 1: Foundation
    Schema & Data Audit               :active, 2026-11-20, 1d
    crm-data-quality-audit Skill      :2026-11-20, 1d
    section Phase 2: Core Intelligence
    crm-business-intelligence Skill    :2026-11-21, 1d
    manager-decision-support Skill    :2026-11-21, 1d
    section Phase 3: Analytics Suite
    sales-performance & forecasting   :2026-11-22, 1d
    pipeline-health & lead-conversion :2026-11-22, 1d
    productivity & revenue-leakage    :2026-11-23, 1d
    section Phase 4: Delivery
    executive-report-generator Skill  :2026-11-23, 1d
    Dashboard UI/UX & QBR Templates   :2026-11-24, 1d
    Final Review & Sign-Off           :2026-11-24, 1d
```

---

## 8. Safety & Non-Destructive Principles

1. **Zero Database Mutations:** All skills read from Supabase and store state; no modifications to existing tables, columns, or views without explicit user instruction.
2. **Backward Compatibility:** All existing functionality (Lead pipeline, activity approvals, finance negotiation scoping, attendance, projects) remains completely intact.
3. **Reproducibility:** Every metric definition includes its explicit mathematical formula and data lineage.
4. **Offline Resilience:** Skills gracefully handle edge cases such as missing targets, unassigned leads, or null close dates.

---
*Created as part of the INT CRM Business Intelligence Architecture initiative.*
