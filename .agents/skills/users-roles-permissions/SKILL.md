---
name: users-roles-permissions
description: Use for CLICK ONE ERP users roles permissions implementation, design reviews and acceptance tests.
---

# users roles permissions

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Separate grant administration from transaction approval. Record grant changes and invalidate effective access.

## Acceptance scenario

Remove export while a job waits. Recheck before execution and download and deny both.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
