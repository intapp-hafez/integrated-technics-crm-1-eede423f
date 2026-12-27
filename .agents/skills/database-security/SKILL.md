---
name: database-security
description: Use for CLICK ONE ERP database security implementation, design reviews and acceptance tests.
---

# database security

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Separate migration, runtime and reporting roles. Grant only required schema privileges and protect connection secrets.

## Acceptance scenario

Verify reporting role cannot write and runtime role cannot alter schema in a disposable database.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
