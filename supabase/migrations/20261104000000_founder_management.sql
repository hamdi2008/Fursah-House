-- M3: founder management. More drafts after onboarding, publishing changes, unpublishing,
-- opportunity status, hiding the whole public presence, deletion requests, photos and logos,
-- verified alternative response emails, and minimal measurement (views and Respond clicks).

---------------------------------------------------------------------------------------------------
-- Images: drafts keep a path in the private "drafts" bucket; publishing copies a re-encoded file
-- to the same path in the public "public-media" bucket (server side) and the revision keeps it.
---------------------------------------------------------------------------------------------------

alter table public.founder_profile_drafts add column photo_path text check (photo_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+\.webp$');
alter table public.founder_profile_revisions add column photo_path text;
alter table public.project_drafts add column logo_path text check (logo_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+\.webp$');
alter table public.project_revisions add column logo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('drafts', 'drafts', false, 5242880, array['image/webp']),
       ('public-media', 'public-media', true, 5242880, array['image/webp'])
on conflict (id) do nothing;

-- Founders manage files only in their own folder of the private bucket. Nobody but the server
-- (service role) writes to the public bucket.
create policy "founders read own draft media" on storage.objects for select to authenticated
  using (bucket_id = 'drafts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "founders upload own draft media" on storage.objects for insert to authenticated
  with check (bucket_id = 'drafts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "founders delete own draft media" on storage.objects for delete to authenticated
  using (bucket_id = 'drafts' and (storage.foldername(name))[1] = (select auth.uid())::text);

create function private.own_draft_media(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_path is null or (
    split_part(p_path, '/', 1) = auth.uid()::text
    and exists (select 1 from storage.objects where bucket_id = 'drafts' and name = p_path)
  )
$$;

create function public.set_profile_photo(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if not private.own_draft_media(p_path) then
    raise exception 'not_your_file' using errcode = 'FH403';
  end if;
  -- No version bump: the photo is saved separately from the autosaved text fields.
  update public.founder_profile_drafts set photo_path = p_path, updated_at = now()
   where founder_id = uid;
end;
$$;

create function public.set_project_logo(p_project_id uuid, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if not private.own_draft_media(p_path) then
    raise exception 'not_your_file' using errcode = 'FH403';
  end if;
  update public.project_drafts set logo_path = p_path, updated_at = now()
   where project_id = p_project_id and founder_id = uid;
  if not found then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
end;
$$;

---------------------------------------------------------------------------------------------------
-- Verified alternative response emails (approved decision: verify before exposing)
---------------------------------------------------------------------------------------------------

create table private.response_email_verifications (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null references public.founders (id) on delete cascade,
  email text not null check (email = lower(email) and private.is_email(email)),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  verified_at timestamptz
);
alter table private.response_email_verifications enable row level security;
create index response_email_verifications_founder_idx on private.response_email_verifications (founder_id, email);

-- True when the founder may show this address publicly: their login email or a verified one.
create function private.response_email_allowed(p_founder uuid, p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select lower(btrim(p_email)) = (select lower(email) from auth.users where id = p_founder)
      or exists (select 1 from private.response_email_verifications
                  where founder_id = p_founder and email = lower(btrim(p_email)) and verified_at is not null)
$$;

-- The server generates the token, emails it, and stores only its SHA-256 hash here.
create function public.request_response_email_verification(p_email text, p_token_hash text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  e text := lower(btrim(p_email));
begin
  if not private.is_email(e) or length(p_token_hash) <> 64 then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  if private.response_email_allowed(uid, e) then
    return 'already_verified';
  end if;
  if (select count(*) from private.response_email_verifications
       where founder_id = uid and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited' using errcode = 'FH429';
  end if;
  insert into private.response_email_verifications (founder_id, email, token_hash) values (uid, e, p_token_hash);
  return 'sent';
end;
$$;

-- Anyone holding the emailed link can confirm it (the address owner may not have an account).
create function public.confirm_response_email(p_token_hash text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v private.response_email_verifications%rowtype;
begin
  select * into v from private.response_email_verifications where token_hash = p_token_hash for update;
  if not found or v.verified_at is not null or v.expires_at < now() then
    raise exception 'invalid_or_expired' using errcode = 'FH410';
  end if;
  update private.response_email_verifications set verified_at = now() where id = v.id;
  return v.email;
end;
$$;

create function public.my_verified_response_emails()
returns setof text
language sql stable security definer set search_path = '' as $$
  select distinct email from private.response_email_verifications
   where founder_id = auth.uid() and verified_at is not null
$$;

---------------------------------------------------------------------------------------------------
-- Drafts after onboarding
---------------------------------------------------------------------------------------------------

-- Not a publishing limit: a guard against runaway draft creation (unpublished drafts only).
create function private.check_draft_room(uid uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if (select count(*) from public.projects where founder_id = uid and publication = 'never')
     + (select count(*) from public.opportunities where founder_id = uid and publication = 'never') >= 50 then
    raise exception 'too_many_drafts' using errcode = 'FH429';
  end if;
end;
$$;

create function public.create_project_draft() returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); pid uuid;
begin
  perform private.check_draft_room(uid);
  insert into public.projects (founder_id) values (uid) returning id into pid;
  insert into public.project_drafts (project_id, founder_id) values (pid, uid);
  return pid;
end;
$$;

create function public.create_opportunity_draft(p_project_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); oid uuid; login_email text;
begin
  perform private.check_draft_room(uid);
  if p_project_id is not null and not exists (select 1 from public.projects where id = p_project_id and founder_id = uid) then
    raise exception 'project_not_yours' using errcode = 'FH403';
  end if;
  select email into login_email from auth.users where id = uid;
  insert into public.opportunities (founder_id) values (uid) returning id into oid;
  insert into public.opportunity_drafts (opportunity_id, founder_id, project_id, response_destination)
  values (oid, uid, p_project_id, coalesce(lower(login_email), ''));
  return oid;
end;
$$;

-- Only never-published drafts can be deleted (published content is unpublished instead).
create function public.delete_draft(p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if p_kind = 'project' then
    delete from public.projects where id = p_id and founder_id = uid and publication = 'never';
  elsif p_kind = 'opportunity' then
    delete from public.opportunities where id = p_id and founder_id = uid and publication = 'never';
  else
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  if not found then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  update public.founders
     set onboarding_project_id = case when onboarding_project_id = p_id then null else onboarding_project_id end,
         onboarding_opportunity_id = case when onboarding_opportunity_id = p_id then null else onboarding_opportunity_id end
   where id = uid;
end;
$$;

---------------------------------------------------------------------------------------------------
-- Publishing after onboarding. Each publish validates the draft, writes an immutable revision
-- and makes it current. Slugs are only set the first time. Account restrictions always apply.
---------------------------------------------------------------------------------------------------

create function private.require_can_publish(uid uuid) returns public.founders
language plpgsql set search_path = '' as $$
declare f public.founders%rowtype;
begin
  select * into f from public.founders where id = uid for update;
  if f.account_status <> 'active' or f.deletion_requested_at is not null then
    raise exception 'not_allowed' using errcode = 'FH403';
  end if;
  if f.email_verified_at is null then
    raise exception 'email_not_verified' using errcode = 'FH403';
  end if;
  if f.first_published_at is null then
    raise exception 'finish_setup' using errcode = 'FH403';
  end if;
  return f;
end;
$$;

create function public.publish_profile() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); pd public.founder_profile_drafts%rowtype; rev uuid;
begin
  perform private.require_can_publish(uid);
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
  update public.founders set published_profile_revision_id = rev, updated_at = now() where id = uid;
end;
$$;

create function public.publish_project(p_project_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); p public.projects%rowtype; d public.project_drafts%rowtype; rev uuid; s text;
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
  insert into public.project_revisions (project_id, founder_id, name, short_description, stage, category, location, website_url, about, logo_path)
  values (p_project_id, uid, btrim(d.name), btrim(d.short_description), d.stage, btrim(d.category), btrim(d.location),
          private.normalize_url(d.website_url), btrim(d.about), d.logo_path)
  returning id into rev;
  s := coalesce(p.slug, private.unique_slug(d.name, 'project'));
  update public.projects
     set published_revision_id = rev, slug = s, publication = 'published',
         first_published_at = coalesce(first_published_at, now()), updated_at = now()
   where id = p_project_id;
  return s;
end;
$$;

create function public.publish_opportunity(p_opportunity_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); o public.opportunities%rowtype; d public.opportunity_drafts%rowtype; rev uuid; s text;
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
  update public.opportunities
     set published_revision_id = rev, slug = s, publication = 'published',
         status = case when o.publication = 'never' then 'open' else o.status end,
         first_published_at = coalesce(first_published_at, now()), updated_at = now()
   where id = p_opportunity_id;
  return s;
end;
$$;

-- Unpublishing keeps the content, revision and URL. An unpublished project's opportunities stay
-- on the founder profile without the project link (the public views already drop the link).
create function public.unpublish_item(p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if p_kind = 'project' then
    update public.projects set publication = 'unpublished', updated_at = now()
     where id = p_id and founder_id = uid and publication = 'published';
  elsif p_kind = 'opportunity' then
    update public.opportunities set publication = 'unpublished', updated_at = now()
     where id = p_id and founder_id = uid and publication = 'published';
  else
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  if not found then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
end;
$$;

-- Open / Paused / Closed. Allowed for published and unpublished opportunities (not drafts).
create function public.set_opportunity_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid(); f public.founders%rowtype;
begin
  if p_status not in ('open', 'paused', 'closed') then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  select * into f from public.founders where id = uid;
  -- Reopening can't be used to bypass an account restriction.
  if p_status = 'open' and f.account_status <> 'active' then
    raise exception 'not_allowed' using errcode = 'FH403';
  end if;
  update public.opportunities set status = p_status, updated_at = now()
   where id = p_id and founder_id = uid and publication <> 'never';
  if not found then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
end;
$$;

-- Hide or show the founder's whole public presence without deleting anything.
create function public.set_presence_hidden(p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  update public.founders set presence_hidden = coalesce(p_hidden, false), updated_at = now() where id = uid;
end;
$$;

-- Takes everything off public pages at once. Permanent deletion is a later, separate job (M7, D5).
create function public.set_deletion_requested(p_requested boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  update public.founders
     set deletion_requested_at = case when p_requested then coalesce(deletion_requested_at, now()) end, updated_at = now()
   where id = uid;
end;
$$;

---------------------------------------------------------------------------------------------------
-- Measurement: daily counters only. No visitor identifiers are stored. A click on Respond is an
-- outbound click, never a confirmed contact.
---------------------------------------------------------------------------------------------------

create table public.opportunity_daily_stats (
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  day date not null default current_date,
  views integer not null default 0,
  respond_clicks integer not null default 0,
  primary key (opportunity_id, day)
);
alter table public.opportunity_daily_stats enable row level security;
create policy "founders read own stats" on public.opportunity_daily_stats for select to authenticated
  using (exists (select 1 from public.opportunities o where o.id = opportunity_id and o.founder_id = (select auth.uid())));
grant select on public.opportunity_daily_stats to authenticated;

create function public.record_opportunity_event(p_opportunity_id uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  if p_kind not in ('view', 'respond') then
    return;
  end if;
  -- Only public opportunities are counted, and never the owner's own visits.
  select founder_id into owner from public.public_opportunities where id = p_opportunity_id;
  if owner is null or owner = auth.uid() then
    return;
  end if;
  insert into public.opportunity_daily_stats (opportunity_id, day, views, respond_clicks)
  values (p_opportunity_id, current_date, (p_kind = 'view')::int, (p_kind = 'respond')::int)
  on conflict (opportunity_id, day) do update
    set views = public.opportunity_daily_stats.views + excluded.views,
        respond_clicks = public.opportunity_daily_stats.respond_clicks + excluded.respond_clicks;
end;
$$;

---------------------------------------------------------------------------------------------------
-- Public views gain the published photo/logo paths (appended columns; visibility unchanged).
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
   and f.published_profile_revision_id is not null;

create or replace view public.public_founders as
select f.id, f.slug, r.name, r.bio, r.location, r.website_url, r.social_url, f.avatar_tone, f.first_published_at,
       lower(concat_ws(' ', r.name, r.location, r.bio,
                       (select string_agg(pp.name, ' ') from public.public_projects pp where pp.founder_id = f.id))) as search_text,
       r.photo_path
  from public.founders f
  join public.founder_profile_revisions r on r.id = f.published_profile_revision_id
 where f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and (exists (select 1 from public.public_projects pp where pp.founder_id = f.id)
        or exists (select 1 from public.public_opportunities po where po.founder_id = f.id));

---------------------------------------------------------------------------------------------------
-- First publication (from onboarding) now carries the photo/logo and allows verified response emails.
---------------------------------------------------------------------------------------------------

create or replace function public.publish_first(p_project_id uuid, p_opportunity_id uuid)
returns table (founder_slug text, project_slug text, opportunity_slug text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  f public.founders%rowtype;
  pd public.founder_profile_drafts%rowtype;
  prj public.project_drafts%rowtype;
  opp public.opportunity_drafts%rowtype;
  account_email text;
  rev_id uuid;
  f_slug text;
  p_slug text;
  o_slug text;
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
      -- The login email, or an alternative address verified through its emailed link.
      if not private.is_email(opp.response_destination)
         or not private.response_email_allowed(uid, opp.response_destination) then
        raise exception 'response_email_not_verified' using errcode = 'FH422';
      end if;
    end if;
    -- A linked project must be published with it (on first publication no other project is public).
    if opp.project_id is not null and opp.project_id is distinct from p_project_id then
      raise exception 'linked_project_not_published' using errcode = 'FH422';
    end if;
  end if;

  -- Everything checks out: write revisions and make them public together.
  insert into public.founder_profile_revisions (founder_id, name, bio, location, website_url, social_url, photo_path)
  values (uid, btrim(pd.name), btrim(pd.bio), btrim(pd.location),
          private.normalize_url(pd.website_url), private.normalize_url(pd.social_url), pd.photo_path)
  returning id into rev_id;

  f_slug := private.unique_slug(pd.name, 'founder');
  update public.founders
     set published_profile_revision_id = rev_id, slug = f_slug, first_published_at = now(),
         onboarding_step = 3, updated_at = now()
   where id = uid;

  if p_project_id is not null then
    insert into public.project_revisions (project_id, founder_id, name, short_description, stage, category, location, website_url, about, logo_path)
    values (p_project_id, uid, btrim(prj.name), btrim(prj.short_description), prj.stage, btrim(prj.category),
            btrim(prj.location), private.normalize_url(prj.website_url), btrim(prj.about), prj.logo_path)
    returning id into rev_id;
    p_slug := private.unique_slug(prj.name, 'project');
    update public.projects
       set published_revision_id = rev_id, slug = p_slug, publication = 'published',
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
    returning id into rev_id;
    o_slug := private.unique_slug(opp.title, 'opportunity');
    update public.opportunities
       set published_revision_id = rev_id, slug = o_slug, publication = 'published', status = 'open',
           first_published_at = now(), updated_at = now()
     where id = p_opportunity_id;
  end if;

  return query select f_slug, p_slug, o_slug;
end;
$$;

---------------------------------------------------------------------------------------------------
-- Grants
---------------------------------------------------------------------------------------------------

grant execute on function
  public.set_profile_photo(text),
  public.set_project_logo(uuid, text),
  public.request_response_email_verification(text, text),
  public.my_verified_response_emails(),
  public.create_project_draft(),
  public.create_opportunity_draft(uuid),
  public.delete_draft(text, uuid),
  public.publish_profile(),
  public.publish_project(uuid),
  public.publish_opportunity(uuid),
  public.unpublish_item(text, uuid),
  public.set_opportunity_status(uuid, text),
  public.set_presence_hidden(boolean),
  public.set_deletion_requested(boolean)
  to authenticated;

grant execute on function public.confirm_response_email(text), public.record_opportunity_event(uuid, text)
  to anon, authenticated;
