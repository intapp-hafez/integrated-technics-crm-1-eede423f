---
name: role-based-access-control
description: Use for CLICK ONE ERP role based access control implementation, design reviews and acceptance tests.
---

# role based access control

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Map actions to roles per company and branch. Enforce grants in application services and deny absent permissions.

## Acceptance scenario

A viewer can read an allowed order but cannot approve it via API or bulk action.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
