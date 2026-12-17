-- Read-only (SELECT only) RLS policies for the anon role used by the Leads Read-Only API (leads-Apis.json)

grant select on public.leads to anon;
grant select on public.attachments to anon;
grant select on public.lead_catalog_items to anon;
grant select on public.catalog_items to anon;
grant select on public.pipeline_stages to anon;
grant select on public.history to anon;
grant select on public.leads_with_departments to anon;

drop policy if exists "leads: anon read" on public.leads;
create policy "leads: anon read"
  on public.leads for select to anon
  using (true);

drop policy if exists "attachments: anon read" on public.attachments;
create policy "attachments: anon read"
  on public.attachments for select to anon
  using (true);

drop policy if exists "lead_catalog_items: anon read" on public.lead_catalog_items;
create policy "lead_catalog_items: anon read"
  on public.lead_catalog_items for select to anon
  using (true);

drop policy if exists "catalog_items: anon read" on public.catalog_items;
create policy "catalog_items: anon read"
  on public.catalog_items for select to anon
  using (true);

drop policy if exists "pipeline_stages: anon read" on public.pipeline_stages;
create policy "pipeline_stages: anon read"
  on public.pipeline_stages for select to anon
  using (true);

drop policy if exists "history: anon read" on public.history;
create policy "history: anon read"
  on public.history for select to anon
  using (true);
