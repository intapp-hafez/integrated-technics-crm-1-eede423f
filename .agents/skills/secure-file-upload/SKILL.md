---
name: secure-file-upload
description: Use for CLICK ONE ERP secure file upload implementation, design reviews and acceptance tests.
---

# secure file upload

Read the relevant boundaries in docs/architecture.md and pair with clickone-access. Identify affected roles, company, branch and workflow before changing code.

Check size and detected format. Quarantine pending scanning. Store privately and authorize each download.

## Acceptance scenario

Use a benign mislabeled file and a pending scan. Neither becomes available for download.

Use synthetic fixtures. Record expected and actual outcomes, evidence and untested assumptions. Keep unexecuted checks marked pending.
