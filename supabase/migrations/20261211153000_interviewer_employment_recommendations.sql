-- Interviewers submit their proposed employment terms with their individual evaluation.
alter table public.recruitment_evaluations
  add column if not exists proposed_designation text,
  add column if not exists proposed_salary numeric(12,2) check (proposed_salary is null or proposed_salary >= 0),
  add column if not exists probation_required boolean,
  add column if not exists probation_months integer,
  add column if not exists proposed_department text,
  add column if not exists proposed_project_name text,
  add column if not exists proposed_joining_date date,
  add column if not exists reporting_authority text,
  add column if not exists proposed_conditions text,
  add constraint recruitment_evaluations_probation_check
    check (probation_required is distinct from true or probation_months > 0);
