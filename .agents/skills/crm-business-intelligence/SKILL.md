---
name: crm-business-intelligence
description: Analyzes macro executive KPIs, pipeline trajectories, win rates, ARR/ACV trends, and revenue vs. target budget comparisons.
---

# CRM Business Intelligence Skill

Provides high-level strategic intelligence for CEOs, Sales Directors, and Board members to evaluate revenue health, sales velocity, and multi-period performance benchmarks.

## Activation Criteria
- Triggered when requesting executive summaries, high-level business reviews, quarterly progress, or macro sales performance.
- Keywords: `business intelligence`, `executive kpis`, `revenue vs target`, `pipeline trajectory`, `win rate trends`, `macro performance`.

## Verified Data Dependencies
- **Leads:** Value, stage status, close dates, owner.
- **Projects:** Account revenue, contract values.
- **Targets:** Quarterly company quotas (e.g. $500,000/quarter, $2,000,000 annual target in INT CRM).
- **Quotations:** Total quoted vs. accepted values.

## Core Metrics & Formulation

1. **Gross Pipeline Value:**
   $$\text{Pipeline} = \sum \text{value of active leads where status} \notin \{\text{'won'}, \text{'lost'}, \text{'archived'}\}$$

2. **Probability-Weighted Pipeline:**
   $$\text{Weighted Pipeline} = \sum (\text{deal value} \times \frac{\text{stage probability}}{100})$$

3. **Win Rate (%):**
   $$\text{Win Rate} = \frac{\text{Count of 'won' deals}}{\text{Count of 'won'} + \text{Count of 'lost'} \text{ deals}} \times 100$$

4. **Average Contract Value (ACV / Deal Size):**
   $$\text{Average Deal Size} = \frac{\sum \text{value of 'won' deals}}{\text{Count of 'won' deals}}$$

5. **Target Attainment Rate (%):**
   $$\text{Attainment} = \frac{\text{Actual Won Revenue in Period}}{\text{Assigned Period Quota Target}} \times 100$$

## Report Output Structure
- **Executive KPI Matrix:** Top 5 cards with MoM / QoQ delta flags.
- **Revenue Trajectory Chart:** Target Quota vs. Actual Revenue (Q1–Q4).
- **Funnel Conversion Waterfall:** Qualification $\rightarrow$ Needs Analysis $\rightarrow$ Proposal $\rightarrow$ Negotiation $\rightarrow$ Won.
- **Strategic Summary:** Bulleted executive briefing on growth trends and capital efficiency.
