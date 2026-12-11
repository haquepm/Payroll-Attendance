-- Crescent Contractors complete recruitment and onboarding foundation.
-- This migration only creates the schema and access boundaries. No existing employee records are modified.

begin;

alter table public.user_profiles
  drop constraint if exists user_profiles_role_check;
alter table public.user_profiles
  add constraint user_profiles_role_check
  check (role = any (array['admin','hr','accounts','management','interviewer']::text[]));

create table if not exists public.recruitment_openings (
  id uuid primary key default gen_random_uuid(),
  opening_number text not null unique,
  title text not null,
  department text not null,
  employment_type text not null default 'full_time',
  vacancies_total integer not null check (vacancies_total > 0),
  qualification text not null,
  specialisation text,
  experience_min numeric(4,1) not null default 0 check (experience_min >= 0),
  experience_max numeric(4,1),
  salary_min numeric(12,2),
  salary_max numeric(12,2),
  project_id uuid,
  project_name text,
  job_description text,
  required_skills text[],
  opening_date date not null default current_date,
  closing_date date,
  status text not null default 'draft' check (status in ('draft','open','on_hold','closed','cancelled')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (experience_max is null or experience_max >= experience_min),
  check (salary_max is null or salary_min is null or salary_max >= salary_min),
  check (closing_date is null or closing_date >= opening_date)
);

create table if not exists public.recruitment_candidates (
  id uuid primary key default gen_random_uuid(),
  candidate_number text not null unique,
  full_name text not null,
  mobile_number text not null,
  whatsapp_number text,
  email text,
  address text,
  qualification text,
  specialisation text,
  institution text,
  total_experience numeric(4,1),
  current_employer text,
  current_designation text,
  current_salary numeric(12,2),
  expected_salary numeric(12,2),
  notice_period_days integer,
  resume_storage_path text,
  source text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recruitment_applications (
  id uuid primary key default gen_random_uuid(),
  application_number text not null unique,
  opening_id uuid not null references public.recruitment_openings(id),
  candidate_id uuid not null references public.recruitment_candidates(id),
  stage text not null default 'registered' check (stage in ('registered','shortlisted','interview_scheduled','interviewed','evaluation_pending','management_review','selected','rejected','on_hold','offer_issued','offer_accepted','appointment_issued','joining_pending','joined','withdrawn')),
  hr_remarks text,
  applied_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (opening_id,candidate_id)
);

create table if not exists public.recruitment_interviews (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.recruitment_applications(id),
  round_number integer not null default 1 check (round_number > 0),
  interview_mode text not null default 'physical' check (interview_mode in ('physical','online')),
  scheduled_at timestamptz not null,
  venue text,
  meeting_url text,
  candidate_response text not null default 'pending' check (candidate_response in ('pending','accepted','declined','reschedule_requested')),
  attendance_status text not null default 'scheduled' check (attendance_status in ('scheduled','reported','not_reported','rescheduled','cancelled')),
  invitation_token_hash text,
  invitation_expires_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recruitment_interviewers (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references public.recruitment_interviews(id) on delete cascade,
  interviewer_user_id uuid not null references auth.users(id),
  assigned_by uuid not null references auth.users(id),
  assigned_at timestamptz not null default now(),
  unique (interview_id,interviewer_user_id)
);

create table if not exists public.recruitment_evaluations (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references public.recruitment_interviews(id),
  interviewer_user_id uuid not null references auth.users(id),
  technical_rating smallint check (technical_rating between 1 and 5),
  experience_rating smallint check (experience_rating between 1 and 5),
  communication_rating smallint check (communication_rating between 1 and 5),
  problem_solving_rating smallint check (problem_solving_rating between 1 and 5),
  suitability_rating smallint check (suitability_rating between 1 and 5),
  strengths text,
  concerns text,
  remarks text,
  recommendation text not null check (recommendation in ('recommended','not_recommended','hold')),
  submitted_at timestamptz not null default now(),
  revision_number integer not null default 1,
  supersedes_id uuid references public.recruitment_evaluations(id),
  unique (interview_id,interviewer_user_id,revision_number)
);

create table if not exists public.recruitment_employment_recommendations (
  id uuid primary key default gen_random_uuid(),
  evaluation_id uuid not null unique references public.recruitment_evaluations(id),
  designation text not null,
  proposed_salary numeric(12,2) not null check (proposed_salary >= 0),
  probation_required boolean not null default false,
  probation_months integer,
  department text not null,
  project_id uuid,
  project_name text,
  reporting_authority text,
  proposed_joining_date date,
  additional_conditions text,
  created_at timestamptz not null default now(),
  check ((probation_required and probation_months > 0) or (not probation_required and probation_months is null))
);

create table if not exists public.recruitment_management_approvals (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.recruitment_applications(id),
  decision text not null check (decision in ('selected','rejected','hold','further_interview')),
  approved_designation text,
  approved_salary numeric(12,2),
  probation_required boolean,
  probation_months integer,
  department text,
  project_id uuid,
  project_name text,
  reporting_authority text,
  joining_date date,
  conditions text,
  decision_notes text,
  decided_by uuid not null references auth.users(id),
  decided_at timestamptz not null default now(),
  supersedes_id uuid references public.recruitment_management_approvals(id),
  check ((probation_required is distinct from true) or probation_months > 0)
);

create table if not exists public.recruitment_documents (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.recruitment_candidates(id),
  application_id uuid references public.recruitment_applications(id),
  document_type text not null,
  storage_path text not null,
  file_name text not null,
  mime_type text,
  sha256 text,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.offer_letters (
  id uuid primary key default gen_random_uuid(),
  offer_number text not null unique,
  application_id uuid not null references public.recruitment_applications(id),
  approval_id uuid not null references public.recruitment_management_approvals(id),
  status text not null default 'draft' check (status in ('draft','issued','pending_acceptance','accepted','expired','withdrawn','delivery_failed','superseded')),
  issued_by uuid references auth.users(id),
  issued_at timestamptz,
  expires_at timestamptz,
  signing_token_hash text,
  original_pdf_path text,
  current_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.offer_letter_versions (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offer_letters(id) on delete cascade,
  version_number integer not null,
  approved_terms_snapshot jsonb not null,
  pdf_storage_path text,
  document_sha256 text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (offer_id,version_number)
);

create table if not exists public.offer_letter_otp_sessions (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offer_letters(id),
  offer_version_id uuid not null references public.offer_letter_versions(id),
  recipient_phone text not null,
  otp_hash text not null,
  expires_at timestamptz not null,
  attempt_count integer not null default 0 check (attempt_count between 0 and 5),
  last_sent_at timestamptz not null default now(),
  provider_message_id text,
  status text not null default 'sent' check (status in ('sent','verified','expired','locked','failed')),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.offer_letter_acceptances (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null unique references public.offer_letters(id),
  offer_version_id uuid not null references public.offer_letter_versions(id),
  verified_mobile text not null,
  consent_text_version text not null,
  consent_timestamp timestamptz not null,
  accepted_at timestamptz not null default now(),
  ip_address inet,
  user_agent text,
  accepted_document_sha256 text,
  acceptance_reference text not null unique
);

create table if not exists public.appointment_letters (
  id uuid primary key default gen_random_uuid(),
  appointment_number text not null unique,
  offer_id uuid not null unique references public.offer_letters(id),
  status text not null default 'draft' check (status in ('draft','issued','superseded','withdrawn')),
  pdf_storage_path text,
  document_sha256 text,
  issued_by uuid references auth.users(id),
  issued_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.employee_joining_forms (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.recruitment_applications(id),
  offer_id uuid not null references public.offer_letters(id),
  appointment_id uuid references public.appointment_letters(id),
  access_token_hash text,
  access_token_expires_at timestamptz,
  prefilled_snapshot jsonb not null default '{}'::jsonb,
  submitted_data jsonb,
  status text not null default 'not_sent' check (status in ('not_sent','sent','submitted','correction_requested','verified','employee_created')),
  sent_at timestamptz,
  submitted_at timestamptz,
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  employee_id uuid references public.employee_master(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id)
);

create table if not exists public.recruitment_notifications (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  recipient_type text not null check (recipient_type in ('candidate','interviewer','hr','management','employee')),
  recipient_reference text,
  recipient_phone text,
  provider text not null default 'openwa' check (provider in ('openwa','meta')),
  provider_message_id text,
  status text not null default 'queued' check (status in ('queued','processing','accepted','sent','delivered','read','failed')),
  idempotency_key text not null unique,
  payload jsonb not null default '{}'::jsonb,
  error_message text,
  attempt_count integer not null default 0,
  sent_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recruitment_audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id),
  entity_type text not null,
  entity_id text not null,
  action text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists recruitment_openings_status_idx on public.recruitment_openings(status,opening_date desc);
create index if not exists recruitment_candidates_mobile_idx on public.recruitment_candidates(mobile_number);
create index if not exists recruitment_applications_opening_stage_idx on public.recruitment_applications(opening_id,stage);
create index if not exists recruitment_interviews_schedule_idx on public.recruitment_interviews(scheduled_at,attendance_status);
create index if not exists recruitment_interviewers_user_idx on public.recruitment_interviewers(interviewer_user_id);
create index if not exists recruitment_evaluations_interview_idx on public.recruitment_evaluations(interview_id,submitted_at);
create index if not exists recruitment_approvals_application_idx on public.recruitment_management_approvals(application_id,decided_at desc);
create index if not exists offer_letters_application_idx on public.offer_letters(application_id);
create index if not exists recruitment_notifications_status_idx on public.recruitment_notifications(status,created_at);

do $$
declare t text;
begin
  foreach t in array array[
    'recruitment_openings','recruitment_candidates','recruitment_applications',
    'recruitment_interviews','recruitment_interviewers','recruitment_evaluations',
    'recruitment_employment_recommendations','recruitment_management_approvals',
    'recruitment_documents','offer_letters','offer_letter_versions',
    'offer_letter_otp_sessions','offer_letter_acceptances','appointment_letters',
    'employee_joining_forms','recruitment_notifications','recruitment_audit_logs'
  ] loop
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

-- HR/Admin can manage recruitment records. Management can review and record final decisions.
do $$
declare t text;
begin
  foreach t in array array[
    'recruitment_openings','recruitment_candidates','recruitment_applications',
    'recruitment_interviews','recruitment_interviewers','recruitment_evaluations',
    'recruitment_employment_recommendations','recruitment_documents',
    'offer_letters','offer_letter_versions','offer_letter_acceptances',
    'appointment_letters','employee_joining_forms'
  ] loop
    execute format(
      'create policy %I on public.%I for all to authenticated using (exists (select 1 from public.user_profiles p where p.user_id = (select auth.uid()) and p.is_active and p.role in (''admin'',''hr''))) with check (exists (select 1 from public.user_profiles p where p.user_id = (select auth.uid()) and p.is_active and p.role in (''admin'',''hr'')))',
      t || '_hr_admin_all', t
    );
  end loop;
end $$;

create policy recruitment_openings_management_read on public.recruitment_openings
for select to authenticated using (
  exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role='management')
);
create policy recruitment_applications_management_read on public.recruitment_applications
for select to authenticated using (
  exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role='management')
);
create policy recruitment_interviews_management_read on public.recruitment_interviews
for select to authenticated using (
  exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role='management')
);
create policy recruitment_evaluations_management_read on public.recruitment_evaluations
for select to authenticated using (
  exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role='management')
);
create policy recruitment_recommendations_management_read on public.recruitment_employment_recommendations
for select to authenticated using (
  exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role='management')
);
create policy recruitment_approvals_management_all on public.recruitment_management_approvals
for all to authenticated
using (exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','management')))
with check (exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','management')));

create policy recruitment_candidates_management_read on public.recruitment_candidates
for select to authenticated using (
  exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role='management')
);
create policy recruitment_candidates_interviewer_read on public.recruitment_candidates
for select to authenticated using (
  exists (
    select 1
    from public.recruitment_applications a
    join public.recruitment_interviews v on v.application_id=a.id
    join public.recruitment_interviewers i on i.interview_id=v.id
    where a.candidate_id=recruitment_candidates.id and i.interviewer_user_id=(select auth.uid())
  )
);
create policy recruitment_applications_interviewer_read on public.recruitment_applications
for select to authenticated using (
  exists (
    select 1 from public.recruitment_interviews v
    join public.recruitment_interviewers i on i.interview_id=v.id
    where v.application_id=recruitment_applications.id and i.interviewer_user_id=(select auth.uid())
  )
);
create policy recruitment_interviews_interviewer_read on public.recruitment_interviews
for select to authenticated using (
  exists (select 1 from public.recruitment_interviewers i where i.interview_id=recruitment_interviews.id and i.interviewer_user_id=(select auth.uid()))
);
create policy recruitment_approvals_hr_read on public.recruitment_management_approvals
for select to authenticated using (
  exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr'))
);

-- HR may queue candidate/interviewer messages but cannot read OTPs or bearer links
-- stored in notification payloads. Delivery workers use the service role.
create policy recruitment_notifications_hr_insert on public.recruitment_notifications
for insert to authenticated with check (
  exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr'))
);

create policy recruitment_interviewer_assignments_read on public.recruitment_interviewers
for select to authenticated using (
  interviewer_user_id=(select auth.uid())
  or exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr','management'))
);
create policy recruitment_interviewer_evaluations_read on public.recruitment_evaluations
for select to authenticated using (
  interviewer_user_id=(select auth.uid())
  or exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr','management'))
);
create policy recruitment_interviewer_evaluations_insert on public.recruitment_evaluations
for insert to authenticated with check (
  interviewer_user_id=(select auth.uid())
  and exists (
    select 1 from public.recruitment_interviewers i
    join public.recruitment_interviews v on v.id=i.interview_id
    where i.interview_id=recruitment_evaluations.interview_id
      and i.interviewer_user_id=(select auth.uid())
      and v.attendance_status='reported'
  )
);

create policy recruitment_audit_logs_read on public.recruitment_audit_logs
for select to authenticated using (
  exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr','management'))
);
create policy recruitment_audit_logs_insert on public.recruitment_audit_logs
for insert to authenticated with check (
  actor_user_id=(select auth.uid())
  and exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr','management','interviewer'))
);

grant select, insert, update, delete on
  public.recruitment_openings, public.recruitment_candidates, public.recruitment_applications,
  public.recruitment_interviews, public.recruitment_interviewers, public.recruitment_evaluations,
  public.recruitment_employment_recommendations, public.recruitment_management_approvals,
  public.recruitment_documents, public.offer_letters, public.offer_letter_versions,
  public.offer_letter_acceptances, public.appointment_letters,
  public.employee_joining_forms, public.recruitment_audit_logs
to authenticated;
grant insert on public.recruitment_notifications to authenticated;
grant usage, select on all sequences in schema public to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('recruitment-documents','recruitment-documents',false,15728640,
  array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy recruitment_storage_hr_admin_all on storage.objects
for all to authenticated
using (
  bucket_id='recruitment-documents'
  and exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr'))
)
with check (
  bucket_id='recruitment-documents'
  and exists (select 1 from public.user_profiles p where p.user_id=(select auth.uid()) and p.is_active and p.role in ('admin','hr'))
);

commit;