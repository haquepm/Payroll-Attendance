begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create or replace function private.accept_recruitment_offer(
  p_offer_id uuid,
  p_application_id uuid,
  p_offer_version_id uuid,
  p_otp_session_id uuid,
  p_expected_otp_hash text,
  p_verified_mobile text,
  p_consent_text_version text,
  p_ip_address inet,
  p_user_agent text,
  p_document_sha256 text,
  p_acceptance_reference text
) returns table(ok boolean, result_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer public.offer_letters%rowtype;
  v_otp public.offer_letter_otp_sessions%rowtype;
  v_now timestamptz := now();
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;

  select * into v_offer
  from public.offer_letters
  where id = p_offer_id and application_id = p_application_id
  for update;

  if not found or v_offer.status <> 'pending_acceptance'
     or v_offer.expires_at is null or v_offer.expires_at <= v_now
     or v_offer.current_version is null then
    return query select false, 'offer_inactive'::text; return;
  end if;

  if not exists (
    select 1 from public.offer_letter_versions
    where id = p_offer_version_id and offer_id = p_offer_id
      and version_number = v_offer.current_version
  ) then
    return query select false, 'version_mismatch'::text; return;
  end if;

  select * into v_otp
  from public.offer_letter_otp_sessions
  where id = p_otp_session_id and offer_id = p_offer_id
    and offer_version_id = p_offer_version_id
  for update;

  if not found or v_otp.status <> 'sent' or v_otp.expires_at <= v_now
     or v_otp.attempt_count >= 5 then
    return query select false, 'otp_expired'::text; return;
  end if;

  if v_otp.otp_hash <> p_expected_otp_hash then
    update public.offer_letter_otp_sessions
    set attempt_count = attempt_count + 1,
        status = case when attempt_count + 1 >= 5 then 'locked' else 'sent' end
    where id = p_otp_session_id;
    return query select false, 'otp_invalid'::text; return;
  end if;

  update public.offer_letter_otp_sessions
  set status = 'verified', verified_at = v_now
  where id = p_otp_session_id and status = 'sent';

  insert into public.offer_letter_acceptances (
    offer_id, offer_version_id, verified_mobile, consent_text_version,
    consent_timestamp, accepted_at, ip_address, user_agent,
    accepted_document_sha256, acceptance_reference
  ) values (
    p_offer_id, p_offer_version_id, p_verified_mobile, p_consent_text_version,
    v_now, v_now, p_ip_address, p_user_agent,
    p_document_sha256, p_acceptance_reference
  );

  update public.offer_letters
  set status = 'accepted', updated_at = v_now
  where id = p_offer_id and status = 'pending_acceptance';

  if not found then
    raise exception 'offer status changed during acceptance';
  end if;

  update public.recruitment_applications
  set stage = 'offer_accepted', updated_at = v_now
  where id = p_application_id;

  return query select true, 'accepted'::text;
end;
$$;

create or replace function private.issue_recruitment_appointment(
  p_application_id uuid,
  p_offer_id uuid,
  p_appointment_number text,
  p_issued_by uuid,
  p_access_token_hash text,
  p_access_token_expires_at timestamptz,
  p_prefilled_snapshot jsonb,
  p_recipient_phone text,
  p_joining_url text
) returns table(appointment_id uuid, joining_form_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer public.offer_letters%rowtype;
  v_appointment_id uuid;
  v_joining_form_id uuid;
  v_now timestamptz := now();
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;

  select * into v_offer
  from public.offer_letters
  where id = p_offer_id and application_id = p_application_id
  for update;

  if not found or v_offer.status <> 'accepted' then
    raise exception 'only an accepted offer can receive an appointment';
  end if;

  if exists (select 1 from public.appointment_letters where offer_id = p_offer_id)
     or exists (select 1 from public.employee_joining_forms where application_id = p_application_id) then
    raise exception 'appointment or joining form already exists';
  end if;

  insert into public.appointment_letters (
    appointment_number, offer_id, status, issued_by, issued_at
  ) values (
    p_appointment_number, p_offer_id, 'issued', p_issued_by, v_now
  ) returning id into v_appointment_id;

  insert into public.employee_joining_forms (
    application_id, offer_id, appointment_id, access_token_hash,
    access_token_expires_at, prefilled_snapshot, status, sent_at
  ) values (
    p_application_id, p_offer_id, v_appointment_id, p_access_token_hash,
    p_access_token_expires_at, coalesce(p_prefilled_snapshot, '{}'::jsonb), 'sent', v_now
  ) returning id into v_joining_form_id;

  update public.recruitment_applications
  set stage = 'appointment_issued', updated_at = v_now
  where id = p_application_id;

  if p_recipient_phone is not null and length(trim(p_recipient_phone)) > 0 then
    insert into public.recruitment_notifications (
      event_type, recipient_type, recipient_reference, recipient_phone,
      idempotency_key, payload
    ) values (
      'joining_form_invitation', 'candidate', p_application_id::text, p_recipient_phone,
      'joining-form:' || p_offer_id::text,
      jsonb_build_object('appointment_number', p_appointment_number,
                         'joining_url', p_joining_url,
                         'expires_in_days', 14)
    );
  end if;

  return query select v_appointment_id, v_joining_form_id;
end;
$$;

revoke all on function private.accept_recruitment_offer(uuid,uuid,uuid,uuid,text,text,text,inet,text,text,text) from public, anon, authenticated;
grant execute on function private.accept_recruitment_offer(uuid,uuid,uuid,uuid,text,text,text,inet,text,text,text) to service_role;
revoke all on function private.issue_recruitment_appointment(uuid,uuid,text,uuid,text,timestamptz,jsonb,text,text) from public, anon, authenticated;
grant execute on function private.issue_recruitment_appointment(uuid,uuid,text,uuid,text,timestamptz,jsonb,text,text) to service_role;

commit;
