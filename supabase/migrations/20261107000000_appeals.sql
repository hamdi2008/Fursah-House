-- M6: reconsideration requests (appeals).
--
--   * Founders can ask once per removal or restriction decision, while that decision is still in
--     effect. The request references the immutable decision; filing it changes nothing by itself.
--   * Requests arrive through the signed link in the decision email (server-verified, 30 days) or
--     from the signed-in dashboard (no expiry).
--   * Admins uphold or reverse. Both are recorded as immutable decisions. Reversing is refused
--     when a newer decision exists for the same item or account (stale-decision guard).

alter table public.moderation_decisions drop constraint moderation_decisions_action_check;
alter table public.moderation_decisions add constraint moderation_decisions_action_check
  check (action in ('remove_content', 'restore_content', 'restrict_account', 'reinstate_account', 'release_hold',
                    'uphold_appeal'));
alter table public.moderation_decisions add column appeal_id uuid;

insert into private.rate_limits (action, max_hits, window_seconds) values ('appeal', 5, 86400);

create table public.appeals (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  decision_id uuid not null references public.moderation_decisions (id),
  founder_id uuid not null,
  target_type text not null,
  target_id uuid not null,
  -- 'new_information' is reserved for decision D4 (not offered yet).
  kind text not null default 'standard' check (kind in ('standard', 'new_information')),
  explanation text not null check (btrim(explanation) <> '' and char_length(explanation) <= 1000),
  via text not null check (via in ('link', 'dashboard')),
  status text not null default 'received' check (status in ('received', 'under_review', 'upheld', 'reversed')),
  final_decision_id uuid references public.moderation_decisions (id),
  final_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index appeals_one_per_decision on public.appeals (decision_id) where kind = 'standard';
create index appeals_status_idx on public.appeals (status, created_at desc);
alter table public.appeals enable row level security;

create table public.appeal_events (
  id uuid primary key default gen_random_uuid(),
  appeal_id uuid not null references public.appeals (id),
  at timestamptz not null default now(),
  kind text not null check (kind in ('received', 'under_review', 'upheld', 'reversed')),
  note text
);
create trigger appeal_events_append_only before update or delete on public.appeal_events
  for each row execute function private.append_only();
alter table public.appeal_events enable row level security;

create policy "admins read" on public.appeals for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.appeal_events for select to authenticated using ((select public.is_admin()));
grant select on public.appeals, public.appeal_events to authenticated;

---------------------------------------------------------------------------------------------------
-- Is a decision still in effect? (The latest decision on its axis, with its effect still applied.)
---------------------------------------------------------------------------------------------------

create function private.decision_in_effect(d public.moderation_decisions) returns boolean
language sql stable security definer set search_path = '' as $$
  select case d.action
    when 'remove_content' then exists (
      select 1 from public.moderation_state m
       where m.target_type = d.target_type and m.target_id = d.target_id and m.removed and m.last_decision_id = d.id)
    when 'restrict_account' then
      (select account_status = 'restricted' from public.founders where id = d.target_id)
      and d.id = (select x.id from public.moderation_decisions x
                   where x.target_type = 'founder' and x.target_id = d.target_id
                     and x.action in ('restrict_account', 'reinstate_account')
                   order by x.seq desc limit 1)
    else false
  end
$$;

-- What a founder sees about one decision: never internal notes or report details.
create function private.appeal_view(p_decision uuid, p_founder uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.moderation_decisions%rowtype;
  a public.appeals%rowtype;
begin
  select * into d from public.moderation_decisions where id = p_decision;
  if not found or d.founder_id <> p_founder or d.action not in ('remove_content', 'restrict_account') then
    return jsonb_build_object('found', false);
  end if;
  select * into a from public.appeals where decision_id = d.id and kind = 'standard';
  return jsonb_build_object(
    'found', true,
    'decision_id', d.id,
    'action', d.action,
    'target_type', d.target_type,
    'label', d.target_label,
    'reason', d.founder_reason,
    'decided_at', d.created_at,
    'in_effect', private.decision_in_effect(d),
    'appeal', case when a.id is null then null
                   else jsonb_build_object('number', a.number, 'status', a.status, 'final_reason', a.final_reason) end
  );
end;
$$;

create function private.appeal_submit(p_decision uuid, p_founder uuid, p_text text, p_via text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  d public.moderation_decisions%rowtype;
  aid uuid;
  num bigint;
begin
  if coalesce(btrim(p_text), '') = '' then
    raise exception 'explanation_required' using errcode = 'FH422';
  end if;
  select * into d from public.moderation_decisions where id = p_decision;
  if not found or d.founder_id <> p_founder or d.action not in ('remove_content', 'restrict_account') then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  -- Serialise requests for the same decision.
  perform pg_advisory_xact_lock(hashtext('appeal:' || p_decision));
  if exists (select 1 from public.appeals where decision_id = d.id and kind = 'standard') then
    raise exception 'already_requested' using errcode = 'FH409';
  end if;
  if not private.decision_in_effect(d) then
    raise exception 'nothing_to_reconsider' using errcode = 'FH409';
  end if;
  if not private.rate_limit_ok('appeal', p_founder::text) then
    raise exception 'rate_limited' using errcode = 'FH429';
  end if;
  insert into public.appeals (decision_id, founder_id, target_type, target_id, explanation, via)
  values (d.id, p_founder, d.target_type, d.target_id, left(btrim(p_text), 1000), p_via)
  returning id, number into aid, num;
  insert into public.appeal_events (appeal_id, kind, note)
  values (aid, 'received', case p_via when 'link' then 'Request received through the link in the founder’s email'
                                      else 'Request received from the founder’s dashboard' end);
  perform private.enqueue_email('admin_appeal_alert', null, true, jsonb_build_object('appeal_id', aid, 'number', num),
                                'alert:appeal:' || aid);
  return num;
end;
$$;

-- Signed-in founders.
create function public.my_appeal_view(p_decision uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.appeal_view(p_decision, auth.uid())
$$;

create function public.submit_appeal(p_decision uuid, p_explanation text) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  return private.appeal_submit(p_decision, private.require_uid(), p_explanation, 'dashboard');
end;
$$;

-- Removals and restrictions currently affecting the signed-in founder (for the dashboard).
create function public.my_moderation()
returns table (decision_id uuid, action text, target_type text, target_id uuid, label text, reason text,
               decided_at timestamptz, appeal_status text)
language sql stable security definer set search_path = '' as $$
  select d.id, d.action, d.target_type, d.target_id, d.target_label, d.founder_reason, d.created_at,
         (select a.status from public.appeals a where a.decision_id = d.id and a.kind = 'standard')
    from public.moderation_decisions d
   where d.founder_id = auth.uid() and d.action in ('remove_content', 'restrict_account')
     and private.decision_in_effect(d)
   order by d.seq desc
$$;

-- The emailed link: the server verifies the signature, then calls these as the service role.
create function public.link_appeal_view(p_decision uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.appeal_view(p_decision, (select founder_id from public.moderation_decisions where id = p_decision))
$$;

create function public.link_submit_appeal(p_decision uuid, p_explanation text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select founder_id into owner from public.moderation_decisions where id = p_decision;
  if owner is null then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  return private.appeal_submit(p_decision, owner, p_explanation, 'link');
end;
$$;

revoke execute on function public.link_appeal_view(uuid), public.link_submit_appeal(uuid, text)
  from public, anon, authenticated;
grant execute on function public.my_appeal_view(uuid), public.submit_appeal(uuid, text), public.my_moderation()
  to authenticated;

---------------------------------------------------------------------------------------------------
-- Admin: review, uphold, reverse
---------------------------------------------------------------------------------------------------

create function public.admin_appeal_start_review(p_appeal uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  aid uuid := private.require_admin();
  a public.appeals%rowtype;
begin
  select * into a from public.appeals where id = p_appeal for update;
  if not found then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  if a.status <> 'received' then
    raise exception 'invalid' using errcode = 'FH409';
  end if;
  update public.appeals set status = 'under_review', updated_at = now() where id = p_appeal;
  insert into public.appeal_events (appeal_id, kind, note) values (p_appeal, 'under_review', 'Review started');
  insert into public.admin_activity (admin_id, action, target_type, target_id, target_label, outcome)
  values (aid, 'Started reconsideration review', 'appeal', p_appeal, 'C-' || a.number, 'Under review');
end;
$$;

create function public.admin_resolve_appeal(p_appeal uuid, p_outcome text, p_reason text, p_internal_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  aid uuid := private.require_admin();
  a public.appeals%rowtype;
  d public.moderation_decisions%rowtype;
  did uuid;
  dseq bigint;
  outcome text;
  reason text := btrim(coalesce(p_reason, ''));
  note text := nullif(btrim(coalesce(p_internal_note, '')), '');
begin
  if reason = '' then
    raise exception 'reason_required' using errcode = 'FH422';
  end if;
  if p_outcome not in ('upheld', 'reversed') then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  select * into a from public.appeals where id = p_appeal for update;
  if not found then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  if a.status not in ('received', 'under_review') then
    raise exception 'already_decided' using errcode = 'FH409';
  end if;
  select * into d from public.moderation_decisions where id = a.decision_id;

  if p_outcome = 'reversed' then
    -- Lock what the reversal will change, then check the appealed decision is still the newest.
    if d.target_type = 'founder' then
      perform 1 from public.founders where id = d.target_id for update;
    else
      perform 1 from public.moderation_state where target_type = d.target_type and target_id = d.target_id for update;
    end if;
    if not private.decision_in_effect(d) then
      raise exception 'newer_decision' using errcode = 'FH409';
    end if;
    insert into public.moderation_decisions (action, target_type, target_id, founder_id, target_label,
      affected_revision_id, founder_reason, internal_note, admin_id, reverses_decision_id, appeal_id)
    values (case d.action when 'remove_content' then 'restore_content' else 'reinstate_account' end,
            d.target_type, d.target_id, d.founder_id, d.target_label, d.affected_revision_id, reason, note, aid, d.id, a.id)
    returning id, seq into did, dseq;
    if d.action = 'remove_content' then
      update public.moderation_state
         set removed = false, last_decision_id = did, last_decision_seq = dseq, updated_at = now()
       where target_type = d.target_type and target_id = d.target_id;
      outcome := 'Decision reversed; content restored';
    else
      update public.founders set account_status = 'active', updated_at = now() where id = d.target_id;
      outcome := 'Decision reversed; account reinstated';
    end if;
  else
    insert into public.moderation_decisions (action, target_type, target_id, founder_id, target_label,
      founder_reason, internal_note, admin_id, appeal_id)
    values ('uphold_appeal', d.target_type, d.target_id, d.founder_id, d.target_label, reason, note, aid, a.id)
    returning id into did;
    outcome := 'Decision upheld; nothing changed';
  end if;

  update public.appeals
     set status = p_outcome, final_decision_id = did, final_reason = reason, updated_at = now()
   where id = a.id;
  insert into public.appeal_events (appeal_id, kind, note)
  values (a.id, p_outcome, case p_outcome when 'upheld' then 'Decision upheld' else 'Decision reversed' end);
  insert into public.admin_activity (admin_id, action, target_type, target_id, target_label, reason, internal_note, outcome)
  values (aid, case p_outcome when 'upheld' then 'Upheld decision (C-' else 'Reversed decision (C-' end || a.number || ')',
          d.target_type, d.target_id, d.target_label, reason, note, outcome);
  perform private.enqueue_email('appeal_' || p_outcome, d.founder_id, false,
    jsonb_build_object('label', d.target_label, 'kind', d.target_type, 'reason', reason, 'number', a.number),
    'appeal:' || a.id);
end;
$$;

grant execute on function public.admin_appeal_start_review(uuid), public.admin_resolve_appeal(uuid, text, text, text)
  to authenticated;

-- Overview counts include open reconsideration requests.
create or replace function public.admin_metrics() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'founder_accounts', (select count(*) from public.founders),
    'published_profiles', (select count(*) from public.public_founders),
    'published_projects', (select count(*) from public.public_projects),
    'open_opportunities', (select count(*) from public.public_opportunities where status = 'open'),
    'new_reports', (select count(*) from public.reports where status = 'new'),
    'items_needing_review', (select count(*) from public.publishing_holds where status = 'active')
                           + (select count(*) from public.reports where status = 'in_review')
                           + (select count(*) from public.appeals where status in ('received', 'under_review')),
    'restricted_accounts', (select count(*) from public.founders where account_status = 'restricted'),
    'views_30d', (select coalesce(sum(views), 0) from public.opportunity_daily_stats where day > current_date - 30),
    'respond_clicks_30d', (select coalesce(sum(respond_clicks), 0) from public.opportunity_daily_stats where day > current_date - 30),
    'report_submissions_30d', (select coalesce(sum(1 + merged_count), 0) from public.reports where created_at > now() - interval '30 days'),
    'reported_listings_30d', (select count(distinct (target_type, target_id)) from public.reports where created_at > now() - interval '30 days')
  );
end;
$$;

---------------------------------------------------------------------------------------------------
-- Outbox: the worker needs each message's creation time (reconsideration links expire 30 days
-- after the decision email was queued). The return type changes, so the function is replaced.
---------------------------------------------------------------------------------------------------

drop function public.outbox_claim(integer);
create function public.outbox_claim(p_limit integer)
returns table (id uuid, template text, to_email text, to_admin boolean, payload jsonb, attempts integer,
               created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  update private.email_outbox set status = 'pending'
   where status = 'sending' and next_attempt_at < now() - interval '10 minutes';
  return query
    with due as (
      select o.id from private.email_outbox o
       where o.status = 'pending' and o.next_attempt_at <= now()
       order by o.created_at limit greatest(1, least(p_limit, 50))
       for update skip locked
    )
    update private.email_outbox o set status = 'sending', attempts = o.attempts + 1, next_attempt_at = now()
      from due where o.id = due.id
    returning o.id, o.template, (select u.email::text from auth.users u where u.id = o.founder_id), o.to_admin,
              o.payload, o.attempts, o.created_at;
end;
$$;
revoke execute on function public.outbox_claim(integer) from public, anon, authenticated;
