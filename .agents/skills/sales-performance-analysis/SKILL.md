---
name: sales-performance-analysis
description: Analyzes employee, team, and manager performance, quota attainments, win/loss rates, activity velocities, and rankings.
---

# Sales Performance Analysis Skill

Analyzes individual and team performance metrics across INT CRM sales teams to identify top performers, quota gaps, and coaching requirements.

## Activation Criteria
- Triggered when requesting sales team reviews, rep league tables, quota tracking, or individual sales evaluations.
- Keywords: `sales performance`, `rep attainment`, `quota league table`, `team rankings`, `individual sales performance`.

## Verified Data Inputs
- `profiles` & `employees`: Sales rep names, targets, roles, profile IDs.
- `leads`: Deals owned by rep, won deals, deal values, creation dates, close dates.
- `activities`: Number of completed calls, meetings, site visits per rep.

## Analytical Calculations
1. **Quota Attainment (%):**
   $$\text{Attainment} = \frac{\sum \text{Won Value for Rep in Period}}{\text{Rep Quota Target in Period}} \times 100$$
2. **Activity Velocity:**
   $$\text{Activity Velocity} = \frac{\text{Completed Activities}}{\text{Working Days in Period}}$$
3. **Rep Win Rate (%):**
   $$\text{Rep Win Rate} = \frac{\text{Won Deals}}{\text{Won Deals} + \text{Lost Deals}} \times 100$$
4. **Performance Quartile Grouping:**
   - Top Performer: Attainment $\ge 100\%$ with Win Rate $\ge 35\%$.
   - On Track: Attainment between $70\%$ and $99\%$.
   - Needs Coaching: Attainment $<70\%$ or low activity completion.

## Output Format
- Performance League Table (Rep Name, Target, Achieved, Attainment %, Activity Count, Won Deals, Win Rate %, Status Badge).
- Variance breakdown and targeted coaching recommendations per individual.
