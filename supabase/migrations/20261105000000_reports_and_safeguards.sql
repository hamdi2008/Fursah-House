-- M4: visitor reports, rate limits, publish-time spam checks and publishing holds.
--
--   * Holds are their own records, separate from publication and (M5) moderation. A held first
--     publication isn't public; held changes to live content keep the live version public (D3).
--   * Reports never change content. Founders can't read reports about them.
--   * Rate-limit thresholds live in a server-only table and are never shown in the UI.
--   * Visitor-facing intake (reports, measurement) is only callable by the server (service role),
--     which applies rate limits first; visitors can't call these functions directly.

---------------------------------------------------------------------------------------------------
-- Settings (admin screen in M5) and rate limits
---------------------------------------------------------------------------------------------------

create table private.app_settings (
  id boolean primary key default true check (id),
  hold_suspicious_links boolean not null default true,
  merge_duplicate_reports boolean not null default true,
  alert_mode text not null default 'important' check (alert_mode in ('important', 'all')),
  daily_summary boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into private.app_settings default values;
alter table private.app_settings enable row level security;

create table private.rate_limits (
  action text primary key,
  max_hits integer not null check (max_hits > 0),
  window_seconds integer not null check (window_seconds > 0)
);
insert into private.rate_limits (action, max_hits, window_seconds) values
  ('signup', 5, 3600),          -- new accounts per connection per hour
  ('report', 10, 3600),         -- reports per connection per hour
  ('publish', 30, 3600),        -- publish actions per founder per hour
  ('track', 60, 3600),          -- counted page events per connection per opportunity per hour
  ('verify_send', 10, 3600);    -- verification emails per account per hour
alter table private.rate_limits enable row level security;

create table private.rate_limit_hits (
  key text not null,
  at timestamptz not null default now()
);
create index rate_limit_hits_key_at on private.rate_limit_hits (key, at);
alter table private.rate_limit_hits enable row level security;

-- Records a hit and returns true, or returns false (without recording) when over the limit.
create function private.rate_limit_ok(p_action text, p_subject text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  cfg private.rate_limits%rowtype;
  k text := p_action || ':' || coalesce(p_subject, 'unknown');
  n integer;
begin
  select * into cfg from private.rate_limits where action = p_action;
  if not found then
    return true;
  end if;
  select count(*) into n from private.rate_limit_hits
   where key = k and at > now() - make_interval(secs => cfg.window_seconds);
  if n >= cfg.max_hits then
    return false;
  end if;
  insert into private.rate_limit_hits (key) values (k);
  -- Occasional cleanup keeps the table small; nothing here outlives two days.
  if random() < 0.02 then
    delete from private.rate_limit_hits where at < now() - interval '2 days';
  end if;
  return true;
end;
$$;

-- Server-only entry point (service role). Subjects are hashes, never raw IP addresses.
create function public.check_rate_limit(p_action text, p_subject text) returns boolean
language sql security definer set search_path = '' as $$
  select private.rate_limit_ok(p_action, p_subject)
$$;
revoke execute on function public.check_rate_limit(text, text) from public, anon, authenticated;

---------------------------------------------------------------------------------------------------
-- Reports
---------------------------------------------------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  target_type text not null check (target_type in ('founder', 'project', 'opportunity')),
  target_id uuid not null,
  founder_id uuid not null references public.founders (id) on delete cascade,
  source text not null default 'visitor' check (source in ('visitor', 'auto')),
  reason text not null check (reason in ('spam_misleading', 'suspicious_fraud', 'inappropriate', 'other')),
  details text check (char_length(details) <= 1000),
  -- Salted daily hash of the reporter's connection, used only to merge duplicates and limit
  -- floods. Cleared after 24 hours. No reporter email or IP is collected.
  fingerprint_hash text,
  status text not null default 'new' check (status in ('new', 'in_review', 'resolved', 'dismissed')),
  important boolean not null default false,
  merged_count integer not null default 0,
  created_at timestamptz not null default now(),
  last_reported_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reports_target_idx on public.reports (target_type, target_id);
create index reports_status_idx on public.reports (status, created_at desc);
alter table public.reports enable row level security;

create table public.report_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('created', 'merged', 'status', 'important')),
  from_status text,
  to_status text,
  admin_id uuid,
  note text
);
alter table public.report_events enable row level security;

-- Intake for visitor reports. Called by the server after rate limiting; never by visitors directly.
create function public.submit_report(
  p_target_type text, p_target_id uuid, p_reason text, p_details text, p_fingerprint text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  existing public.reports%rowtype;
  recent integer;
  rid uuid;
  merge boolean;
begin
  if p_reason not in ('spam_misleading', 'suspicious_fraud', 'inappropriate', 'other') then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  -- Only content that is public right now can be reported.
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

  insert into public.reports (target_type, target_id, founder_id, reason, details, fingerprint_hash, important)
  values (p_target_type, p_target_id, owner, p_reason, nullif(btrim(coalesce(p_details, '')), ''), p_fingerprint,
          p_reason = 'suspicious_fraud' or recent >= 2)
  returning id into rid;
  insert into public.report_events (report_id, kind) values (rid, 'created');

  -- Fingerprints are only needed for a day.
  update public.reports set fingerprint_hash = null
   where fingerprint_hash is not null and created_at < now() - interval '24 hours';
  return rid;
end;
$$;
revoke execute on function public.submit_report(text, uuid, text, text, text) from public, anon, authenticated;

---------------------------------------------------------------------------------------------------
-- Publishing holds and spam checks
---------------------------------------------------------------------------------------------------

create table private.suspicious_domains (domain text primary key);
insert into private.suspicious_domains (domain) values
  ('bit.ly'), ('tinyurl.com'), ('t.co'), ('goo.gl'), ('ow.ly'), ('is.gd'), ('buff.ly'), ('cutt.ly'),
  ('rebrand.ly'), ('shorturl.at'), ('rb.gy'), ('tiny.cc'), ('t.ly'), ('s.id'), ('v.gd'), ('shorte.st'),
  ('adf.ly'), ('bl.ink'), ('soo.gd'), ('clck.ru');
alter table private.suspicious_domains enable row level security;

create table public.publishing_holds (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('founder_profile', 'project', 'opportunity')),
  target_id uuid not null,
  founder_id uuid not null references public.founders (id) on delete cascade,
  revision_id uuid not null,
  -- Internal only; founders are told their submission needs a quick review, not why.
  reason_code text not null check (reason_code in ('suspicious_link', 'duplicate_content')),
  status text not null default 'active' check (status in ('active', 'released', 'superseded')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid
);
create unique index publishing_holds_active_revision on public.publishing_holds (revision_id) where status = 'active';
create index publishing_holds_target_idx on public.publishing_holds (target_type, target_id, status);
alter table public.publishing_holds enable row level security;

create function private.suspicious_url(p_url text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare host text;
begin
  if coalesce(btrim(p_url), '') = '' then
    return false;
  end if;
  host := lower(substring(private.normalize_url(p_url) from '^https?://([^/:?#]+)'));
  if host is null then
    return false;
  end if;
  return host like '%xn--%'
      or exists (select 1 from private.suspicious_domains d where host = d.domain or host like '%.' || d.domain);
end;
$$;

create function private.link_hold(urls text[]) returns text
language sql stable security definer set search_path = '' as $$
  select case when (select hold_suspicious_links from private.app_settings)
               and exists (select 1 from unnest(urls) u where private.suspicious_url(u))
         then 'suspicious_link' end
$$;

-- Records a hold on a new revision; older active holds on the same item are superseded.
create function private.add_hold(p_type text, p_target uuid, p_founder uuid, p_revision uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.publishing_holds set status = 'superseded', resolved_at = now()
   where target_type = p_type and target_id = p_target and status = 'active';
  insert into public.publishing_holds (target_type, target_id, founder_id, revision_id, reason_code)
  values (p_type, p_target, p_founder, p_revision, p_reason);
end;
$$;

-- A clean publish replaces any pending held revision of the same item.
create function private.clear_holds(p_type text, p_target uuid) returns void
language sql security definer set search_path = '' as $$
  update public.publishing_holds set status = 'superseded', resolved_at = now()
   where target_type = p_type and target_id = p_target and status = 'active'
$$;

create function private.opportunity_hold(p_id uuid, d public.opportunity_drafts) returns text
language plpgsql stable security definer set search_path = '' as $$
declare r text;
begin
  r := private.link_hold(array[case when d.response_type = 'link' then d.response_destination end]);
  if r is not null then
    return r;
  end if;
  -- The same title and description already published as a different opportunity.
  if exists (
    select 1 from public.opportunities o join public.opportunity_revisions v on v.id = o.published_revision_id
     where o.id <> p_id and o.publication = 'published'
       and lower(btrim(v.title)) = lower(btrim(d.title)) and lower(btrim(v.what)) = lower(btrim(d.what))) then
    return 'duplicate_content';
  end if;
  return null;
end;
$$;

create function private.project_hold(p_id uuid, d public.project_drafts) returns text
language plpgsql stable security definer set search_path = '' as $$
declare r text;
begin
  r := private.link_hold(array[d.website_url]);
  if r is not null then
    return r;
  end if;
  if exists (
    select 1 from public.projects p join public.project_revisions v on v.id = p.published_revision_id
     where p.id <> p_id and p.publication = 'published'
       and lower(btrim(v.name)) = lower(btrim(d.name))
       and lower(btrim(v.short_description)) = lower(btrim(d.short_description))) then
    return 'duplicate_content';
  end if;
  return null;
end;
$$;

-- Founders may know that something is in review, never why.
create function public.my_holds()
returns table (target_type text, target_id uuid, revision_id uuid, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select h.target_type, h.target_id, h.revision_id, h.created_at from public.publishing_holds h
   where h.founder_id = auth.uid() and h.status = 'active'
$$;
grant execute on function public.my_holds() to authenticated;

---------------------------------------------------------------------------------------------------
-- Publishing with velocity limits and holds. Return types change (they now report holds), so the
-- M3 functions are replaced.
---------------------------------------------------------------------------------------------------

drop function public.publish_profile();
drop function public.publish_project(uuid);
drop function public.publish_opportunity(uuid);
drop function public.publish_first(uuid, uuid);

create function private.require_publish_room(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.rate_limit_ok('publish', uid::text) then
    raise exception 'rate_limited' using errcode = 'FH429';
  end if;
end;
$$;

create function public.publish_profile() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  pd public.founder_profile_drafts%rowtype;
  rev uuid;
  hold text;
begin
  perform private.require_can_publish(uid);
  perform private.require_publish_room(uid);
  select * into pd from public.founder_profile_drafts where founder_id = uid;
  if btrim(pd.name) = '' or btrim(pd.bio) = ''
     or (btrim(pd.website_url) <> '' and not private.is_url(pd.website_url))
     or (btrim(pd.social_url) <> '' and not private.is_url(pd.social_url)) then
    raise exception 'profile_incomplete' using errcode = 'FH422';
  end if;
  insert into public.founder_profile_revisions (founder_id, name, bio, location, website_url, social_url, photo_path)
  values (uid, btrim(pd.name), btrim(pd.bio), btrim(pd.location),
          private.normalize_url(pd.website_url), private.normalize_url(pd.social_url), pd.photo_path)
  returning id into rev;
  hold := private.link_hold(array[pd.website_url, pd.social_url]);
  if hold is not null then
    -- The live profile stays as it is until the change is reviewed.
    perform private.add_hold('founder_profile', uid, uid, rev, hold);
  else
    perform private.clear_holds('founder_profile', uid);
    update public.founders set published_profile_revision_id = rev, updated_at = now() where id = uid;
  end if;
  return jsonb_build_object('held', hold is not null);
end;
$$;

create function public.publish_project(p_project_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  p public.projects%rowtype;
  d public.project_drafts%rowtype;
  rev uuid;
  s text;
  hold text;
begin
  perform private.require_can_publish(uid);
  select * into p from public.projects where id = p_project_id and founder_id = uid for update;
  if not found then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  select * into d from public.project_drafts where project_id = p_project_id;
  if btrim(d.name) = '' or btrim(d.short_description) = '' or d.stage is null
     or (btrim(d.website_url) <> '' and not private.is_url(d.website_url)) then
    raise exception 'project_incomplete' using errcode = 'FH422';
  end if;
  perform private.require_publish_room(uid);
  insert into public.project_revisions (project_id, founder_id, name, short_description, stage, category, location, website_url, about, logo_path)
  values (p_project_id, uid, btrim(d.name), btrim(d.short_description), d.stage, btrim(d.category), btrim(d.location),
          private.normalize_url(d.website_url), btrim(d.about), d.logo_path)
  returning id into rev;
  s := coalesce(p.slug, private.unique_slug(d.name, 'project'));
  hold := private.project_hold(p_project_id, d);
  if hold is not null then
    perform private.add_hold('project', p_project_id, uid, rev, hold);
  else
    perform private.clear_holds('project', p_project_id);
  end if;
  update public.projects
     set published_revision_id = case when hold is null or p.published_revision_id is null then rev else p.published_revision_id end,
         slug = s, publication = 'published',
         first_published_at = coalesce(first_published_at, now()), updated_at = now()
   where id = p_project_id;
  return jsonb_build_object('slug', s, 'held', hold is not null);
end;
$$;

create function public.publish_opportunity(p_opportunity_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  o public.opportunities%rowtype;
  d public.opportunity_drafts%rowtype;
  rev uuid;
  s text;
  hold text;
begin
  perform private.require_can_publish(uid);
  select * into o from public.opportunities where id = p_opportunity_id and founder_id = uid for update;
  if not found then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  select * into d from public.opportunity_drafts where opportunity_id = p_opportunity_id;
  if btrim(d.title) = '' or d.category is null or btrim(d.what) = '' or btrim(d.involve) = ''
     or btrim(d.gain) = '' or d.compensation is null then
    raise exception 'opportunity_incomplete' using errcode = 'FH422';
  end if;
  if d.response_type = 'link' and not private.is_url(d.response_destination) then
    raise exception 'opportunity_incomplete' using errcode = 'FH422';
  end if;
  if d.response_type = 'email' and (not private.is_email(d.response_destination)
       or not private.response_email_allowed(uid, d.response_destination)) then
    raise exception 'response_email_not_verified' using errcode = 'FH422';
  end if;
  if d.project_id is not null and not exists (
       select 1 from public.projects where id = d.project_id and founder_id = uid and publication = 'published') then
    raise exception 'linked_project_not_published' using errcode = 'FH422';
  end if;
  perform private.require_publish_room(uid);
  insert into public.opportunity_revisions (opportunity_id, founder_id, project_id, title, category, what, involve, gain,
    compensation, location_type, location_text, deadline, response_type, response_destination)
  values (p_opportunity_id, uid, d.project_id, btrim(d.title), d.category, btrim(d.what), btrim(d.involve), btrim(d.gain),
    d.compensation, d.location_type,
    case when d.location_type = 'in_person' then btrim(d.location_text) else '' end,
    d.deadline, d.response_type,
    case when d.response_type = 'link' then private.normalize_url(d.response_destination)
         else lower(btrim(d.response_destination)) end)
  returning id into rev;
  s := coalesce(o.slug, private.unique_slug(d.title, 'opportunity'));
  hold := private.opportunity_hold(p_opportunity_id, d);
  if hold is not null then
    perform private.add_hold('opportunity', p_opportunity_id, uid, rev, hold);
  else
    perform private.clear_holds('opportunity', p_opportunity_id);
  end if;
  update public.opportunities
     set published_revision_id = case when hold is null or o.published_revision_id is null then rev else o.published_revision_id end,
         slug = s, publication = 'published',
         status = case when o.publication = 'never' then 'open' else o.status end,
         first_published_at = coalesce(first_published_at, now()), updated_at = now()
   where id = p_opportunity_id;
  return jsonb_build_object('slug', s, 'held', hold is not null);
end;
$$;

-- First publication from onboarding, now with velocity limits and holds. Held revisions are
-- recorded and stay out of public view until reviewed (M5); the rest goes live together.
create function public.publish_first(p_project_id uuid, p_opportunity_id uuid)
returns table (founder_slug text, project_slug text, opportunity_slug text, held boolean)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  f public.founders%rowtype;
  pd public.founder_profile_drafts%rowtype;
  prj public.project_drafts%rowtype;
  opp public.opportunity_drafts%rowtype;
  rev uuid;
  f_slug text;
  p_slug text;
  o_slug text;
  hold text;
  any_held boolean := false;
begin
  select * into f from public.founders where id = uid for update;
  if f.account_status <> 'active' or f.deletion_requested_at is not null then
    raise exception 'not_allowed' using errcode = 'FH403';
  end if;
  if f.first_published_at is not null then
    raise exception 'already_published' using errcode = 'FH403';
  end if;
  if f.email_verified_at is null then
    raise exception 'email_not_verified' using errcode = 'FH403';
  end if;

  select * into pd from public.founder_profile_drafts where founder_id = uid;
  if btrim(pd.name) = '' or btrim(pd.bio) = ''
     or (btrim(pd.website_url) <> '' and not private.is_url(pd.website_url))
     or (btrim(pd.social_url) <> '' and not private.is_url(pd.social_url)) then
    raise exception 'profile_incomplete' using errcode = 'FH422';
  end if;
  if p_project_id is null and p_opportunity_id is null then
    raise exception 'nothing_to_publish' using errcode = 'FH422';
  end if;

  if p_project_id is not null then
    select d.* into prj from public.project_drafts d join public.projects p on p.id = d.project_id
     where d.project_id = p_project_id and d.founder_id = uid and p.publication = 'never'
     for update of p;
    if not found then
      raise exception 'not_found' using errcode = 'FH404';
    end if;
    if btrim(prj.name) = '' or btrim(prj.short_description) = '' or prj.stage is null
       or (btrim(prj.website_url) <> '' and not private.is_url(prj.website_url)) then
      raise exception 'project_incomplete' using errcode = 'FH422';
    end if;
  end if;

  if p_opportunity_id is not null then
    select d.* into opp from public.opportunity_drafts d join public.opportunities o on o.id = d.opportunity_id
     where d.opportunity_id = p_opportunity_id and d.founder_id = uid and o.publication = 'never'
     for update of o;
    if not found then
      raise exception 'not_found' using errcode = 'FH404';
    end if;
    if btrim(opp.title) = '' or opp.category is null or btrim(opp.what) = '' or btrim(opp.involve) = ''
       or btrim(opp.gain) = '' or opp.compensation is null then
      raise exception 'opportunity_incomplete' using errcode = 'FH422';
    end if;
    if opp.response_type = 'link' and not private.is_url(opp.response_destination) then
      raise exception 'opportunity_incomplete' using errcode = 'FH422';
    end if;
    if opp.response_type = 'email' then
      if not private.is_email(opp.response_destination)
         or not private.response_email_allowed(uid, opp.response_destination) then
        raise exception 'response_email_not_verified' using errcode = 'FH422';
      end if;
    end if;
    if opp.project_id is not null and opp.project_id is distinct from p_project_id then
      raise exception 'linked_project_not_published' using errcode = 'FH422';
    end if;
  end if;

  perform private.require_publish_room(uid);

  insert into public.founder_profile_revisions (founder_id, name, bio, location, website_url, social_url, photo_path)
  values (uid, btrim(pd.name), btrim(pd.bio), btrim(pd.location),
          private.normalize_url(pd.website_url), private.normalize_url(pd.social_url), pd.photo_path)
  returning id into rev;
  hold := private.link_hold(array[pd.website_url, pd.social_url]);
  if hold is not null then
    perform private.add_hold('founder_profile', uid, uid, rev, hold);
    any_held := true;
  end if;
  f_slug := private.unique_slug(pd.name, 'founder');
  update public.founders
     set published_profile_revision_id = rev, slug = f_slug, first_published_at = now(),
         onboarding_step = 3, updated_at = now()
   where id = uid;

  if p_project_id is not null then
    insert into public.project_revisions (project_id, founder_id, name, short_description, stage, category, location, website_url, about, logo_path)
    values (p_project_id, uid, btrim(prj.name), btrim(prj.short_description), prj.stage, btrim(prj.category),
            btrim(prj.location), private.normalize_url(prj.website_url), btrim(prj.about), prj.logo_path)
    returning id into rev;
    hold := private.project_hold(p_project_id, prj);
    if hold is not null then
      perform private.add_hold('project', p_project_id, uid, rev, hold);
      any_held := true;
    end if;
    p_slug := private.unique_slug(prj.name, 'project');
    update public.projects
       set published_revision_id = rev, slug = p_slug, publication = 'published',
           first_published_at = now(), updated_at = now()
     where id = p_project_id;
  end if;

  if p_opportunity_id is not null then
    insert into public.opportunity_revisions (opportunity_id, founder_id, project_id, title, category, what, involve, gain,
      compensation, location_type, location_text, deadline, response_type, response_destination)
    values (p_opportunity_id, uid, opp.project_id, btrim(opp.title), opp.category, btrim(opp.what), btrim(opp.involve),
      btrim(opp.gain), opp.compensation, opp.location_type,
      case when opp.location_type = 'in_person' then btrim(opp.location_text) else '' end,
      opp.deadline, opp.response_type,
      case when opp.response_type = 'link' then private.normalize_url(opp.response_destination)
           else lower(btrim(opp.response_destination)) end)
    returning id into rev;
    hold := private.opportunity_hold(p_opportunity_id, opp);
    if hold is not null then
      perform private.add_hold('opportunity', p_opportunity_id, uid, rev, hold);
      any_held := true;
    end if;
    o_slug := private.unique_slug(opp.title, 'opportunity');
    update public.opportunities
       set published_revision_id = rev, slug = o_slug, publication = 'published', status = 'open',
           first_published_at = now(), updated_at = now()
     where id = p_opportunity_id;
  end if;

  return query select f_slug, p_slug, o_slug, any_held;
end;
$$;

grant execute on function public.publish_profile(), public.publish_project(uuid), public.publish_opportunity(uuid),
  public.publish_first(uuid, uuid) to authenticated;

---------------------------------------------------------------------------------------------------
-- Measurement intake moves behind the server (rate limited there); visitors can't call it.
---------------------------------------------------------------------------------------------------

drop function public.record_opportunity_event(uuid, text);

create function public.record_opportunity_event(p_opportunity_id uuid, p_kind text, p_viewer uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  if p_kind not in ('view', 'respond') then
    return;
  end if;
  select founder_id into owner from public.public_opportunities where id = p_opportunity_id;
  if owner is null or owner = p_viewer then
    return;
  end if;
  insert into public.opportunity_daily_stats (opportunity_id, day, views, respond_clicks)
  values (p_opportunity_id, current_date, (p_kind = 'view')::int, (p_kind = 'respond')::int)
  on conflict (opportunity_id, day) do update
    set views = public.opportunity_daily_stats.views + excluded.views,
        respond_clicks = public.opportunity_daily_stats.respond_clicks + excluded.respond_clicks;
end;
$$;
revoke execute on function public.record_opportunity_event(uuid, text, uuid) from public, anon, authenticated;

---------------------------------------------------------------------------------------------------
-- Public views: a published revision with an active hold is not public. Columns are unchanged.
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
   and not exists (select 1 from public.publishing_holds h where h.status = 'active' and h.revision_id in (r.id, fr.id));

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
   and not exists (select 1 from public.publishing_holds h where h.status = 'active' and h.revision_id in (r.id, fr.id));

create or replace view public.public_founders as
select f.id, f.slug, r.name, r.bio, r.location, r.website_url, r.social_url, f.avatar_tone, f.first_published_at,
       lower(concat_ws(' ', r.name, r.location, r.bio,
                       (select string_agg(pp.name, ' ') from public.public_projects pp where pp.founder_id = f.id))) as search_text,
       r.photo_path
  from public.founders f
  join public.founder_profile_revisions r on r.id = f.published_profile_revision_id
 where f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and not exists (select 1 from public.publishing_holds h where h.status = 'active' and h.revision_id = r.id)
   and (exists (select 1 from public.public_projects pp where pp.founder_id = f.id)
        or exists (select 1 from public.public_opportunities po where po.founder_id = f.id));
