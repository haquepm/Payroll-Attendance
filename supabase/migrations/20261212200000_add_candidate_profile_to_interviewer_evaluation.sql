begin;

create or replace function public.get_external_interviewer_evaluation(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_link public.recruitment_interviewer_evaluation_links%rowtype;
  v_result jsonb;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return null;
  end if;

  select * into v_link
  from public.recruitment_interviewer_evaluation_links
  where token_hash = p_token_hash
  limit 1;

  if not found or v_link.status <> 'sent' or v_link.expires_at <= now() then
    return null;
  end if;

  select jsonb_build_object(
    'interviewer', ei.full_name,
    'candidate', c.full_name,
    'position', o.title,
    'location', c.address,
    'qualification', c.qualification,
    'total_experience', c.total_experience,
    'current_employer', c.current_employer,
    'current_salary', c.current_salary,
    'expected_salary', c.expected_salary,
    'notice_period_days', c.notice_period_days,
    'round', i.round_number,
    'scheduled_at', i.scheduled_at,
    'mode', i.interview_mode,
    'venue', i.venue,
    'meeting_url', i.meeting_url
  ) into v_result
  from public.recruitment_interviews i
  join public.recruitment_external_interviewers ei on ei.id = v_link.interviewer_id
  join public.recruitment_applications a on a.id = i.application_id
  join public.recruitment_candidates c on c.id = a.candidate_id
  left join public.recruitment_openings o on o.id = a.opening_id
  where i.id = v_link.interview_id;

  return v_result;
end;
$$;

commit;
