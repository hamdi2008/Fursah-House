-- M7: account deletion and retention (decisions D5 and D6, as recommended; pending approval).
--
--   * A deletion request takes everything off public pages at once (already true). After a grace
--     period in which the founder can cancel, the account and everything it owns are permanently
--     deleted: profile, drafts, revisions, projects, opportunities, counters, holds, images and
--     the sign-in account.
--   * Moderation records are kept for the retention period: decisions, appeals and admin activity.
--     The content a decision was about is kept as a frozen snapshot with it, then purged. Reports
--     about the deleted founder lose their link to the account.
--   * Retention runs daily from the server. Every period lives in private.retention_policy.

create table private.retention_policy (
  id boolean primary key default true check (id),
  deletion_grace_days integer not null default 30,
  moderation_years integer not null default 3,        -- decisions, appeals, admin activity, linked reports
  unlinked_report_months integer not null default 12, -- reports no decision refers to
  outbox_days integer not null default 30,            -- sent or failed emails
  rate_limit_hours integer not null default 24
);
insert into private.retention_policy default values;
alter table private.retention_policy enable row level security;

-- What a decision was about, frozen when the founder's account is deleted.
create table private.retained_evidence (
  decision_id uuid primary key references public.moderation_decisions (id) on delete cascade,
  content jsonb not null,
  captured_at timestamptz not null default now()
);
alter table private.retained_evidence enable row level security;

-- A short, content-free record that purges happened (the founder's identity isn't kept).
create table private.purge_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null,
  count integer not null
);
alter table private.purge_log enable row level security;

-- Reports survive the deletion of the founder they were about, without the link to the account.
alter table public.reports alter column founder_id drop not null;
alter table public.reports drop constraint reports_founder_id_fkey;
alter table public.reports add constraint reports_founder_id_fkey
  foreign key (founder_id) references public.founders (id) on delete set null;

-- Emails that must reach a founder after their account is gone carry the address themselves.
alter table private.email_outbox add column to_email text;

---------------------------------------------------------------------------------------------------
-- Deletion requests
---------------------------------------------------------------------------------------------------

create or replace function public.set_deletion_requested(p_requested boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  was timestamptz;
  grace integer := (select deletion_grace_days from private.retention_policy);
begin
  if p_requested and exists (select 1 from private.admin_users where user_id = uid) then
    raise exception 'admin_account' using errcode = 'FH403';
  end if;
  select deletion_requested_at into was from public.founders where id = uid for update;
  update public.founders
     set deletion_requested_at = case when p_requested then coalesce(deletion_requested_at, now()) end, updated_at = now()
   where id = uid;
  if p_requested and was is null then
    perform private.enqueue_email('deletion_requested', uid, false,
      jsonb_build_object('delete_on', (now() + make_interval(days => grace))::date), 'deletion:' || uid || ':' || now());
  end if;
end;
$$;

-- When the founder's account will be permanently deleted (for the dashboard).
create function public.my_deletion_date() returns date
language sql stable security definer set search_path = '' as $$
  select (f.deletion_requested_at + make_interval(days => p.deletion_grace_days))::date
    from public.founders f, private.retention_policy p
   where f.id = auth.uid() and f.deletion_requested_at is not null
$$;
grant execute on function public.my_deletion_date() to authenticated;

-- Accounts whose grace period has passed (server job, service role).
create function public.deletions_due() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select f.id from public.founders f, private.retention_policy p
   where f.deletion_requested_at is not null
     and f.deletion_requested_at < now() - make_interval(days => p.deletion_grace_days)
     and not exists (select 1 from private.admin_users a where a.user_id = f.id)
$$;

-- Permanently deletes one account. The server removes the account's stored images first.
create function public.purge_founder(p_founder uuid) returns boolean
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
   where (m.target_type = 'project' and m.target_id in (select id from public.projects where founder_id = p_founder))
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

---------------------------------------------------------------------------------------------------
-- Retention (daily, service role)
---------------------------------------------------------------------------------------------------

create function public.run_retention() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p private.retention_policy%rowtype;
  cutoff timestamptz;
  n_appeals integer;
  n_decisions integer;
  n_activity integer;
  n_reports integer;
  n_outbox integer;
  n_hits integer;
begin
  select * into p from private.retention_policy;
  cutoff := now() - make_interval(years => p.moderation_years);
  perform set_config('fursah.retention_purge', 'on', true);

  -- Appeals (and their history) past the period.
  delete from public.appeal_events e using public.appeals a
   where e.appeal_id = a.id and a.created_at < cutoff and a.status in ('upheld', 'reversed');
  with gone as (
    delete from public.appeals a where a.created_at < cutoff and a.status in ('upheld', 'reversed') returning 1
  ) select count(*) into n_appeals from gone;

  -- Decisions past the period, unless still in effect or referenced by a record that's kept.
  with gone as (
    delete from public.moderation_decisions d
     where d.created_at < cutoff
       and not exists (select 1 from public.moderation_state m where m.last_decision_id = d.id)
       -- A decision another one reverses goes once that one has gone (a later daily run).
       and not exists (select 1 from public.moderation_decisions x where x.reverses_decision_id = d.id)
       and not exists (select 1 from public.appeals a where a.decision_id = d.id or a.final_decision_id = d.id)
       and not exists (select 1 from public.founders f where f.id = d.target_id and f.account_status = 'restricted'
                         and d.action = 'restrict_account')
    returning 1
  ) select count(*) into n_decisions from gone;

  with gone as (delete from public.admin_activity where at < cutoff returning 1)
  select count(*) into n_activity from gone;

  -- Reports: linked to a decision → moderation period; otherwise the shorter period. Open reports stay.
  with gone as (
    delete from public.reports r
     where r.status in ('resolved', 'dismissed')
       and r.updated_at < case when exists (select 1 from public.moderation_decisions d where d.report_id = r.id)
                               then cutoff
                               else now() - make_interval(months => p.unlinked_report_months) end
    returning 1
  ) select count(*) into n_reports from gone;

  with gone as (
    delete from private.email_outbox
     where status in ('sent', 'failed') and created_at < now() - make_interval(days => p.outbox_days)
    returning 1
  ) select count(*) into n_outbox from gone;

  with gone as (
    delete from private.rate_limit_hits where at < now() - make_interval(hours => p.rate_limit_hours) returning 1
  ) select count(*) into n_hits from gone;
  update public.reports set fingerprint_hash = null
   where fingerprint_hash is not null and created_at < now() - interval '24 hours';

  insert into private.purge_log (kind, count)
  select k, v from (values ('appeals', n_appeals), ('decisions', n_decisions), ('admin_activity', n_activity),
                           ('reports', n_reports), ('outbox', n_outbox), ('rate_limit_hits', n_hits)) t(k, v)
   where v > 0;
  return jsonb_build_object('appeals', n_appeals, 'decisions', n_decisions, 'admin_activity', n_activity,
                            'reports', n_reports, 'outbox', n_outbox, 'rate_limit_hits', n_hits);
end;
$$;

revoke execute on function public.deletions_due(), public.purge_founder(uuid), public.run_retention()
  from public, anon, authenticated;

-- The outbox worker uses a stored address when there is one (deleted accounts).
create or replace function public.outbox_claim(p_limit integer)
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
    returning o.id, o.template,
              coalesce(o.to_email, (select u.email::text from auth.users u where u.id = o.founder_id)),
              o.to_admin, o.payload, o.attempts, o.created_at;
end;
$$;
revoke execute on function public.outbox_claim(integer) from public, anon, authenticated;

-- Stored addresses are cleared once the email has gone (or finally failed).
create or replace function public.outbox_complete(p_id uuid, p_ok boolean, p_error text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update private.email_outbox
     set status = case when p_ok then 'sent' when attempts >= 8 then 'failed' else 'pending' end,
         sent_at = case when p_ok then now() end,
         last_error = case when p_ok then null else left(p_error, 500) end,
         to_email = case when p_ok or attempts >= 8 then null else to_email end,
         next_attempt_at = case when p_ok then next_attempt_at else now() + make_interval(mins => power(2, attempts - 1)::int) end
   where id = p_id;
end;
$$;
revoke execute on function public.outbox_complete(uuid, boolean, text) from public, anon, authenticated;
