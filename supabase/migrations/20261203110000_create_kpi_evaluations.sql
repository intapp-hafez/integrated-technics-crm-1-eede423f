-- Create kpi_evaluations table for Sector Manager General Performance, L&D, and Sales Director Evaluations
create table if not exists public.kpi_evaluations (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  period text not null default 'full_year',
  year integer not null default extract(year from now())::integer,
  general_scores jsonb not null default '{}'::jsonb,
  learning_data jsonb not null default '{}'::jsonb,
  director_rating integer check (director_rating between 1 and 5),
  director_notes text,
  evaluated_by uuid references public.profiles(id) on delete set null,
  director_evaluated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kpi_evaluations_emp_period_year_key unique (employee_id, period, year)
);

alter table public.kpi_evaluations enable row level security;

drop policy if exists "Authenticated users can read kpi_evaluations" on public.kpi_evaluations;
create policy "Authenticated users can read kpi_evaluations"
  on public.kpi_evaluations
  for select
  to authenticated
  using (true);

drop policy if exists "Admins and managers can insert kpi_evaluations" on public.kpi_evaluations;
create policy "Admins and managers can insert kpi_evaluations"
  on public.kpi_evaluations
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.role in ('admin', 'manager')
    )
  );

drop policy if exists "Admins and managers can update kpi_evaluations" on public.kpi_evaluations;
create policy "Admins and managers can update kpi_evaluations"
  on public.kpi_evaluations
  for update
  to authenticated
  using (
    exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.role in ('admin', 'manager')
    )
  )
  with check (
    exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid()
        and ur.role in ('admin', 'manager')
    )
  );
