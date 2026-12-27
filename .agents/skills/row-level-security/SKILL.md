---
name: row-level-security
description: Use for CLICK ONE ERP row level security implementation, design reviews and acceptance tests.
---

# row level security

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Use PostgreSQL policies for reads and writes with transaction-local scope and a non-owner runtime role without bypass rights.

## Acceptance scenario

Reuse a pooled connection across companies and then omit scope. Verify no prior rows and rejected foreign writes.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
