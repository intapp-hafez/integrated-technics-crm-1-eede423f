-- Presales Offers cache & storage table for CRM Lead Details integration
create table if not exists public.presales_offers (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  system_name text not null,
  systems text[] not null default '{}',
  project_name text,
  version int not null default 1,
  is_latest boolean not null default true,
  status text not null default 'submitted',
  submitted_at timestamptz not null default now(),
  submitted_by text,
  all_systems_ready boolean not null default false,
  files jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default now(),
  constraint presales_offers_lead_system_version_uniq unique (lead_id, system_name, version)
);

create index if not exists presales_offers_lead_idx
  on public.presales_offers(lead_id, is_latest, submitted_at desc);

alter table public.presales_offers enable row level security;

drop policy if exists "presales_offers: read" on public.presales_offers;
create policy "presales_offers: read"
  on public.presales_offers for select to authenticated
  using (true);

drop policy if exists "presales_offers: admin presales write" on public.presales_offers;
create policy "presales_offers: admin presales write"
  on public.presales_offers for all to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'presales')
  )
  with check (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'presales')
  );

alter publication supabase_realtime add table public.presales_offers;

-- Private storage bucket for archived Presales offer files
insert into storage.buckets (id, name, public)
values ('presales-offers', 'presales-offers', false)
on conflict (id) do nothing;

drop policy if exists "presales-offers: authenticated read" on storage.objects;
create policy "presales-offers: authenticated read"
  on storage.objects for select to authenticated
  using (bucket_id = 'presales-offers');

drop policy if exists "presales-offers: admin presales write" on storage.objects;
create policy "presales-offers: admin presales write"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'presales-offers'
    and (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'presales'))
  );
