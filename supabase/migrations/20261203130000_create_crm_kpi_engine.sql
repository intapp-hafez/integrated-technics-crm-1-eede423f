-- CRM Performance Management -> KPI Metrics & Evaluation Engine
-- Workflow: Create -> Assign -> Evaluate -> Submit -> Review -> Approve -> Publish to Employee

create table if not exists public.crm_kpi_metrics (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  short_bio text not null,
  category text not null default 'Sales',
  period_types text[] not null default array['Monthly'],
  value_type text not null check (value_type in ('count', 'scale', 'percentage')),
  min_value numeric not null default 0,
  max_value numeric not null default 100,
  scale_step numeric not null default 1,
  scale_labels jsonb not null default '{}'::jsonb,
  unit text,
  target_value numeric not null default 100,
  default_weight numeric not null default 20,
  direction text not null default 'higher' check (direction in ('higher', 'lower')),
  scoring_method text not null default 'target_ratio' check (scoring_method in ('target_ratio', 'scale_norm', 'threshold')),
  achievement_cap numeric not null default 100,
  data_source text not null default 'manual' check (data_source in ('manual', 'crm_derived')),
  require_comment boolean not null default false,
  require_evidence boolean not null default false,
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  version integer not null default 1,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.crm_kpi_periods (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  period_type text not null default 'Monthly',
  start_date date not null,
  end_date date not null,
  submission_open timestamptz,
  submission_close timestamptz,
  review_deadline timestamptz,
  status text not null default 'open' check (status in ('upcoming', 'open', 'closed', 'archived')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint crm_kpi_periods_dates_chk check (end_date >= start_date)
);

create table if not exists public.crm_kpi_assignments (
  id uuid primary key default gen_random_uuid(),
  metric_id uuid not null references public.crm_kpi_metrics(id) on delete restrict,
  period_id uuid not null references public.crm_kpi_periods(id) on delete restrict,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  manager_id uuid references public.profiles(id) on delete set null,
  target_override numeric,
  weight_override numeric,
  metric_snapshot jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint crm_kpi_assignments_unique unique (metric_id, period_id, employee_id)
);

create table if not exists public.crm_kpi_evaluations (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  manager_id uuid references public.profiles(id) on delete set null,
  period_id uuid not null references public.crm_kpi_periods(id) on delete restrict,
  revision_number integer not null default 1,
  status text not null default 'not_started' check (
    status in ('not_started', 'draft', 'submitted', 'under_review', 'returned', 'rejected', 'approved', 'archived')
  ),
  overall_score numeric,
  classification text,
  manager_feedback text,
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  published_to_employee boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint crm_kpi_evaluations_emp_period_unique unique (employee_id, period_id)
);

create table if not exists public.crm_kpi_evaluation_items (
  id uuid primary key default gen_random_uuid(),
  evaluation_id uuid not null references public.crm_kpi_evaluations(id) on delete cascade,
  assignment_id uuid references public.crm_kpi_assignments(id) on delete set null,
  metric_id uuid not null references public.crm_kpi_metrics(id) on delete restrict,
  metric_snapshot jsonb not null default '{}'::jsonb,
  target_snapshot numeric not null default 0,
  weight_snapshot numeric not null default 0,
  actual_value numeric,
  normalized_score numeric,
  is_na boolean not null default false,
  na_reason text,
  manager_comment text,
  evidence_note text,
  updated_at timestamptz not null default now(),
  constraint crm_kpi_eval_items_unique unique (evaluation_id, metric_id)
);

create table if not exists public.crm_kpi_review_actions (
  id uuid primary key default gen_random_uuid(),
  evaluation_id uuid not null references public.crm_kpi_evaluations(id) on delete cascade,
  revision_number integer not null default 1,
  reviewer_id uuid references public.profiles(id) on delete set null,
  action text not null check (action in ('submitted', 'approved', 'returned', 'rejected', 'reopened')),
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_crm_kpi_assignments_emp_period on public.crm_kpi_assignments (employee_id, period_id);
create index if not exists idx_crm_kpi_evaluations_status on public.crm_kpi_evaluations (status, period_id);
create index if not exists idx_crm_kpi_evaluations_emp on public.crm_kpi_evaluations (employee_id);

-- Row Level Security
alter table public.crm_kpi_metrics enable row level security;
alter table public.crm_kpi_periods enable row level security;
alter table public.crm_kpi_assignments enable row level security;
alter table public.crm_kpi_evaluations enable row level security;
alter table public.crm_kpi_evaluation_items enable row level security;
alter table public.crm_kpi_review_actions enable row level security;

-- Metrics & Periods: Admin write, authenticated read
drop policy if exists "Read kpi metrics" on public.crm_kpi_metrics;
create policy "Read kpi metrics" on public.crm_kpi_metrics for select to authenticated using (true);

drop policy if exists "Admin manage kpi metrics" on public.crm_kpi_metrics;
create policy "Admin manage kpi metrics" on public.crm_kpi_metrics for all to authenticated
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin'))
  with check (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin'));

drop policy if exists "Read kpi periods" on public.crm_kpi_periods;
create policy "Read kpi periods" on public.crm_kpi_periods for select to authenticated using (true);

drop policy if exists "Admin manage kpi periods" on public.crm_kpi_periods;
create policy "Admin manage kpi periods" on public.crm_kpi_periods for all to authenticated
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin'))
  with check (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin'));

-- Assignments: Admin write; Managers/Employees read scoped
drop policy if exists "Scoped read kpi assignments" on public.crm_kpi_assignments;
create policy "Scoped read kpi assignments" on public.crm_kpi_assignments for select to authenticated
  using (
    exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin')
    or exists (
      select 1 from public.profiles p
      where p.user_id = auth.uid()
        and (p.id = crm_kpi_assignments.employee_id or p.id = crm_kpi_assignments.manager_id)
    )
  );

drop policy if exists "Admin manage kpi assignments" on public.crm_kpi_assignments;
create policy "Admin manage kpi assignments" on public.crm_kpi_assignments for all to authenticated
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin'))
  with check (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin'));

-- Evaluations: Employees ONLY see published approved/archived; Managers see their team; Admins see all
drop policy if exists "Scoped read kpi evaluations" on public.crm_kpi_evaluations;
create policy "Scoped read kpi evaluations" on public.crm_kpi_evaluations for select to authenticated
  using (
    exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin')
    or exists (
      select 1 from public.profiles p
      where p.user_id = auth.uid()
        and (
          p.id = crm_kpi_evaluations.manager_id
          or (
            p.id = crm_kpi_evaluations.employee_id
            and crm_kpi_evaluations.published_to_employee = true
            and crm_kpi_evaluations.status in ('approved', 'archived')
          )
        )
    )
  );

drop policy if exists "Manager and admin write kpi evaluations" on public.crm_kpi_evaluations;
create policy "Manager and admin write kpi evaluations" on public.crm_kpi_evaluations for all to authenticated
  using (
    exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin')
    or (
      exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'manager')
      and exists (
        select 1 from public.profiles mgr
        join public.profiles emp on emp.id = crm_kpi_evaluations.employee_id
        where mgr.user_id = auth.uid() and emp.manager_id = mgr.id
      )
      and crm_kpi_evaluations.status in ('not_started', 'draft', 'submitted', 'returned')
      and crm_kpi_evaluations.published_to_employee = false
    )
  )
  with check (
    exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'admin')
    or (
      exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = 'manager')
      and exists (
        select 1 from public.profiles mgr
        join public.profiles emp on emp.id = crm_kpi_evaluations.employee_id
        where mgr.user_id = auth.uid() and emp.manager_id = mgr.id
      )
      and crm_kpi_evaluations.status in ('not_started', 'draft', 'submitted', 'returned')
      and crm_kpi_evaluations.published_to_employee = false
    )
  );

drop policy if exists "Scoped read kpi evaluation items" on public.crm_kpi_evaluation_items;
create policy "Scoped read kpi evaluation items" on public.crm_kpi_evaluation_items for select to authenticated
  using (
    exists (
      select 1 from public.crm_kpi_evaluations ev
      where ev.id = crm_kpi_evaluation_items.evaluation_id
    )
  );

drop policy if exists "Manager and admin write kpi evaluation items" on public.crm_kpi_evaluation_items;
create policy "Manager and admin write kpi evaluation items" on public.crm_kpi_evaluation_items for all to authenticated
  using (
    exists (
      select 1 from public.crm_kpi_evaluations ev
      where ev.id = crm_kpi_evaluation_items.evaluation_id
    )
  )
  with check (
    exists (
      select 1 from public.crm_kpi_evaluations ev
      where ev.id = crm_kpi_evaluation_items.evaluation_id
    )
  );

drop policy if exists "Read kpi review actions" on public.crm_kpi_review_actions;
create policy "Read kpi review actions" on public.crm_kpi_review_actions for select to authenticated
  using (
    exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in ('admin', 'manager'))
  );

drop policy if exists "Insert kpi review actions" on public.crm_kpi_review_actions;
create policy "Insert kpi review actions" on public.crm_kpi_review_actions for insert to authenticated
  with check (
    exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in ('admin', 'manager'))
  );
