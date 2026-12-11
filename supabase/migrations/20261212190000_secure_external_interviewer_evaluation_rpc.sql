begin;

-- Public evaluation links are bearer-token capabilities. Only the SHA-256 token
-- hash is accepted; the raw token is never stored or passed to the database.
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

create or replace function public.submit_external_interviewer_evaluation(
  p_token_hash text,
  p_evaluation jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_link public.recruitment_interviewer_evaluation_links%rowtype;
  v_updated_id uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('status','invalid');
  end if;

  select * into v_link
  from public.recruitment_interviewer_evaluation_links
  where token_hash = p_token_hash
  for update;

  if not found then
    return jsonb_build_object('status','invalid');
  end if;
  if v_link.status = 'submitted' then
    return jsonb_build_object('status','submitted');
  end if;
  if v_link.status <> 'sent' or v_link.expires_at <= now() then
    return jsonb_build_object('status','expired');
  end if;

  update public.recruitment_interviewer_evaluation_links
  set evaluation = p_evaluation,
      status = 'submitted',
      submitted_at = now()
  where id = v_link.id
    and status = 'sent'
    and expires_at > now()
  returning id into v_updated_id;

  if v_updated_id is null then
    return jsonb_build_object('status','submitted');
  end if;
  return jsonb_build_object('status','success');
end;
$$;

revoke all on function public.get_external_interviewer_evaluation(text) from public;
revoke all on function public.submit_external_interviewer_evaluation(text,jsonb) from public;
grant execute on function public.get_external_interviewer_evaluation(text) to anon, authenticated;
grant execute on function public.submit_external_interviewer_evaluation(text,jsonb) to anon, authenticated;

commit;
