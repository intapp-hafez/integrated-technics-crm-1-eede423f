---
name: sales-team-productivity
description: Activities tracking, follow-up cadences, meeting-to-close efficiency, team workloads, and operational productivity indicators.
---

# Sales Team Productivity Skill

Analyzes customer-facing sales activities (Calls, Meetings, Site Visits, Follow-ups, Inspections, Emails) to measure work efficiency, team capacity, and engagement velocity.

## Activation Criteria
- Triggered when auditing activity volume, rep follow-ups, meeting completion rates, or productivity correlations with won revenue.
- Keywords: `team productivity`, `activity tracking`, `meetings held`, `follow up cadences`, `sales effort vs results`.

## Productivity Metrics & Formulas

1. **Activity-to-Close Ratio:**
   $$\text{Activity Efficiency} = \frac{\text{Completed Activities}}{\text{Won Deals Count}}$$
   - Establishes how many customer touchpoints are typically required to secure a contract in INT CRM.

2. **Scheduled vs. Completed Rate (%):**
   $$\text{Completion Rate} = \frac{\text{Activities with status = 'done'}}{\text{Total Activities Scheduled}} \times 100$$

3. **Overdue Activity Ratio (%):**
   $$\text{Overdue Ratio} = \frac{\text{Activities with dueDate < Today and status } \in \{\text{'pending'}, \text{'in_progress'}\}}{\text{Total Open Activities}} \times 100$$

4. **Activity Mix Distribution:**
   - Percentage breakdown between High-Impact activities (Meetings, Site Visits, Presentations) vs. Low-Impact activities (Emails, General Follow-ups).

## Output Format
- Team Productivity Overview Cards (Total Activities, Meetings Held, Completion Rate %, Overdue Count).
- Rep Workload & Engagement Distribution Matrix.
- Operational coaching flags for reps with high activity but low closing velocity, or low activity risking pipeline dry-up.
