-- 1) Add department ('AV' or 'LC') to public.catalog_items (Systems table)
alter table public.catalog_items
  add column if not exists department text check (department in ('AV', 'LC'));

-- 2) Add dedicated qualified_at timestamp to public.leads
alter table public.leads
  add column if not exists qualified_at timestamptz;

-- Stamp qualified_at only when status transitions to 'qualified'
create or replace function public.set_lead_qualified_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'qualified' and (tg_op = 'INSERT' or old.status is distinct from 'qualified') then
    new.qualified_at := coalesce(new.qualified_at, now());
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_lead_qualified_at on public.leads;
create trigger trg_set_lead_qualified_at
  before insert or update of status on public.leads
  for each row execute function public.set_lead_qualified_at();

-- 3) Optional read-only view exposing computed departments per lead
create or replace view public.leads_with_departments
with (security_invoker = true) as
select
  l.*,
  coalesce(
    array_agg(distinct ci.department) filter (where ci.department is not null),
    '{}'
  ) as departments
from public.leads l
left join public.lead_catalog_items lci on lci.lead_id = l.id
left join public.catalog_items ci on ci.id = lci.catalog_item_id
group by l.id;

grant select on public.leads_with_departments to authenticated;
