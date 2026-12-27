---
name: geolocation-security
description: Use for CLICK ONE ERP geolocation security implementation, design reviews and acceptance tests.
---

# geolocation security

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Collect only required location data during the permitted action. Treat location as a signal and define review for uncertain results.

## Acceptance scenario

Deny location permission and verify a transparent exception process with no background tracking.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
