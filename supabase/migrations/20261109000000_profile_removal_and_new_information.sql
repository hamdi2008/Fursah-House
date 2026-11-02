-- D2: "Remove profile" — an admin removes a founder's profile without restricting the account.
--   * The profile is hidden, and with it every item (items need a presentable owner, §3 visibility
--     rule). Each item keeps its own record, publication and moderation status, untouched.
--   * Restoring the profile brings back only items that weren't removed separately. Reinstating
--     or lifting other decisions never un-removes the profile. It can be reconsidered like any
--     removal (the stale-decision guard applies).
-- D4: after a reconsideration request is upheld, the founder may send one more request with
--   substantial new information. It references the same immutable decision; reversal is still
--   refused when a newer decision has replaced it.

alter table public.moderation_state drop constraint moderation_state_target_type_check;
alter table public.moderation_state add constraint moderation_state_target_type_check
  check (target_type in ('founder', 'project', 'opportunity'));

---------------------------------------------------------------------------------------------------
-- D2: decisions on profiles
---------------------------------------------------------------------------------------------------

-- One transaction: decision + state + optional report resolution + activity + founder email.
create or replace function public.admin_decide(
  p_action text, p_target_type text, p_target_id uuid,
  p_reason text, p_internal_note text, p_report_id uuid, p_resolve_report boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  aid uuid := private.require_admin();
  owner uuid;
  label text;
  revision uuid;
  hold public.publishing_holds%rowtype;
  st public.moderation_state%rowtype;
  f public.founders%rowtype;
  did uuid;
  dseq bigint;
  rep public.reports%rowtype;
  outcome text;
begin
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'reason_required' using errcode = 'FH422';
  end if;

  -- Resolve and lock the target.
  if p_target_type = 'project' then
    select founder_id, published_revision_id into owner, revision from public.projects where id = p_target_id for update;
  elsif p_target_type = 'opportunity' then
    select founder_id, published_revision_id into owner, revision from public.opportunities where id = p_target_id for update;
  elsif p_target_type = 'founder' then
    select id, published_profile_revision_id into owner, revision from public.founders where id = p_target_id for update;
  else
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  if owner is null then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  label := coalesce(private.item_label(p_target_type, p_target_id), 'Untitled');
  select * into f from public.founders where id = owner for update;
  select * into st from public.moderation_state where target_type = p_target_type and target_id = p_target_id for update;

  -- Validate the transition and apply it.
  if p_action = 'remove_content' then
    -- D2: a founder target removes the profile only; the account stays active and every item
    -- keeps its own record and moderation status (items are hidden while the profile is).
    if coalesce(st.removed, false) then raise exception 'already_removed' using errcode = 'FH409'; end if;
    if revision is null then raise exception 'not_published' using errcode = 'FH422'; end if;
    outcome := case when p_target_type = 'founder' then 'Profile removed; items hidden with it, account still active'
                    else 'Removed from public view' end;
  elsif p_action = 'restore_content' then
    if not coalesce(st.removed, false) then raise exception 'not_removed' using errcode = 'FH409'; end if;
    outcome := case when f.account_status = 'restricted' then 'Restored; stays hidden while the account is restricted'
                    when exists (select 1 from public.publishing_holds h
                                  where h.target_type = case when p_target_type = 'founder' then 'founder_profile' else p_target_type end
                                   and h.target_id = p_target_id and h.status = 'active' and h.revision_id = revision)
                      then 'Restored; still held for review'
                    else 'Visible again' end;
  elsif p_action = 'restrict_account' then
    if p_target_type <> 'founder' then raise exception 'invalid' using errcode = 'FH422'; end if;
    if f.account_status = 'restricted' then raise exception 'already_restricted' using errcode = 'FH409'; end if;
    update public.founders set account_status = 'restricted', updated_at = now() where id = owner;
    outcome := 'Account restricted; public content hidden';
  elsif p_action = 'reinstate_account' then
    if p_target_type <> 'founder' then raise exception 'invalid' using errcode = 'FH422'; end if;
    if f.account_status <> 'restricted' then raise exception 'not_restricted' using errcode = 'FH409'; end if;
    update public.founders set account_status = 'active', updated_at = now() where id = owner;
    outcome := 'Account active; separately removed items stay removed';
  elsif p_action = 'release_hold' then
    select * into hold from public.publishing_holds
     where target_type = case when p_target_type = 'founder' then 'founder_profile' else p_target_type end
       and target_id = p_target_id and status = 'active' for update;
    if not found then raise exception 'no_active_hold' using errcode = 'FH409'; end if;
    update public.publishing_holds set status = 'released', resolved_at = now(), resolved_by = aid where id = hold.id;
    -- Held changes to live content become the live version; a held first publication becomes visible.
    if p_target_type = 'project' then
      update public.projects set published_revision_id = hold.revision_id, updated_at = now() where id = p_target_id;
    elsif p_target_type = 'opportunity' then
      update public.opportunities set published_revision_id = hold.revision_id, updated_at = now() where id = p_target_id;
    else
      update public.founders set published_profile_revision_id = hold.revision_id, updated_at = now() where id = p_target_id;
    end if;
    revision := hold.revision_id;
    outcome := 'Released and published';
  else
    raise exception 'invalid' using errcode = 'FH422';
  end if;

  insert into public.moderation_decisions (action, target_type, target_id, founder_id, target_label, affected_revision_id,
    report_id, hold_id, founder_reason, internal_note, admin_id)
  values (p_action, p_target_type, p_target_id, owner, label, revision, p_report_id, hold.id,
          btrim(p_reason), nullif(btrim(coalesce(p_internal_note, '')), ''), aid)
  returning id, seq into did, dseq;

  if p_action in ('remove_content', 'restore_content') then
    insert into public.moderation_state (target_type, target_id, removed, last_decision_id, last_decision_seq)
    values (p_target_type, p_target_id, p_action = 'remove_content', did, dseq)
    on conflict (target_type, target_id) do update
      set removed = excluded.removed, last_decision_id = excluded.last_decision_id,
          last_decision_seq = excluded.last_decision_seq, updated_at = now();
  end if;

  if p_report_id is not null and coalesce(p_resolve_report, false) then
    select * into rep from public.reports where id = p_report_id for update;
    if found and rep.status not in ('resolved', 'dismissed') then
      update public.reports set status = 'resolved', updated_at = now() where id = p_report_id;
      insert into public.report_events (report_id, kind, from_status, to_status, admin_id, note)
      values (p_report_id, 'status', rep.status, 'resolved', aid, 'Resolved with a moderation decision');
    end if;
  end if;

  insert into public.admin_activity (admin_id, action, target_type, target_id, target_label, reason, internal_note, outcome)
  values (aid,
          case p_action when 'remove_content' then 'Removed ' || case when p_target_type = 'founder' then 'profile' else p_target_type end
                        when 'restore_content' then 'Restored ' || case when p_target_type = 'founder' then 'profile' else p_target_type end
                        when 'restrict_account' then 'Restricted account' when 'reinstate_account' then 'Reinstated account'
                        else 'Released ' || case when p_target_type = 'founder' then 'profile' else p_target_type end end,
          p_target_type, p_target_id, label, btrim(p_reason), nullif(btrim(coalesce(p_internal_note, '')), ''), outcome);

  -- Founders are told about removals, restrictions, reinstatements and releases. Restores are
  -- recorded only (approved design). Emails carry the founder-facing reason, never notes or reports.
  if p_action <> 'restore_content' then
    perform private.enqueue_email(p_action, owner, false,
      jsonb_build_object('decision_id', did, 'kind', p_target_type, 'label', label, 'reason', btrim(p_reason)),
      'decision:' || did);
  end if;
  return did;
end;
$$;


---------------------------------------------------------------------------------------------------
-- D2: public views exclude a removed profile and, with it, the founder's items. Columns unchanged.
---------------------------------------------------------------------------------------------------

create or replace view public.public_projects as
select p.id, p.slug, p.founder_id, f.slug as founder_slug,
       r.name, r.short_description, r.stage, r.category, r.location, r.website_url, r.about,
       p.first_published_at,
       fr.name as founder_name,
       f.avatar_tone as founder_avatar_tone,
       lower(concat_ws(' ', r.name, r.short_description, r.stage, r.category, r.location, fr.name)) as search_text,
       r.logo_path
  from public.projects p
  join public.project_revisions r on r.id = p.published_revision_id
  join public.founders f on f.id = p.founder_id
  join public.founder_profile_revisions fr on fr.id = f.published_profile_revision_id
 where p.publication = 'published'
   and f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and f.published_profile_revision_id is not null
   and not exists (select 1 from public.publishing_holds h where h.status = 'active' and h.revision_id in (r.id, fr.id))
   and not exists (select 1 from public.moderation_state m where m.target_type = 'project' and m.target_id = p.id and m.removed)
   and not exists (select 1 from public.moderation_state mf where mf.target_type = 'founder' and mf.target_id = f.id and mf.removed);

create or replace view public.public_opportunities as
select o.id, o.slug, o.founder_id, f.slug as founder_slug, o.status,
       r.title, r.category, r.what, r.involve, r.gain, r.compensation,
       r.location_type, r.location_text, r.deadline, r.response_type,
       case when o.status = 'open' then r.response_destination end as response_destination,
       pp.id as project_id, pp.slug as project_slug, pp.name as project_name, pp.stage as project_stage,
       pp.short_description as project_short_description,
       o.first_published_at,
       fr.name as founder_name,
       f.avatar_tone as founder_avatar_tone,
       lower(concat_ws(' ', r.title, r.category, r.what, r.gain, r.compensation,
                       case when r.location_type = 'remote' then 'remote' else r.location_text end,
                       fr.name, pp.name)) as search_text
  from public.opportunities o
  join public.opportunity_revisions r on r.id = o.published_revision_id
  join public.founders f on f.id = o.founder_id
  join public.founder_profile_revisions fr on fr.id = f.published_profile_revision_id
  left join public.public_projects pp on pp.id = r.project_id
 where o.publication = 'published'
   and f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and f.published_profile_revision_id is not null
   and not exists (select 1 from public.publishing_holds h where h.status = 'active' and h.revision_id in (r.id, fr.id))
   and not exists (select 1 from public.moderation_state m where m.target_type = 'opportunity' and m.target_id = o.id and m.removed)
   and not exists (select 1 from public.moderation_state mf where mf.target_type = 'founder' and mf.target_id = f.id and mf.removed);

create or replace view public.public_founders as
select f.id, f.slug, r.name, r.bio, r.location, r.website_url, r.social_url, f.avatar_tone, f.first_published_at,
       lower(concat_ws(' ', r.name, r.location, r.bio,
                       (select string_agg(pp.name, ' ') from public.public_projects pp where pp.founder_id = f.id))) as search_text,
       r.photo_path
  from public.founders f
  join public.founder_profile_revisions r on r.id = f.published_profile_revision_id
 where f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and not exists (select 1 from public.publishing_holds h where h.status = 'active' and h.revision_id = r.id)
   and not exists (select 1 from public.moderation_state mf where mf.target_type = 'founder' and mf.target_id = f.id and mf.removed)
   and (exists (select 1 from public.public_projects pp where pp.founder_id = f.id)
        or exists (select 1 from public.public_opportunities po where po.founder_id = f.id));

-- Account deletion also clears the profile's moderation state.
create or replace function public.purge_founder(p_founder uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  email text;
  f public.founders%rowtype;
begin
  select * into f from public.founders where id = p_founder for update;
  if not found or f.deletion_requested_at is null
     or f.deletion_requested_at >= now() - make_interval(days => (select deletion_grace_days from private.retention_policy))
     or exists (select 1 from private.admin_users where user_id = p_founder) then
    return false;
  end if;
  select u.email into email from auth.users u where u.id = p_founder;

  -- Freeze what each decision was about, for the retention period.
  insert into private.retained_evidence (decision_id, content)
  select d.id, coalesce(
           (select to_jsonb(r) - 'founder_id' from public.project_revisions r where r.id = d.affected_revision_id),
           (select to_jsonb(r) - 'founder_id' from public.opportunity_revisions r where r.id = d.affected_revision_id),
           (select to_jsonb(r) - 'founder_id' from public.founder_profile_revisions r where r.id = d.affected_revision_id),
           jsonb_build_object('label', d.target_label))
    from public.moderation_decisions d
   where d.founder_id = p_founder
  on conflict (decision_id) do nothing;

  delete from public.moderation_state m
   where (m.target_type = 'founder' and m.target_id = p_founder)
      or (m.target_type = 'project' and m.target_id in (select id from public.projects where founder_id = p_founder))
      or (m.target_type = 'opportunity' and m.target_id in (select id from public.opportunities where founder_id = p_founder));
  delete from private.email_outbox where founder_id = p_founder and status in ('pending', 'sending');
  delete from private.response_email_verifications where founder_id = p_founder;

  -- Everything the account owns goes with it (foreign keys cascade from auth.users).
  delete from auth.users where id = p_founder;

  insert into private.purge_log (kind, count) values ('account_deleted', 1);
  if email is not null then
    insert into private.email_outbox (template, founder_id, to_email, payload, idempotency_key)
    values ('account_deleted', null, email, '{}', 'deleted:' || p_founder);
  end if;
  return true;
end;
$$;
revoke execute on function public.purge_founder(uuid) from public, anon, authenticated;

---------------------------------------------------------------------------------------------------
-- D4: one new-information request after an upheld decision
---------------------------------------------------------------------------------------------------

create unique index appeals_one_new_information on public.appeals (decision_id) where kind = 'new_information';

create or replace function private.appeal_view(p_decision uuid, p_founder uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.moderation_decisions%rowtype;
  latest public.appeals%rowtype;
  std public.appeals%rowtype;
  in_effect boolean;
begin
  select * into d from public.moderation_decisions where id = p_decision;
  if not found or d.founder_id <> p_founder or d.action not in ('remove_content', 'restrict_account') then
    return jsonb_build_object('found', false);
  end if;
  select * into latest from public.appeals where decision_id = d.id order by created_at desc limit 1;
  select * into std from public.appeals where decision_id = d.id and kind = 'standard';
  in_effect := private.decision_in_effect(d);
  return jsonb_build_object(
    'found', true,
    'decision_id', d.id,
    'action', d.action,
    'target_type', d.target_type,
    'label', d.target_label,
    'reason', d.founder_reason,
    'decided_at', d.created_at,
    'in_effect', in_effect,
    'appeal', case when latest.id is null then null
                   else jsonb_build_object('number', latest.number, 'status', latest.status,
                                           'final_reason', latest.final_reason, 'kind', latest.kind) end,
    'can_add_information', coalesce(std.status = 'upheld', false) and in_effect
      and not exists (select 1 from public.appeals a where a.decision_id = d.id and a.kind = 'new_information')
  );
end;
$$;

drop function public.submit_appeal(uuid, text);
drop function public.link_submit_appeal(uuid, text);
drop function private.appeal_submit(uuid, uuid, text, text);

create function private.appeal_submit(p_decision uuid, p_founder uuid, p_text text, p_via text, p_kind text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  d public.moderation_decisions%rowtype;
  std public.appeals%rowtype;
  aid uuid;
  num bigint;
begin
  if p_kind not in ('standard', 'new_information') then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  if coalesce(btrim(p_text), '') = '' then
    raise exception 'explanation_required' using errcode = 'FH422';
  end if;
  select * into d from public.moderation_decisions where id = p_decision;
  if not found or d.founder_id <> p_founder or d.action not in ('remove_content', 'restrict_account') then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  perform pg_advisory_xact_lock(hashtext('appeal:' || p_decision));
  select * into std from public.appeals where decision_id = d.id and kind = 'standard';
  if p_kind = 'standard' then
    if std.id is not null then
      raise exception 'already_requested' using errcode = 'FH409';
    end if;
  else
    -- Only after the first request was upheld, and only once.
    if std.id is null or std.status <> 'upheld' then
      raise exception 'not_eligible' using errcode = 'FH409';
    end if;
    if exists (select 1 from public.appeals where decision_id = d.id and kind = 'new_information') then
      raise exception 'already_requested' using errcode = 'FH409';
    end if;
  end if;
  if not private.decision_in_effect(d) then
    raise exception 'nothing_to_reconsider' using errcode = 'FH409';
  end if;
  if not private.rate_limit_ok('appeal', p_founder::text) then
    raise exception 'rate_limited' using errcode = 'FH429';
  end if;
  insert into public.appeals (decision_id, founder_id, target_type, target_id, explanation, via, kind)
  values (d.id, p_founder, d.target_type, d.target_id, left(btrim(p_text), 1000), p_via, p_kind)
  returning id, number into aid, num;
  insert into public.appeal_events (appeal_id, kind, note)
  values (aid, 'received',
          case when p_kind = 'new_information' then 'New-information request received after the decision was upheld'
               when p_via = 'link' then 'Request received through the link in the founder’s email'
               else 'Request received from the founder’s dashboard' end);
  perform private.enqueue_email('admin_appeal_alert', null, true, jsonb_build_object('appeal_id', aid, 'number', num),
                                'alert:appeal:' || aid);
  return num;
end;
$$;

create function public.submit_appeal(p_decision uuid, p_explanation text, p_kind text default 'standard') returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  return private.appeal_submit(p_decision, private.require_uid(), p_explanation, 'dashboard', p_kind);
end;
$$;

create function public.link_submit_appeal(p_decision uuid, p_explanation text, p_kind text default 'standard')
returns bigint
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select founder_id into owner from public.moderation_decisions where id = p_decision;
  if owner is null then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  return private.appeal_submit(p_decision, owner, p_explanation, 'link', p_kind);
end;
$$;

revoke execute on function public.link_submit_appeal(uuid, text, text) from public, anon, authenticated;
grant execute on function public.submit_appeal(uuid, text, text) to authenticated;

-- The dashboard shows where the latest request for each decision stands.
create or replace function public.my_moderation()
returns table (decision_id uuid, action text, target_type text, target_id uuid, label text, reason text,
               decided_at timestamptz, appeal_status text)
language sql stable security definer set search_path = '' as $$
  select d.id, d.action, d.target_type, d.target_id, d.target_label, d.founder_reason, d.created_at,
         (select a.status from public.appeals a where a.decision_id = d.id order by a.created_at desc limit 1)
    from public.moderation_decisions d
   where d.founder_id = auth.uid() and d.action in ('remove_content', 'restrict_account')
     and private.decision_in_effect(d)
   order by d.seq desc
$$;
