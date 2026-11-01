-- M1: founder accounts, private drafts, immutable published revisions, first publication,
-- email-verification record, and the public views every public read goes through.
--
-- Rules enforced here (not in the app):
--   * founders read and write only their own drafts; nobody writes tables directly, only via functions
--   * opportunities can only link to the same founder's projects (composite foreign keys)
--   * publishing needs a verified email, a complete profile and at least one complete item
--   * first publication is one transaction; slugs are fixed when first published
--   * anon/authenticated read public data only through the public_* views

create extension if not exists unaccent with schema extensions;

---------------------------------------------------------------------------------------------------
-- Helpers
---------------------------------------------------------------------------------------------------

-- Same rules as src/lib/validation.ts.
create function private.is_email(v text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(btrim(v), '') ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'
$$;

-- Accepts "example.com/path" or "http(s)://example.com/path"; rejects other schemes.
create function private.is_url(v text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(btrim(v), '') ~* '^(https?://)?([a-z0-9-]+\.)+[a-z]{2,}(/\S*)?$'
$$;

create function private.normalize_url(v text) returns text
language sql immutable set search_path = '' as $$
  select case
    when coalesce(btrim(v), '') = '' then ''
    when btrim(v) ~* '^https?://' then btrim(v)
    else 'https://' || btrim(v)
  end
$$;

create function private.slugify(v text) returns text
language sql stable set search_path = '' as $$
  select btrim(left(btrim(regexp_replace(lower(extensions.unaccent(coalesce(v, ''))), '[^a-z0-9]+', '-', 'g'), '-'), 60), '-')
$$;

-- Revisions are immutable once written (they may still be deleted with their owner).
create function private.forbid_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'published revisions are immutable' using errcode = 'FH400';
end;
$$;

---------------------------------------------------------------------------------------------------
-- Founders and profile drafts / revisions
---------------------------------------------------------------------------------------------------

create table public.founders (
  id uuid primary key references auth.users (id) on delete cascade,
  slug text unique,
  -- Set only by record_email_verification(). auth.users.email_confirmed_at is NOT a signal
  -- (sign-up auto-confirms so founders can draft before verifying).
  email_verified_at timestamptz,
  account_status text not null default 'active' check (account_status in ('active', 'restricted')),
  presence_hidden boolean not null default false,
  deletion_requested_at timestamptz,
  onboarding_step smallint not null default 1 check (onboarding_step between 1 and 3),
  onboarding_path text check (onboarding_path in ('project', 'opportunity', 'both')),
  onboarding_project_id uuid,
  onboarding_opportunity_id uuid,
  published_profile_revision_id uuid,
  first_published_at timestamptz,
  -- Index into the avatar colour pairs used for initials.
  avatar_tone smallint not null default (floor(random() * 5))::smallint check (avatar_tone between 0 and 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.founder_profile_drafts (
  founder_id uuid primary key references public.founders (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  bio text not null default '' check (char_length(bio) <= 160),
  location text not null default '' check (char_length(location) <= 80),
  website_url text not null default '' check (char_length(website_url) <= 300),
  social_url text not null default '' check (char_length(social_url) <= 300),
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

create table public.founder_profile_revisions (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null references public.founders (id) on delete cascade,
  name text not null,
  bio text not null,
  location text not null,
  website_url text not null,
  social_url text not null,
  published_at timestamptz not null default now()
);
create trigger founder_profile_revisions_immutable before update on public.founder_profile_revisions
  for each row execute function private.forbid_update();

alter table public.founders
  add constraint founders_published_profile_revision_fk
  foreign key (published_profile_revision_id) references public.founder_profile_revisions (id);

---------------------------------------------------------------------------------------------------
-- Projects
---------------------------------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null references public.founders (id) on delete cascade,
  slug text unique,
  publication text not null default 'never' check (publication in ('never', 'published', 'unpublished')),
  published_revision_id uuid,
  first_published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, founder_id)
);
create index projects_founder_idx on public.projects (founder_id);

create table public.project_drafts (
  project_id uuid primary key,
  founder_id uuid not null,
  name text not null default '' check (char_length(name) <= 80),
  short_description text not null default '' check (char_length(short_description) <= 160),
  stage text check (stage in ('Idea', 'Building', 'Launched', 'Growing')),
  category text not null default '' check (char_length(category) <= 60),
  location text not null default '' check (char_length(location) <= 80),
  website_url text not null default '' check (char_length(website_url) <= 300),
  about text not null default '' check (char_length(about) <= 1200),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  foreign key (project_id, founder_id) references public.projects (id, founder_id) on delete cascade
);

create table public.project_revisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  founder_id uuid not null,
  name text not null,
  short_description text not null,
  stage text not null check (stage in ('Idea', 'Building', 'Launched', 'Growing')),
  category text not null,
  location text not null,
  website_url text not null,
  about text not null,
  published_at timestamptz not null default now(),
  foreign key (project_id, founder_id) references public.projects (id, founder_id) on delete cascade
);
create trigger project_revisions_immutable before update on public.project_revisions
  for each row execute function private.forbid_update();

alter table public.projects
  add constraint projects_published_revision_fk
  foreign key (published_revision_id) references public.project_revisions (id);

---------------------------------------------------------------------------------------------------
-- Opportunities
---------------------------------------------------------------------------------------------------

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null references public.founders (id) on delete cascade,
  slug text unique,
  publication text not null default 'never' check (publication in ('never', 'published', 'unpublished')),
  published_revision_id uuid,
  -- Founder-controlled lifecycle, separate from publication and (later) moderation.
  status text not null default 'open' check (status in ('open', 'paused', 'closed')),
  first_published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, founder_id)
);
create index opportunities_founder_idx on public.opportunities (founder_id);

create table public.opportunity_drafts (
  opportunity_id uuid primary key,
  founder_id uuid not null,
  project_id uuid,
  title text not null default '' check (char_length(title) <= 100),
  category text check (category in ('Paid Work', 'Cofounders', 'Partnerships', 'Early Users', 'Customers', 'Support', 'Other')),
  what text not null default '' check (char_length(what) <= 600),
  involve text not null default '' check (char_length(involve) <= 600),
  gain text not null default '' check (char_length(gain) <= 600),
  compensation text check (compensation in ('Paid', 'Unpaid', 'Equity only', 'Other benefit')),
  location_type text check (location_type in ('remote', 'in_person')),
  location_text text not null default '' check (char_length(location_text) <= 80),
  deadline date,
  response_type text not null default 'email' check (response_type in ('email', 'link')),
  response_destination text not null default '' check (char_length(response_destination) <= 300),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  foreign key (opportunity_id, founder_id) references public.opportunities (id, founder_id) on delete cascade,
  -- An opportunity can only be linked to a project owned by the same founder.
  foreign key (project_id, founder_id) references public.projects (id, founder_id) on delete set null (project_id)
);

create table public.opportunity_revisions (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null,
  founder_id uuid not null,
  project_id uuid,
  title text not null,
  category text not null check (category in ('Paid Work', 'Cofounders', 'Partnerships', 'Early Users', 'Customers', 'Support', 'Other')),
  what text not null,
  involve text not null,
  gain text not null,
  compensation text not null check (compensation in ('Paid', 'Unpaid', 'Equity only', 'Other benefit')),
  location_type text,
  location_text text not null,
  deadline date,
  response_type text not null check (response_type in ('email', 'link')),
  response_destination text not null,
  published_at timestamptz not null default now(),
  foreign key (opportunity_id, founder_id) references public.opportunities (id, founder_id) on delete cascade,
  foreign key (project_id, founder_id) references public.projects (id, founder_id) on delete set null (project_id)
);
create trigger opportunity_revisions_immutable before update on public.opportunity_revisions
  for each row execute function private.forbid_update();

alter table public.opportunities
  add constraint opportunities_published_revision_fk
  foreign key (published_revision_id) references public.opportunity_revisions (id);

alter table public.founders
  add constraint founders_onboarding_project_fk
    foreign key (onboarding_project_id, id) references public.projects (id, founder_id) on delete set null (onboarding_project_id),
  add constraint founders_onboarding_opportunity_fk
    foreign key (onboarding_opportunity_id, id) references public.opportunities (id, founder_id) on delete set null (onboarding_opportunity_id);

---------------------------------------------------------------------------------------------------
-- Row level security: founders can read their own rows. No direct writes for anyone.
---------------------------------------------------------------------------------------------------

alter table public.founders enable row level security;
alter table public.founder_profile_drafts enable row level security;
alter table public.founder_profile_revisions enable row level security;
alter table public.projects enable row level security;
alter table public.project_drafts enable row level security;
alter table public.project_revisions enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_drafts enable row level security;
alter table public.opportunity_revisions enable row level security;

create policy "founders read own" on public.founders for select to authenticated using (id = (select auth.uid()));
create policy "founders read own" on public.founder_profile_drafts for select to authenticated using (founder_id = (select auth.uid()));
create policy "founders read own" on public.founder_profile_revisions for select to authenticated using (founder_id = (select auth.uid()));
create policy "founders read own" on public.projects for select to authenticated using (founder_id = (select auth.uid()));
create policy "founders read own" on public.project_drafts for select to authenticated using (founder_id = (select auth.uid()));
create policy "founders read own" on public.project_revisions for select to authenticated using (founder_id = (select auth.uid()));
create policy "founders read own" on public.opportunities for select to authenticated using (founder_id = (select auth.uid()));
create policy "founders read own" on public.opportunity_drafts for select to authenticated using (founder_id = (select auth.uid()));
create policy "founders read own" on public.opportunity_revisions for select to authenticated using (founder_id = (select auth.uid()));

grant select on public.founders, public.founder_profile_drafts, public.founder_profile_revisions,
  public.projects, public.project_drafts, public.project_revisions,
  public.opportunities, public.opportunity_drafts, public.opportunity_revisions
  to authenticated;

---------------------------------------------------------------------------------------------------
-- Account lifecycle triggers on auth.users
---------------------------------------------------------------------------------------------------

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.founders (id) values (new.id);
  insert into public.founder_profile_drafts (founder_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- A changed address has not been verified yet.
create function private.handle_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.founders set email_verified_at = null, updated_at = now() where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_email_change();

---------------------------------------------------------------------------------------------------
-- Functions callable by signed-in founders. Errors use SQLSTATE FHnnn with a short code message:
--   FH401 not_signed_in · FH403 not_allowed / email_not_verified · FH404 not_found
--   FH409 draft_conflict · FH422 <what is incomplete>
---------------------------------------------------------------------------------------------------

create function private.require_uid() returns uuid
language plpgsql stable set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_signed_in' using errcode = 'FH401';
  end if;
  return uid;
end;
$$;

-- Records that the caller proved control of their current email address. Only a session created
-- by Supabase's one-time email link (JWT amr method "otp", issued in the last 15 minutes) counts,
-- and only for the email the account has now.
create function public.record_email_verification()
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  claims jsonb := auth.jwt();
  otp_at bigint;
  current_email text;
  verified timestamptz;
begin
  select max((m ->> 'timestamp')::bigint) into otp_at
  from jsonb_array_elements(coalesce(claims -> 'amr', '[]'::jsonb)) as m
  where m ->> 'method' = 'otp';

  if otp_at is null or to_timestamp(otp_at) < now() - interval '15 minutes' then
    raise exception 'not_an_email_link_session' using errcode = 'FH403';
  end if;

  select email into current_email from auth.users where id = uid;
  if current_email is null or lower(current_email) <> lower(coalesce(claims ->> 'email', '')) then
    raise exception 'email_mismatch' using errcode = 'FH403';
  end if;

  update public.founders
     set email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
   where id = uid
  returning email_verified_at into verified;
  return verified;
end;
$$;

create function public.save_profile_draft(
  p_expected_version integer,
  p_name text, p_bio text, p_location text, p_website_url text, p_social_url text
) returns table (version integer, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare uid uuid := private.require_uid();
begin
  return query
    update public.founder_profile_drafts d
       set name = coalesce(p_name, ''), bio = coalesce(p_bio, ''), location = coalesce(p_location, ''),
           website_url = coalesce(p_website_url, ''), social_url = coalesce(p_social_url, ''),
           version = d.version + 1, updated_at = now()
     where d.founder_id = uid and d.version = p_expected_version
    returning d.version, d.updated_at;
  if not found then
    raise exception 'draft_conflict' using errcode = 'FH409';
  end if;
end;
$$;

create function public.set_onboarding_step(p_step smallint)
returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  update public.founders
     set onboarding_step = greatest(onboarding_step, least(greatest(p_step, 1::smallint), 3::smallint)), updated_at = now()
   where id = uid;
end;
$$;

-- Chooses what the founder shares first and makes sure the matching drafts exist.
-- Re-running keeps existing drafts; "both" links the opportunity to the project.
create function public.choose_onboarding_path(p_path text)
returns table (project_id uuid, opportunity_id uuid)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  f public.founders%rowtype;
  pid uuid;
  oid uuid;
begin
  if p_path not in ('project', 'opportunity', 'both') then
    raise exception 'invalid_path' using errcode = 'FH422';
  end if;
  select * into f from public.founders where id = uid for update;
  if f.first_published_at is not null then
    raise exception 'already_published' using errcode = 'FH403';
  end if;

  pid := f.onboarding_project_id;
  oid := f.onboarding_opportunity_id;

  if p_path in ('project', 'both') and pid is null then
    insert into public.projects (founder_id) values (uid) returning id into pid;
    insert into public.project_drafts (project_id, founder_id) values (pid, uid);
  end if;
  if p_path in ('opportunity', 'both') and oid is null then
    insert into public.opportunities (founder_id) values (uid) returning id into oid;
    insert into public.opportunity_drafts (opportunity_id, founder_id) values (oid, uid);
  end if;

  if oid is not null then
    update public.opportunity_drafts d
       set project_id = case when p_path = 'both' then pid else null end,
           version = d.version + 1, updated_at = now()
     where d.opportunity_id = oid
       and d.project_id is distinct from (case when p_path = 'both' then pid else null end);
  end if;

  update public.founders
     set onboarding_path = p_path, onboarding_project_id = pid, onboarding_opportunity_id = oid,
         onboarding_step = greatest(onboarding_step, 2::smallint), updated_at = now()
   where id = uid;

  return query select pid, oid;
end;
$$;

create function public.save_project_draft(
  p_project_id uuid, p_expected_version integer,
  p_name text, p_short_description text, p_stage text, p_category text,
  p_location text, p_website_url text, p_about text
) returns table (version integer, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare uid uuid := private.require_uid();
begin
  if not exists (select 1 from public.project_drafts where project_id = p_project_id and founder_id = uid) then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  return query
    update public.project_drafts d
       set name = coalesce(p_name, ''), short_description = coalesce(p_short_description, ''),
           stage = nullif(p_stage, ''), category = coalesce(p_category, ''), location = coalesce(p_location, ''),
           website_url = coalesce(p_website_url, ''), about = coalesce(p_about, ''),
           version = d.version + 1, updated_at = now()
     where d.project_id = p_project_id and d.founder_id = uid and d.version = p_expected_version
    returning d.version, d.updated_at;
  if not found then
    raise exception 'draft_conflict' using errcode = 'FH409';
  end if;
end;
$$;

create function public.save_opportunity_draft(
  p_opportunity_id uuid, p_expected_version integer, p_project_id uuid,
  p_title text, p_category text, p_what text, p_involve text, p_gain text, p_compensation text,
  p_location_type text, p_location_text text, p_deadline date,
  p_response_type text, p_response_destination text
) returns table (version integer, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare uid uuid := private.require_uid();
begin
  if not exists (select 1 from public.opportunity_drafts where opportunity_id = p_opportunity_id and founder_id = uid) then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  -- The composite foreign key also rejects another founder's project; this gives a clearer error.
  if p_project_id is not null and not exists (select 1 from public.projects where id = p_project_id and founder_id = uid) then
    raise exception 'project_not_yours' using errcode = 'FH403';
  end if;
  return query
    update public.opportunity_drafts d
       set project_id = p_project_id, title = coalesce(p_title, ''), category = nullif(p_category, ''),
           what = coalesce(p_what, ''), involve = coalesce(p_involve, ''), gain = coalesce(p_gain, ''),
           compensation = nullif(p_compensation, ''), location_type = nullif(p_location_type, ''),
           location_text = coalesce(p_location_text, ''), deadline = p_deadline,
           response_type = coalesce(nullif(p_response_type, ''), 'email'),
           response_destination = coalesce(p_response_destination, ''),
           version = d.version + 1, updated_at = now()
     where d.opportunity_id = p_opportunity_id and d.founder_id = uid and d.version = p_expected_version
    returning d.version, d.updated_at;
  if not found then
    raise exception 'draft_conflict' using errcode = 'FH409';
  end if;
end;
$$;

---------------------------------------------------------------------------------------------------
-- Publication
---------------------------------------------------------------------------------------------------

create function private.unique_slug(p_base text, p_kind text) returns text
language plpgsql set search_path = '' as $$
declare
  base text := coalesce(nullif(private.slugify(p_base), ''), p_kind);
  candidate text := base;
  n integer := 1;
  taken boolean;
begin
  loop
    execute format('select exists (select 1 from public.%I where slug = $1)',
                   case p_kind when 'founder' then 'founders' when 'project' then 'projects' else 'opportunities' end)
      into taken using candidate;
    exit when not taken;
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  return candidate;
end;
$$;

-- First publication from onboarding: the founder profile plus the chosen project and/or
-- opportunity, all in one transaction. Later publishing (dashboard) arrives in M3.
create function public.publish_first(p_project_id uuid, p_opportunity_id uuid)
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
      -- Until alternative addresses can be verified (M3), only the verified login email may be shown.
      select email into account_email from auth.users where id = uid;
      if not private.is_email(opp.response_destination)
         or lower(btrim(opp.response_destination)) <> lower(account_email) then
        raise exception 'response_email_not_verified' using errcode = 'FH422';
      end if;
    end if;
    -- A linked project must be published with it (on first publication no other project is public).
    if opp.project_id is not null and opp.project_id is distinct from p_project_id then
      raise exception 'linked_project_not_published' using errcode = 'FH422';
    end if;
  end if;

  -- Everything checks out: write revisions and make them public together.
  insert into public.founder_profile_revisions (founder_id, name, bio, location, website_url, social_url)
  values (uid, btrim(pd.name), btrim(pd.bio), btrim(pd.location),
          private.normalize_url(pd.website_url), private.normalize_url(pd.social_url))
  returning id into rev_id;

  f_slug := private.unique_slug(pd.name, 'founder');
  update public.founders
     set published_profile_revision_id = rev_id, slug = f_slug, first_published_at = now(),
         onboarding_step = 3, updated_at = now()
   where id = uid;

  if p_project_id is not null then
    insert into public.project_revisions (project_id, founder_id, name, short_description, stage, category, location, website_url, about)
    values (p_project_id, uid, btrim(prj.name), btrim(prj.short_description), prj.stage, btrim(prj.category),
            btrim(prj.location), private.normalize_url(prj.website_url), btrim(prj.about))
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

grant execute on function
  public.record_email_verification(),
  public.save_profile_draft(integer, text, text, text, text, text),
  public.set_onboarding_step(smallint),
  public.choose_onboarding_path(text),
  public.save_project_draft(uuid, integer, text, text, text, text, text, text, text),
  public.save_opportunity_draft(uuid, integer, uuid, text, text, text, text, text, text, text, text, date, text, text),
  public.publish_first(uuid, uuid)
  to authenticated;

---------------------------------------------------------------------------------------------------
-- Public views: the only way anon (and other founders) can read founder content.
-- They run with the owner's rights on purpose and expose published revisions only.
-- Moderation removals and publishing holds (M4/M5) will be added to these conditions.
---------------------------------------------------------------------------------------------------

create view public.public_projects as
select p.id, p.slug, p.founder_id, f.slug as founder_slug,
       r.name, r.short_description, r.stage, r.category, r.location, r.website_url, r.about,
       p.first_published_at
  from public.projects p
  join public.project_revisions r on r.id = p.published_revision_id
  join public.founders f on f.id = p.founder_id
 where p.publication = 'published'
   and f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and f.published_profile_revision_id is not null;

create view public.public_opportunities as
select o.id, o.slug, o.founder_id, f.slug as founder_slug, o.status,
       r.title, r.category, r.what, r.involve, r.gain, r.compensation,
       r.location_type, r.location_text, r.deadline, r.response_type,
       -- The response destination is only exposed while the opportunity takes responses.
       case when o.status = 'open' then r.response_destination end as response_destination,
       pp.id as project_id, pp.slug as project_slug, pp.name as project_name, pp.stage as project_stage,
       pp.short_description as project_short_description,
       o.first_published_at
  from public.opportunities o
  join public.opportunity_revisions r on r.id = o.published_revision_id
  join public.founders f on f.id = o.founder_id
  left join public.public_projects pp on pp.id = r.project_id
 where o.publication = 'published'
   and f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and f.published_profile_revision_id is not null;

-- D1: paused and closed opportunities still count as published qualifying content.
create view public.public_founders as
select f.id, f.slug, r.name, r.bio, r.location, r.website_url, r.social_url, f.avatar_tone, f.first_published_at
  from public.founders f
  join public.founder_profile_revisions r on r.id = f.published_profile_revision_id
 where f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and (exists (select 1 from public.public_projects pp where pp.founder_id = f.id)
        or exists (select 1 from public.public_opportunities po where po.founder_id = f.id));

grant select on public.public_founders, public.public_projects, public.public_opportunities to anon, authenticated;
