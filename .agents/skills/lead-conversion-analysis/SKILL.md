---
name: lead-conversion-analysis
description: Lead sources, acquisition channel ROI, stage-by-stage funnel performance, and conversion rate analytics.
---

# Lead Conversion Analysis Skill

Analyzes the effectiveness of lead acquisition channels, qualification rates, and stage conversion progression across INT CRM.

## Activation Criteria
- Triggered when evaluating marketing channels, lead sources, conversion efficiency, or sales funnel drop-offs.
- Keywords: `lead conversion`, `source attribution`, `lead sources`, `funnel efficiency`, `acquisition channels`.

## Channel Attribution & Metrics
1. **Source Categories in INT CRM:**
   - Website, Referral, LinkedIn, Cold Call, Email Campaign, Trade Show / Exhibition, Social Media, Partner.
2. **Channel Win Rate:**
   $$\text{Channel Win Rate} = \frac{\text{Won Deals from Source}}{\text{Total Closed Deals from Source}} \times 100$$
3. **Average Value per Channel:**
   $$\text{Avg Deal Value} = \frac{\sum \text{Won Value from Source}}{\text{Won Deals from Source}}$$
4. **Qualification Speed:**
   - Days from lead creation to `needs_analysis` or `proposal` stage.

## Output Format
- Lead Source Effectiveness Matrix (Source, Total Leads, Active Pipeline $, Won Revenue $, Conversion Rate %, Velocity).
- Stage-by-Stage Funnel Drop-off Analysis.
- Recommendation on top ROI acquisition channels for marketing and executive resource allocation.
