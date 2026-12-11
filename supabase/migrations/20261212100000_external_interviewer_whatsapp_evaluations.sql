begin;

create table if not exists public.recruitment_external_interviewers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  whatsapp_number text not null,
  normalized_phone text not null unique,
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recruitment_interviewer_evaluation_links (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references public.recruitment_interviews(id) on delete cascade,
  interviewer_id uuid not null references public.recruitment_external_interviewers(id),
  token_hash text not null unique,
  expires_at timestamptz not null,
  status text not null default 'sent' check (status in ('sent','submitted','revoked','expired')),
  sent_at timestamptz not null default now(),
  submitted_at timestamptz,
  evaluation jsonb,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(interview_id,interviewer_id)
);

alter table public.recruitment_external_interviewers enable row level security;
alter table public.recruitment_interviewer_evaluation_links enable row level security;

create policy recruitment_external_interviewers_hr_all on public.recruitment_external_interviewers
for all to authenticated
using (exists(select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr')))
with check (exists(select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr')));

create policy recruitment_evaluation_links_hr_all on public.recruitment_interviewer_evaluation_links
for all to authenticated
using (exists(select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr')))
with check (exists(select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr')));

grant select,insert,update,delete on public.recruitment_external_interviewers,public.recruitment_interviewer_evaluation_links to authenticated;
commit;