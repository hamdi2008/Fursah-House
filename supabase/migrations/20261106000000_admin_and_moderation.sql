-- M5: admin and moderation.
--
--   * Admin powers require admin membership AND an MFA (aal2) session: public.is_admin().
--   * Moderation decisions are append-only. Current removal state lives in moderation_state, written
--     in the same transaction as the decision, the report update, the admin activity record and the
--     founder email (outbox). Emails are delivered later, with retries.
--   * Holds stay separate: restoring removed content never releases a hold.
--   * Admins can read published content, reports and moderation records, but never draft content
--     (draft titles only).

---------------------------------------------------------------------------------------------------
-- Records
---------------------------------------------------------------------------------------------------

-- Admin password and code attempts per connection (Supabase Auth adds its own limits).
insert into private.rate_limits (action, max_hits, window_seconds) values ('admin_signin', 10, 900);

create function private.append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Retention purges (M7) set this flag inside their own transaction.
  if tg_op = 'DELETE' and current_setting('fursah.retention_purge', true) = 'on' then
    return old;
  end if;
  raise exception '% is append-only', tg_table_name using errcode = 'FH400';
end;
$$;

create table public.moderation_decisions (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  action text not null check (action in ('remove_content', 'restore_content', 'restrict_account', 'reinstate_account', 'release_hold')),
  target_type text not null check (target_type in ('founder', 'project', 'opportunity')),
  target_id uuid not null,
  -- No foreign keys: decisions are kept (up to the retention period) even if the account goes.
  founder_id uuid not null,
  target_label text not null,
  affected_revision_id uuid,
  report_id uuid,
  hold_id uuid,
  founder_reason text not null check (btrim(founder_reason) <> '' and char_length(founder_reason) <= 1000),
  internal_note text check (char_length(internal_note) <= 2000),
  admin_id uuid not null,
  reverses_decision_id uuid references public.moderation_decisions (id),
  created_at timestamptz not null default now()
);
create index moderation_decisions_target_idx on public.moderation_decisions (target_type, target_id, seq desc);
create trigger moderation_decisions_append_only before update or delete on public.moderation_decisions
  for each row execute function private.append_only();
alter table public.moderation_decisions enable row level security;

create table public.moderation_state (
  target_type text not null check (target_type in ('project', 'opportunity')),
  target_id uuid not null,
  removed boolean not null default false,
  last_decision_id uuid not null references public.moderation_decisions (id),
  last_decision_seq bigint not null,
  updated_at timestamptz not null default now(),
  primary key (target_type, target_id)
);
alter table public.moderation_state enable row level security;

create table public.admin_activity (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  at timestamptz not null default now(),
  admin_id uuid not null,
  action text not null,
  target_type text,
  target_id uuid,
  target_label text,
  reason text,
  internal_note text,
  outcome text
);
create index admin_activity_at_idx on public.admin_activity (at desc);
create trigger admin_activity_append_only before update or delete on public.admin_activity
  for each row execute function private.append_only();
alter table public.admin_activity enable row level security;

create table private.email_outbox (
  id uuid primary key default gen_random_uuid(),
  template text not null,
  -- Founder recipients are resolved at send time (their current email). Admin alerts go to the
  -- configured alert address (server setting), so neither is stored here.
  founder_id uuid,
  to_admin boolean not null default false,
  payload jsonb not null default '{}',
  idempotency_key text not null unique,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index email_outbox_due_idx on private.email_outbox (status, next_attempt_at);
alter table private.email_outbox enable row level security;

create function private.enqueue_email(p_template text, p_founder uuid, p_to_admin boolean, p_payload jsonb, p_key text)
returns void language sql security definer set search_path = '' as $$
  insert into private.email_outbox (template, founder_id, to_admin, payload, idempotency_key)
  values (p_template, p_founder, p_to_admin, p_payload, p_key)
  on conflict (idempotency_key) do nothing
$$;

---------------------------------------------------------------------------------------------------
-- Read access for admins (MFA sessions only). Drafts get no admin policy.
---------------------------------------------------------------------------------------------------

create policy "admins read" on public.founders for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.founder_profile_revisions for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.projects for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.project_revisions for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.opportunities for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.opportunity_revisions for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.opportunity_daily_stats for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.reports for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.report_events for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.publishing_holds for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.moderation_decisions for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.moderation_state for select to authenticated using ((select public.is_admin()));
create policy "admins read" on public.admin_activity for select to authenticated using ((select public.is_admin()));

grant select on public.reports, public.report_events, public.publishing_holds, public.moderation_decisions,
  public.moderation_state, public.admin_activity to authenticated;

create function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = 'FH403';
  end if;
  return auth.uid();
end;
$$;

-- Lets a signed-in user learn whether they are an admin (before MFA), to choose the sign-in step.
create function public.admin_membership() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admin_users where user_id = auth.uid())
$$;

-- Founder emails and sign-up dates for the admin lists (never shown to anyone else).
create function public.admin_founder_accounts()
returns table (id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select u.id, u.email::text, u.created_at, u.last_sign_in_at
    from auth.users u join public.founders f on f.id = u.id;
end;
$$;

-- Draft names only (for listing drafts); never draft content.
create function public.admin_draft_titles()
returns table (kind text, id uuid, founder_id uuid, title text, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
    select 'founder'::text, d.founder_id, d.founder_id, d.name, d.updated_at from public.founder_profile_drafts d
    union all
    select 'project'::text, d.project_id, d.founder_id, d.name, d.updated_at from public.project_drafts d
    union all
    select 'opportunity'::text, d.opportunity_id, d.founder_id, d.title, d.updated_at from public.opportunity_drafts d;
end;
$$;

create function public.admin_settings()
returns table (alert_mode text, daily_summary boolean, hold_suspicious_links boolean, merge_duplicate_reports boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select s.alert_mode, s.daily_summary, s.hold_suspicious_links, s.merge_duplicate_reports from private.app_settings s;
end;
$$;

create function public.admin_update_settings(
  p_alert_mode text, p_daily_summary boolean, p_hold_suspicious_links boolean, p_merge_duplicate_reports boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare aid uuid := private.require_admin();
begin
  if p_alert_mode not in ('important', 'all') then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  update private.app_settings
     set alert_mode = p_alert_mode, daily_summary = p_daily_summary,
         hold_suspicious_links = p_hold_suspicious_links, merge_duplicate_reports = p_merge_duplicate_reports,
         updated_at = now()
   where id; -- the single settings row (API requests reject UPDATE without WHERE)
  insert into public.admin_activity (admin_id, action, reason, outcome)
  values (aid, 'Updated settings', null,
          format('Alerts: %s · daily summary: %s · hold suspicious links: %s · merge duplicate reports: %s',
                 p_alert_mode, p_daily_summary, p_hold_suspicious_links, p_merge_duplicate_reports));
end;
$$;

-- Sign-ins, sign-outs and session changes are recorded too.
create function public.admin_record_event(p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare aid uuid := private.require_admin();
begin
  if p_action not in ('Signed in', 'Signed out', 'Signed out other sessions', 'Exported activity') then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  insert into public.admin_activity (admin_id, action, outcome) values (aid, p_action, 'Recorded');
end;
$$;

-- Counts for the overview and the platform-wide measurement totals (last 30 days).
create function public.admin_metrics() returns jsonb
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
                           + (select count(*) from public.reports where status = 'in_review'),
    'restricted_accounts', (select count(*) from public.founders where account_status = 'restricted'),
    'views_30d', (select coalesce(sum(views), 0) from public.opportunity_daily_stats where day > current_date - 30),
    'respond_clicks_30d', (select coalesce(sum(respond_clicks), 0) from public.opportunity_daily_stats where day > current_date - 30),
    'report_submissions_30d', (select coalesce(sum(1 + merged_count), 0) from public.reports where created_at > now() - interval '30 days'),
    'reported_listings_30d', (select count(distinct (target_type, target_id)) from public.reports where created_at > now() - interval '30 days')
  );
end;
$$;

---------------------------------------------------------------------------------------------------
-- Report status (never changes content)
---------------------------------------------------------------------------------------------------

create function public.admin_set_report_status(p_report_id uuid, p_status text, p_reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  aid uuid := private.require_admin();
  r public.reports%rowtype;
begin
  select * into r from public.reports where id = p_report_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  if p_status not in ('new', 'in_review', 'resolved', 'dismissed') or p_status = r.status then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  if p_status in ('resolved', 'dismissed') and coalesce(btrim(p_reason), '') = '' then
    raise exception 'reason_required' using errcode = 'FH422';
  end if;
  update public.reports set status = p_status, updated_at = now() where id = p_report_id;
  insert into public.report_events (report_id, kind, from_status, to_status, admin_id, note)
  values (p_report_id, 'status', r.status, p_status, aid, nullif(btrim(p_reason), ''));
  insert into public.admin_activity (admin_id, action, target_type, target_id, target_label, reason, outcome)
  values (aid,
          case p_status when 'in_review' then 'Marked report in review' when 'resolved' then 'Resolved report'
                        when 'dismissed' then 'Dismissed report' else 'Reopened report' end,
          'report', p_report_id, 'R-' || r.number, nullif(btrim(p_reason), ''),
          'Report ' || replace(p_status, '_', ' ') || '; content unchanged');
end;
$$;

---------------------------------------------------------------------------------------------------
-- Moderation decisions
---------------------------------------------------------------------------------------------------

create function private.item_label(p_type text, p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case p_type
    when 'project' then (select coalesce(r.name, d.name) from public.projects p
                          left join public.project_revisions r on r.id = p.published_revision_id
                          left join public.project_drafts d on d.project_id = p.id where p.id = p_id)
    when 'opportunity' then (select coalesce(r.title, d.title) from public.opportunities o
                              left join public.opportunity_revisions r on r.id = o.published_revision_id
                              left join public.opportunity_drafts d on d.opportunity_id = o.id where o.id = p_id)
    when 'founder' then (select coalesce(r.name, d.name) from public.founders f
                          left join public.founder_profile_revisions r on r.id = f.published_profile_revision_id
                          left join public.founder_profile_drafts d on d.founder_id = f.id where f.id = p_id)
  end
$$;

-- One transaction: decision + state + optional report resolution + activity + founder email.
create function public.admin_decide(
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
  if p_target_type <> 'founder' then
    select * into st from public.moderation_state where target_type = p_target_type and target_id = p_target_id for update;
  end if;

  -- Validate the transition and apply it.
  if p_action = 'remove_content' then
    if p_target_type = 'founder' then raise exception 'use_restrict' using errcode = 'FH422'; end if;
    if coalesce(st.removed, false) then raise exception 'already_removed' using errcode = 'FH409'; end if;
    if revision is null then raise exception 'not_published' using errcode = 'FH422'; end if;
    outcome := 'Removed from public view';
  elsif p_action = 'restore_content' then
    if p_target_type = 'founder' then raise exception 'invalid' using errcode = 'FH422'; end if;
    if not coalesce(st.removed, false) then raise exception 'not_removed' using errcode = 'FH409'; end if;
    outcome := case when f.account_status = 'restricted' then 'Restored; stays hidden while the account is restricted'
                    when exists (select 1 from public.publishing_holds h where h.target_type = p_target_type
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
          case p_action when 'remove_content' then 'Removed ' || p_target_type when 'restore_content' then 'Restored ' || p_target_type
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
-- Outbox worker (server only, service role)
---------------------------------------------------------------------------------------------------

create function public.outbox_claim(p_limit integer)
returns table (id uuid, template text, to_email text, to_admin boolean, payload jsonb, attempts integer)
language plpgsql security definer set search_path = '' as $$
begin
  -- Messages stuck in "sending" (a crashed worker) are retried after 10 minutes.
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
    returning o.id, o.template, (select u.email::text from auth.users u where u.id = o.founder_id), o.to_admin, o.payload, o.attempts;
end;
$$;

create function public.outbox_complete(p_id uuid, p_ok boolean, p_error text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update private.email_outbox
     set status = case when p_ok then 'sent' when attempts >= 8 then 'failed' else 'pending' end,
         sent_at = case when p_ok then now() end,
         last_error = case when p_ok then null else left(p_error, 500) end,
         -- Back off: 1, 2, 4, 8 … minutes.
         next_attempt_at = case when p_ok then next_attempt_at else now() + make_interval(mins => power(2, attempts - 1)::int) end
   where id = p_id;
end;
$$;

create function public.outbox_enqueue_daily_summary() returns boolean
language plpgsql security definer set search_path = '' as $$
declare open_count integer;
begin
  if not (select daily_summary from private.app_settings) then
    return false;
  end if;
  select count(*) into open_count from public.reports where status in ('new', 'in_review');
  open_count := open_count + (select count(*) from public.publishing_holds where status = 'active');
  if open_count = 0 then
    return false;
  end if;
  perform private.enqueue_email('daily_summary', null, true, jsonb_build_object('open', open_count),
                                'summary:' || current_date);
  return true;
end;
$$;

revoke execute on function public.outbox_claim(integer), public.outbox_complete(uuid, boolean, text),
  public.outbox_enqueue_daily_summary() from public, anon, authenticated;

grant execute on function public.admin_membership(), public.admin_founder_accounts(), public.admin_draft_titles(),
  public.admin_settings(), public.admin_update_settings(text, boolean, boolean, boolean), public.admin_record_event(text),
  public.admin_metrics(), public.admin_set_report_status(uuid, text, text),
  public.admin_decide(text, text, uuid, text, text, uuid, boolean) to authenticated;

---------------------------------------------------------------------------------------------------
-- Report intake now also queues admin alerts (important reports, or all reports by setting).
---------------------------------------------------------------------------------------------------

create or replace function public.submit_report(
  p_target_type text, p_target_id uuid, p_reason text, p_details text, p_fingerprint text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  existing public.reports%rowtype;
  recent integer;
  rid uuid;
  merge boolean;
  is_important boolean;
  number bigint;
begin
  if p_reason not in ('spam_misleading', 'suspicious_fraud', 'inappropriate', 'other') then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  owner := case p_target_type
    when 'founder' then (select id from public.public_founders where id = p_target_id)
    when 'project' then (select founder_id from public.public_projects where id = p_target_id)
    when 'opportunity' then (select founder_id from public.public_opportunities where id = p_target_id)
  end;
  if owner is null then
    raise exception 'not_found' using errcode = 'FH404';
  end if;

  select merge_duplicate_reports into merge from private.app_settings;
  if merge and p_fingerprint is not null then
    select * into existing from public.reports
     where target_type = p_target_type and target_id = p_target_id and fingerprint_hash = p_fingerprint
       and status in ('new', 'in_review') and created_at > now() - interval '24 hours'
     order by created_at desc limit 1 for update;
    if found then
      update public.reports
         set merged_count = merged_count + 1, last_reported_at = now(), updated_at = now(),
             important = important or p_reason = 'suspicious_fraud',
             details = case when coalesce(btrim(p_details), '') = '' then details
                            else left(coalesce(details || E'\n---\n', '') || btrim(p_details), 1000) end
       where id = existing.id;
      insert into public.report_events (report_id, kind, note) values (existing.id, 'merged', p_reason);
      return existing.id;
    end if;
  end if;

  select count(*) into recent from public.reports
   where target_type = p_target_type and target_id = p_target_id and created_at > now() - interval '24 hours';
  is_important := p_reason = 'suspicious_fraud' or recent >= 2;

  insert into public.reports (target_type, target_id, founder_id, reason, details, fingerprint_hash, important)
  values (p_target_type, p_target_id, owner, p_reason, nullif(btrim(coalesce(p_details, '')), ''), p_fingerprint, is_important)
  returning id, reports.number into rid, number;
  insert into public.report_events (report_id, kind) values (rid, 'created');

  -- Alerts contain a link only, never report text or founder details.
  if is_important or (select alert_mode = 'all' from private.app_settings) then
    perform private.enqueue_email('admin_report_alert', null, true,
      jsonb_build_object('report_id', rid, 'number', number, 'important', is_important), 'alert:report:' || rid);
  end if;

  update public.reports set fingerprint_hash = null
   where fingerprint_hash is not null and created_at < now() - interval '24 hours';
  return rid;
end;
$$;

---------------------------------------------------------------------------------------------------
-- Public views: removed content is not public. Columns unchanged.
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
   and not exists (select 1 from public.moderation_state m where m.target_type = 'project' and m.target_id = p.id and m.removed);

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
   and not exists (select 1 from public.moderation_state m where m.target_type = 'opportunity' and m.target_id = o.id and m.removed);

-- Founders: a separately removed item doesn't count towards having public content (public views
-- above already exclude it), so public_founders needs no change of its own.
