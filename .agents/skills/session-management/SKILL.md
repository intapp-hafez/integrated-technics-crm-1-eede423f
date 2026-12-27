---
name: session-management
description: Use for CLICK ONE ERP session management implementation, design reviews and acceptance tests.
---

# session management

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Rotate sessions on login and privilege changes. Enforce CSRF protection for cookie writes and server-side expiry.

## Acceptance scenario

Log out in one tab then submit from another. Reject the stale session without persisting changes.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
