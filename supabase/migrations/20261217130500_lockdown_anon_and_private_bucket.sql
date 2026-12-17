-- Phase B (Cutover Lockdown): Run ONLY AFTER the Presales sync script has switched
-- from anon to an authenticated sync user JWT.

drop policy if exists "leads: anon read" on public.leads;
drop policy if exists "attachments: anon read" on public.attachments;
drop policy if exists "lead_catalog_items: anon read" on public.lead_catalog_items;
drop policy if exists "catalog_items: anon read" on public.catalog_items;
drop policy if exists "pipeline_stages: anon read" on public.pipeline_stages;
drop policy if exists "history: anon read" on public.history;

revoke select on public.leads from anon;
revoke select on public.attachments from anon;
revoke select on public.lead_catalog_items from anon;
revoke select on public.catalog_items from anon;
revoke select on public.pipeline_stages from anon;
revoke select on public.history from anon;
revoke select on public.leads_with_departments from anon;

-- Make lead-attachments bucket private (CRM UI already uses createSignedUrl)
update storage.buckets
set public = false
where id = 'lead-attachments';

drop policy if exists "Public Access" on storage.objects;
drop policy if exists "lead-attachments: auth read" on storage.objects;
create policy "lead-attachments: auth read"
  on storage.objects for select to authenticated
  using (bucket_id = 'lead-attachments');
