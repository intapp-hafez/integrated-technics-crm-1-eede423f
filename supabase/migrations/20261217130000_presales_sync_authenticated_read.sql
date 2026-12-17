-- Phase A (Zero-Downtime): Ensure authenticated / presales sync user can read all required tables
-- Run this FIRST, then switch the Presales sync script from anon to an authenticated sync user JWT.

grant select on public.leads to authenticated;
grant select on public.attachments to authenticated;
grant select on public.profiles to authenticated;
grant select on public.lead_catalog_items to authenticated;
grant select on public.catalog_items to authenticated;
grant select on public.pipeline_stages to authenticated;
grant select on public.leads_with_departments to authenticated;

drop policy if exists "attachments: authenticated read" on public.attachments;
create policy "attachments: authenticated read"
  on public.attachments for select to authenticated
  using (true);

drop policy if exists "profiles: authenticated read" on public.profiles;
create policy "profiles: authenticated read"
  on public.profiles for select to authenticated
  using (true);

drop policy if exists "lead_catalog_items: authenticated read" on public.lead_catalog_items;
create policy "lead_catalog_items: authenticated read"
  on public.lead_catalog_items for select to authenticated
  using (true);

drop policy if exists "catalog_items: authenticated read" on public.catalog_items;
create policy "catalog_items: authenticated read"
  on public.catalog_items for select to authenticated
  using (true);

drop policy if exists "pipeline_stages: authenticated read" on public.pipeline_stages;
create policy "pipeline_stages: authenticated read"
  on public.pipeline_stages for select to authenticated
  using (true);
