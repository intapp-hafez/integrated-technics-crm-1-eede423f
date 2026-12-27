---
name: api-security
description: Use for CLICK ONE ERP api security implementation, design reviews and acceptance tests.
---

# api security

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Allowlist serializer fields. Apply scope before filtering and pagination. Bound request size and page limits.

## Acceptance scenario

Submit unauthorized owner and approval fields. Confirm unchanged state and no unrelated totals.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
