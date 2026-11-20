---
name: sales-forecasting
description: Revenue predictions, probability-weighted pipeline forecasts, best-case vs committed closing scenarios, and forecast accuracy tracking.
---

# Sales Forecasting Skill

Generates probability-weighted revenue forecasts and scenario projections (Committed vs. Best-Case vs. Weighted) based on active opportunities in INT CRM.

## Activation Criteria
- Triggered when requesting quarterly projections, revenue forecasts, expected cash inflows, or pipeline certainty analysis.
- Keywords: `sales forecast`, `revenue prediction`, `weighted pipeline`, `best case committed`, `closing projection`.

## Forecast Categories & Algorithms

1. **Committed Forecast (High Certainty):**
   - Includes Won revenue in current period + open deals in `negotiation` with $\ge 90\%$ probability and closing date within current period.
   $$\text{Committed} = \text{Won} + \sum (\text{Value of Deals in Negotiation with } P \ge 90\%)$$

2. **Best-Case Forecast (Upside Scenario):**
   - Assumes all deals currently in `proposal` and `negotiation` close successfully.
   $$\text{Best-Case} = \text{Won} + \sum \text{Value of all Proposal \& Negotiation Deals}$$

3. **Weighted Forecast (Expected Value):**
   - Statistical expectation using deal probability weights:
   $$\text{Weighted Forecast} = \text{Won} + \sum (\text{Deal Value} \times \frac{P_i}{100})$$

## Variance & Confidence Scoring
- Calculates coverage ratio: $\text{Coverage} = \frac{\text{Gross Pipeline}}{\text{Remaining Target Quota}}$
- Flagged if Coverage $< 3.0\times$ (healthy enterprise sales standard requires $3\times$ to $4\times$ coverage).

## Output Structure
- Scenario Comparison Summary Cards (Committed, Best Case, Probability Weighted).
- Monthly Projected Revenue Run-Rate Table.
- Deal Closing Slippage Warnings (deals past expected close date).
