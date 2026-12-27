---
name: multi-tenant-security
description: Use for CLICK ONE ERP multi tenant security implementation, design reviews and acceptance tests.
---

# multi tenant security

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Derive allowed companies from membership. Validate nested ownership and scope task payloads, attachments and cache keys.

## Acceptance scenario

Use matching order numbers in A and B. Switch context and verify no stale lines, files or totals.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
