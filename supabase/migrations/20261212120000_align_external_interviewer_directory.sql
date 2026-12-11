begin;

-- Align the external interviewer directory with the recruitment UI.
alter table public.recruitment_external_interviewers
  add column if not exists full_name text,
  add column if not exists normalized_phone text;

update public.recruitment_external_interviewers
set full_name = coalesce(nullif(trim(full_name), ''), name),
    normalized_phone = coalesce(
      nullif(normalized_phone, ''),
      regexp_replace(whatsapp_number, '[^0-9]', '', 'g')
    );

alter table public.recruitment_external_interviewers
  alter column full_name set not null,
  alter column normalized_phone set not null;

create unique index if not exists recruitment_external_interviewers_normalized_phone_uidx
  on public.recruitment_external_interviewers(normalized_phone);

-- Keep the legacy name column compatible with older records/code while the
-- current UI writes full_name.
create or replace function public.sync_recruitment_external_interviewer_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.full_name := coalesce(nullif(trim(new.full_name), ''), nullif(trim(new.name), ''));
  new.name := coalesce(nullif(trim(new.name), ''), new.full_name);
  new.normalized_phone := coalesce(
    nullif(new.normalized_phone, ''),
    regexp_replace(coalesce(new.whatsapp_number, ''), '[^0-9]', '', 'g')
  );
  return new;
end;
$$;

drop trigger if exists trg_sync_recruitment_external_interviewer_fields
  on public.recruitment_external_interviewers;
create trigger trg_sync_recruitment_external_interviewer_fields
before insert or update on public.recruitment_external_interviewers
for each row execute function public.sync_recruitment_external_interviewer_fields();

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
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(interview_id, interviewer_id)
);

alter table public.recruitment_external_interviewers enable row level security;
alter table public.recruitment_interviewer_evaluation_links enable row level security;

drop policy if exists recruitment_external_interviewers_hr_manage
  on public.recruitment_external_interviewers;
create policy recruitment_external_interviewers_hr_manage
on public.recruitment_external_interviewers for all to authenticated
using (exists (
  select 1 from public.user_profiles p
  where p.user_id=(select auth.uid()) and p.is_active=true and p.role in ('admin','hr')
))
with check (exists (
  select 1 from public.user_profiles p
  where p.user_id=(select auth.uid()) and p.is_active=true and p.role in ('admin','hr')
));

drop policy if exists recruitment_evaluation_links_hr_all
  on public.recruitment_interviewer_evaluation_links;
create policy recruitment_evaluation_links_hr_all
on public.recruitment_interviewer_evaluation_links for all to authenticated
using (exists (
  select 1 from public.user_profiles p
  where p.user_id=(select auth.uid()) and p.is_active=true and p.role in ('admin','hr')
))
with check (exists (
  select 1 from public.user_profiles p
  where p.user_id=(select auth.uid()) and p.is_active=true and p.role in ('admin','hr')
));

grant select,insert,update,delete on public.recruitment_external_interviewers,
  public.recruitment_interviewer_evaluation_links to authenticated;

notify pgrst, 'reload schema';
commit;
