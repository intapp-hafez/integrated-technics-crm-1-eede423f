---
name: biometric-security
description: Use for CLICK ONE ERP biometric security implementation, design reviews and acceptance tests.
---

# biometric security

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Prefer device verification with minimal stored assertions. Define retention, fallback and privacy review before enabling.

## Acceptance scenario

Simulate unavailable hardware. Verify authorized fallback and absence of raw biometric data in logs.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
