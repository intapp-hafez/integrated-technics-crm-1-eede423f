# Presales offers API (for the CRM)

Presales exposes the finished offers of a lead. The CRM only reads; it never logs in.

**Base URL:** `https://10.10.12.12:5002`  (company server; reachable from inside the company network only, with a self-signed certificate)
**Auth:** header `x-api-key: <KEY>` (sent separately, not in this file)

## GET /api/leads/{lead_id}/offers

`lead_id` = the CRM lead id (`leads.id`), exactly as the CRM knows it.

Returns only offers that the engineer pressed **Send to Sales** on (drafts are never returned).
One entry per offer: if the engineer sends a new revision, only the newest version of that offer is returned
(older versions stay stored; add `?all_versions=1` to get all of them).
`all_systems_ready` is `true` when every system Sales selected on the lead is covered by a sent offer.

```json
{
  "lead_id": "99C72831-...",
  "all_systems_ready": false,
  "link_expires_in_seconds": 3600,
  "offers": [
    {
      "system": "Audio / Video Conferencing",
      "systems": ["Audio / Video Conferencing"],
      "project": "NTRA",
      "version": 2,
      "status": "submitted",
      "submitted_at": "2026-12-14T07:22:48Z",
      "submitted_by": "nada",
      "files": [
        {"type": "financial", "name": "INT_Financial_NTRA_..._r2.docx", "size": 48213, "url": "<signed link>"},
        {"type": "quotation", "name": "NTRA_Quotation_2026_12_14.xlsx", "size": 20311, "url": "<signed link>"},
        {"type": "bom",       "name": "INT_BOM_NTRA_..._r2.pdf", "size": 120044, "url": "<signed link>"},
        {"type": "datasheet", "name": "INT_Datasheets_NTRA_..._r2.pdf", "size": 3401234, "url": "<signed link>"}
      ]
    }
  ]
}
```

* `type`: `financial` (Word), `quotation` (Excel), `bom` (PDF), `datasheet` (PDF). The engineer may send only some of them.
* The cost sheet is never sent.
* File links are private and expire after one hour: call the endpoint again to get fresh links. Download them right away.

Errors: `401` wrong/missing key, `404` unknown lead, `503` key not configured. Body: `{"error": "..."}`.
File links: `410` link expired (call the offers endpoint again for fresh links), `403` bad link.

Suggested use: poll this endpoint every few minutes for leads that are waiting for offers.
Test lead: will be sent after the first test send from Presales.
