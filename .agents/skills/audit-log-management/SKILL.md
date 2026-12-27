---
name: audit-log-management
description: Use for CLICK ONE ERP audit log management implementation, design reviews and acceptance tests.
---

# audit log management

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Record actor, scope, event, outcome and correlation ID. Restrict access and redact secrets and sensitive payloads.

## Acceptance scenario

Review a denied export. Verify attribution, no tokens or file contents and no edits by the actor.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
