---
name: crm-data-quality-audit
description: Audits CRM data health, detecting duplicate contacts/leads, missing mandatory fields (phone, close date, deal value), stale records, and invalid stage-status mismatches.
---

# CRM Data Quality Audit Skill

This skill analyzes INT CRM database entities to assess data reliability, compute an overall Data Hygiene Score (0–100%), and produce prioritized remediation playbooks for operations and sales managers.

## Activation Criteria
- Triggered when inspecting CRM reliability, verifying data cleanliness before executive reporting, or running periodic hygiene audits.
- Keywords: `data quality`, `audit crm`, `duplicate leads`, `missing fields`, `stale opportunities`, `crm health`.

## Verified Input Schema
- **Leads (`leads`)**: `id`, `code`, `company`, `contact`, `phone`, `email`, `value`, `status`, `expectedCloseDate`, `owner`, `updatedAt`, `createdAt`.
- **Activities (`activities`)**: `id`, `title`, `leadId`, `projectId`, `owner`, `dueDate`, `status`, `createdAt`.
- **Projects (`projects`)**: `id`, `name`, `client`, `clientPhone`.

## Audit Methodology & Calculation Rules

### 1. Data Health Score Calculation
$$\text{Data Health Score} = 100 - (\text{Duplicate Penalty}) - (\text{Missing Field Penalty}) - (\text{Stale Records Penalty}) - (\text{Orphaned Activity Penalty})$$

Where:
- **Duplicate Penalty:** 3 points deducted per duplicate cluster based on normalized phone, email, or exact company name match.
- **Missing Field Penalty:** 2 points deducted per active deal missing `phone`, `expectedCloseDate`, or valid positive `value`.
- **Stale Records Penalty:** 1 point deducted per deal in `qualification`, `needs_analysis`, or `proposal` with no updated activity in >45 days.
- **Orphaned Activity Penalty:** 2 points deducted per activity referencing a non-existent `leadId` or `projectId`.

### 2. Anomaly Categories
- **Duplicate Records:** Matches where `cleanPhone(A) === cleanPhone(B)` or `lower(email_A) === lower(email_B)` with different IDs.
- **Incomplete Deals:** Open opportunities in active stages with `value == 0` or null `expectedCloseDate`.
- **Zombie Leads:** Stage is open, but `updatedAt < NOW() - 60 days` with 0 pending or upcoming activities.
- **Unassigned Assets:** Deals or accounts with `owner` unset, `'Unassigned'`, or invalid email identifier.

## Validation & Quality Checks
- Check that `won` and `lost` deals are excluded from stale opportunity penalties (closed deals do not require ongoing activity).
- Check that duplicate detection handles international vs. local Egyptian phone prefixes (`+20`, `01...`).

## Output Format & Reporting Template
1. **Executive Scorecard:** Overall Data Health Score (0–100%), Total Anomalies Count, High Risk Records Count.
2. **Anomaly Register Table:** Record ID, Account/Company, Issue Type, Days Inactive, Assigned Owner.
3. **Remediation Action Plan:** Direct recommendations (Merge duplicates, Archive zombie leads, Prompt rep for close date).
