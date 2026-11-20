---
name: revenue-leakage-detection
description: Identifies lost opportunities, unquoted proposals, stalled deals in late stages, neglected enterprise accounts, and potential revenue losses.
---

# Revenue Leakage Detection Skill

Audits pipeline vulnerabilities and revenue leakage points across INT CRM, protecting margins, capturing slippage, and providing reactivation plans for dormant opportunities.

## Activation Criteria
- Triggered when reviewing lost revenue drivers, dormant high-value accounts, unquoted proposals, or late-stage deal loss.
- Keywords: `revenue leakage`, `lost deals analysis`, `dormant accounts`, `unquoted proposals`, `pipeline leaks`.

## Leakage Categories & Detection Rules

1. **Late-Stage Slippage (High Severity):**
   - Deals lost in `proposal` or `negotiation` stage with value $\ge \$100\text{K}$.
   - Requires post-mortem loss-reason tagging (Price, Competitor, Spec mismatch, Timing).

2. **Unquoted Opportunities (Medium Severity):**
   - Qualified deals in `needs_analysis` or `proposal` with technical BOQ submitted but no commercial quotation generated within 14 days.

3. **Dormant Enterprise Accounts:**
   - Client accounts with open leads or previous won projects where no customer activity has been logged in $>60$ days.

4. **Discount & Margin Erosion:**
   - Opportunities negotiated with $>10\%$ price deviation without recorded executive authorization.

## Output Format
- Total Leakage Audit Summary (Estimated Revenue at Risk in $).
- Categorized Leakage Register (Account, Reason, Leakage Type, Owner).
- Fast-Track Recovery Plan: 3 targeted steps to reactivate dormant opportunities.
