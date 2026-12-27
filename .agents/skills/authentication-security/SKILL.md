---
name: authentication-security
description: Use for CLICK ONE ERP authentication security implementation, design reviews and acceptance tests.
---

# authentication security

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Use Django authentication, generic recovery responses and bounded attempts. Require stronger verification for privileged actions.

## Acceptance scenario

Verify expired and reused recovery links fail and disabled accounts cannot sign in.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
