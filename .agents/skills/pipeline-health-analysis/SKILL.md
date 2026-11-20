---
name: pipeline-health-analysis
description: Identifies stalled opportunities, aging deals, stage bottlenecks, pipeline velocity decay, and deal slippage risks.
---

# Pipeline Health Analysis Skill

Evaluates the velocity and hygiene of the INT CRM sales pipeline, detecting deal stagnation, bottlenecks in intermediate stages, and decay in closing momentum.

## Activation Criteria
- Triggered when auditing pipeline bottlenecks, aging opportunities, stalled negotiations, or deal velocity.
- Keywords: `pipeline health`, `stalled deals`, `deal aging`, `stage bottlenecks`, `pipeline hygiene`.

## Key Indicators & Health Formulas

1. **Stage Dwell Time (Aging):**
   - Tracks days elapsed since deal was moved to its current stage:
   $$\text{Days in Stage} = \text{Current Date} - \text{Stage Updated Date}$$
   - Thresholds:
     - `qualification`: Warning at $>14$ days
     - `needs_analysis`: Warning at $>21$ days
     - `proposal`: Warning at $>30$ days
     - `negotiation`: Warning at $>45$ days

2. **Pipeline Velocity Score:**
   $$\text{Velocity} = \frac{\text{Open Deals} \times \text{Average Deal Size} \times \text{Win Rate \%}}{\text{Average Sales Cycle Length (Days)}}$$

3. **Stage Bottleneck Index:**
   - Ratio of deals stalled past threshold in each stage compared to normal conversion velocity.

## Output Format
- Pipeline Funnel Visualization with Stage Conversion & Drop-off percentages.
- High-Risk Stalled Opportunities Table (Deal Name, Value, Stage, Days Stagnant, Last Activity, Assigned Owner).
- Remediation playbook for managers to unblock or clean stalled deals.
