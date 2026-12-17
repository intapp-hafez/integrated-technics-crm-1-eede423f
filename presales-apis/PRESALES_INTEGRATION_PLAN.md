# Presales Offers API — Analysis, Architecture & UI/UX Integration Plan

## 1. What `presales-apis` Is

The `presales-apis/` directory defines the **Presales → CRM Read-Only Offers Integration** contract:

- **Spec**: `presales-apis/CRM_offers_API.md`
- **Credentials**: `presales-apis/OFFERS_API_KEY.txt` (shared `x-api-key` header secret — **must stay server-side**, never bundled into frontend Vite code)
- **Endpoint**: `GET https://10.10.12.12:5002/api/leads/{lead_id}/offers` (optional `?all_versions=1`)
- **Purpose**: Exposes finished technical & financial offers that Presales engineers have explicitly clicked **Send to Sales** on (drafts and internal cost sheets are never exposed).

### Key Payload & Behavior
| Field | Meaning |
| --- | --- |
| `lead_id` | Matches CRM `public.leads.id` (UUID) |
| `all_systems_ready` | `true` when every system linked to the lead (`lead_catalog_items`) has a submitted offer |
| `link_expires_in_seconds` | `3600` (1 hour) — signed file URLs expire and return `410` after 1h; re-fetching the endpoint mints fresh links |
| `offers[]` | Latest submitted version per offer (or all revisions when `?all_versions=1` is passed): `system`, `systems[]`, `project`, `version`, `status`, `submitted_at`, `submitted_by`, `files[]` |
| `offers[].files[]` | `type` (`financial` `.docx`, `quotation` `.xlsx`, `bom` `.pdf`, `datasheet` `.pdf`), `name`, `size`, `url` |
| Error codes | `401` invalid/missing key · `404` unknown lead · `503` key not configured · `410` expired file link · `403` bad link |

---

## 2. Critical Network & Security Constraints (Must Address Before Coding)

1. **Private LAN IP (`10.10.12.12:5002`)**: Reachable **only** from inside the company network. A cloud-hosted Supabase Edge Function cannot reach `10.10.12.12` unless a VPN/tunnel or reverse proxy exposes it.
2. **Self-Signed TLS Certificate**: Browsers block direct `fetch("https://10.10.12.12:5002/...")` due to untrusted cert errors + CORS + Mixed Content.
3. **Secret Key (`OFFERS_API_KEY`)**: Putting `x-api-key` in `src/` exposes it in the public JS bundle.

### Recommended Integration Architecture

```text
[Presales Server 10.10.12.12:5002]
        │  (LAN / Internal Reverse Proxy or Sync Worker with x-api-key + TLS trust)
        ▼
[Internal Sync Service / Proxy]  ──(1) polls active leads & downloads files before 1h expiry──▶  [Supabase Storage: presales-offers/]
        │                                                                                                  │
        └──(2) upserts offer metadata & storage paths──────────────────────────────────────────▶  [Supabase Table: public.presales_offers]
                                                                                                           │
                                                                                                           ▼
                                                                                              [INT-CRM React App (Admin/Manager/Employee)]
```

**Two viable deployment options:**
- **Option A (Recommended — Internal Sync Worker / LAN Relay)**: A lightweight Node/Deno service running inside the company network that:
  1. Polls `GET /api/leads/{lead_id}/offers` every 2–5 minutes for leads in `qualified` / `meeting_scheduled` / `proposal_sent` / `negotiation` stages (plus an on-demand **Refresh from Presales** endpoint).
  2. Downloads each file immediately (before the 3600s expiry) and uploads it to Supabase Storage (`presales-offers/{lead_id}/v{version}/{filename}`).
  3. Upserts offer metadata into `public.presales_offers` and inserts a notification into `public.notifications` for the lead owner.
  - **Benefit**: Files never expire (`410`), works even when Sales/Management access the CRM from outside the office VPN, and keeps `OFFERS_API_KEY` completely off the browser.
- **Option B (On-Demand LAN Proxy)**: If the CRM is only used on-site/VPN, expose a small HTTPS proxy with a valid internal cert (e.g. Caddy/Nginx) or Vite/Node backend route that injects `x-api-key` and streams files on demand.

---

## 3. Database Schema Plan (Supabase)

Create a new migration (e.g., `20261215120000_add_presales_offers.sql`):

1. **Table `public.presales_offers`**:
   - `id uuid primary key default gen_random_uuid()`
   - `lead_id uuid not null references public.leads(id) on delete cascade`
   - `system_name text not null`
   - `systems text[] not null default '{}'`
   - `project_name text`
   - `version int not null default 1`
   - `is_latest boolean not null default true`
   - `status text not null default 'submitted'`
   - `submitted_at timestamptz not null`
   - `submitted_by text`
   - `all_systems_ready boolean not null default false`
   - `files jsonb not null default '[]'::jsonb` — `[{ type, name, size, storage_path, source_url }]`
   - `synced_at timestamptz not null default now()`
   - Unique index on `(lead_id, system_name, version)`
2. **Storage Bucket `presales-offers`**: Private bucket with signed-URL read access for `authenticated` users.
3. **RLS Policies**:
   - `SELECT`: `authenticated` users who can read the parent lead (`admin`, `manager`, `finance`, `presales`, or lead `owner_id` / `created_by`).
   - `INSERT / UPDATE`: `service_role` (sync worker) and `admin` / `presales`.
4. **Realtime**: `alter publication supabase_realtime add table public.presales_offers;` so the CRM UI updates live the moment Presales sends an offer.

---

## 4. UI / UX Plan

### A. Lead Details Page (`src/components/leads/LeadDetailsPage.tsx`)
Add a dedicated **Presales Offers** card/section (visible across Admin, Manager, Employee, and Finance panels):

1. **Readiness Header Banner**:
   - Shows `all_systems_ready` status pill:
     - **Ready (`true`)**: Green badge — *"All requested systems have submitted offers"*
     - **Partial (`false`)**: Amber badge — *"Waiting on remaining systems (X of Y covered)"* (cross-referencing `lead_catalog_items`)
   - Shows **"Last synced"** timestamp + **"Refresh Offers"** button (triggers on-demand fetch if proxy/relay is configured).
   - Toggle switch: **"Show all revisions"** (`?all_versions=1`) vs. **Latest versions only**.
2. **Offer Cards (per System)**:
   - Header: System name badge + Department tag (`AV` / `LC` from `catalog_items.department`), `v{version}` pill, `submitted_by` + `submitted_at` timestamp.
   - **File Grid (4 typed slots)**:
     - `financial` → Word icon (`.docx`) · *"Financial Offer"*
     - `quotation` → Excel/Spreadsheet icon (`.xlsx`) · *"Quotation Sheet"*
     - `bom` → PDF icon (`.pdf`) · *"Bill of Materials (BOM)"*
     - `datasheet` → PDF icon (`.pdf`) · *"Datasheets"*
   - Each file card displays filename, human-readable file size (`48 KB`, `3.4 MB`), and **Download** / **Preview** action (uses Supabase Storage signed URL if archived, or refreshes signed link automatically on `410`).
   - Missing file types show a subtle muted state (*"Not included in this submission"*).
3. **Empty State**:
   - Clean placeholder when no offers have been submitted yet (*"Waiting for Presales to press 'Send to Sales' on this lead."*).

### B. Offers / Quotations List (`admin.offers.tsx`, `manager.offers.tsx`, `employee.offers.tsx`)
- Add a **Presales Submissions** tab or badge column showing:
  - Lead name, `all_systems_ready` indicator, count of submitted systems, latest `version`, `submitted_by`, and quick-jump to the lead's **Presales Offers** section.
- Add a **"Create CRM Quotation from Presales Offer"** shortcut button to pre-fill a CRM quotation from the submitted offer metadata.

### C. Notifications & Pipeline Integration
- When a new offer or revision (`version > prev`) is synced, push an in-app notification (`public.notifications`) to the lead owner and manager:
  - *"New Presales Offer (v2) received for {Lead Name} — {System}"*
- On Pipeline board cards (`admin.pipeline.tsx`, `manager.pipeline.tsx`, `employee.pipeline.tsx`), show a small green/amber **Offers Ready** pill when `presales_offers` exist for that lead.

---

## 5. Phased Implementation Checklist

| Phase | Scope | Files |
| --- | --- | --- |
| **Phase 1: DB & Storage** | Create `presales_offers` table, `presales-offers` storage bucket, RLS, and realtime | `supabase/migrations/20261215120000_add_presales_offers.sql` |
| **Phase 2: Sync Service / Proxy** | Build LAN sync worker (or Edge Function + tunnel) using `OFFERS_API_KEY`, polling active leads, archiving files to Storage, and pushing notifications | `scripts/presales-sync/` or `supabase/functions/presales-offers-sync/` |
| **Phase 3: Store & Sync** | Fetch `presales_offers` in `useSupabaseSync.ts` and subscribe to realtime updates | `src/lib/useSupabaseSync.ts`, `src/lib/store.ts` |
| **Phase 4: Lead Details UI** | Build `PresalesOffersCard` component with `all_systems_ready` banner, version toggle, and typed file download cards | `src/components/leads/PresalesOffersCard.tsx`, `src/components/leads/LeadDetailsPage.tsx` |
| **Phase 5: Offers & Pipeline Badges** | Surface readiness badges and Presales submissions tab in Offers & Pipeline views | `src/routes/admin.offers.tsx`, `manager.offers.tsx`, `employee.offers.tsx`, `*.pipeline.tsx` |
