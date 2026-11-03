-- Founder links: up to 10 labelled links on a founder profile (website, social accounts,
-- support or payment pages, anything else). They replace the fixed Website and Social link
-- fields. The old columns stay so earlier revisions still read correctly; new drafts keep them empty.
--
-- A link is {"label": text, "url": text}. The label is optional (the address is shown instead).
-- Drafts may hold unfinished links; publishing requires every link to be a valid web address.

-- Shape only: what a draft may store.
create function private.links_shape_ok(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(v) = 'array' and jsonb_array_length(v) <= 10
     and not exists (
       select 1 from jsonb_array_elements(v) e
        where jsonb_typeof(e) <> 'object'
           or jsonb_typeof(e -> 'label') is distinct from 'string'
           or jsonb_typeof(e -> 'url') is distinct from 'string'
           or char_length(e ->> 'label') > 40
           or char_length(e ->> 'url') > 300
           or (select count(*) from jsonb_object_keys(e)) <> 2)
$$;

-- Publishable: every link that isn't completely empty has a valid address.
create function private.links_valid(v jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select private.links_shape_ok(v)
     and not exists (
       select 1 from jsonb_array_elements(v) e
        where (btrim(e ->> 'label') <> '' or btrim(e ->> 'url') <> '')
          and not private.is_url(e ->> 'url'))
$$;

-- The published form: empty rows dropped, text trimmed, addresses normalised, order kept.
create function private.normalize_links(v jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('label', btrim(e ->> 'label'), 'url', private.normalize_url(e ->> 'url'))
                            order by n), '[]'::jsonb)
    from jsonb_array_elements(v) with ordinality as x(e, n)
   where btrim(e ->> 'url') <> ''
$$;

create function private.link_urls(v jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(e ->> 'url'), '{}') from jsonb_array_elements(v) e where btrim(e ->> 'url') <> ''
$$;

alter table public.founder_profile_drafts
  add column links jsonb not null default '[]' check (private.links_shape_ok(links));
alter table public.founder_profile_revisions
  add column links jsonb not null default '[]';

-- Existing drafts: the old Website and Social link become the first two links.
update public.founder_profile_drafts d
   set links = (select coalesce(jsonb_agg(l order by n), '[]'::jsonb) from (values
                  (1, case when btrim(d.website_url) <> '' then jsonb_build_object('label', 'Website', 'url', left(btrim(d.website_url), 300)) end),
                  (2, case when btrim(d.social_url) <> '' then jsonb_build_object('label', 'Social', 'url', left(btrim(d.social_url), 300)) end)) as v(n, l)
                where l is not null),
       website_url = '', social_url = ''
 where btrim(d.website_url) <> '' or btrim(d.social_url) <> '';

-- Saving now also takes the links (null keeps them as they are).
drop function public.save_profile_draft(integer, text, text, text, text, text);
create function public.save_profile_draft(
  p_expected_version integer,
  p_name text, p_bio text, p_location text, p_website_url text, p_social_url text,
  p_links jsonb default null
) returns table (version integer, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare uid uuid := private.require_uid();
begin
  if p_links is not null and not private.links_shape_ok(p_links) then
    raise exception 'invalid_links' using errcode = 'FH422';
  end if;
  return query
    update public.founder_profile_drafts d
       set name = coalesce(p_name, ''), bio = coalesce(p_bio, ''), location = coalesce(p_location, ''),
           website_url = coalesce(p_website_url, ''), social_url = coalesce(p_social_url, ''),
           links = coalesce(p_links, d.links),
           version = d.version + 1, updated_at = now()
     where d.founder_id = uid and d.version = p_expected_version
    returning d.version, d.updated_at;
  if not found then
    raise exception 'draft_conflict' using errcode = 'FH409';
  end if;
end;
$$;
grant execute on function public.save_profile_draft(integer, text, text, text, text, text, jsonb) to authenticated;

-- Publishing validates, normalises and checks the links like the other addresses (same bodies
-- as before otherwise).
create or replace function public.publish_profile() returns jsonb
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
     or (btrim(pd.social_url) <> '' and not private.is_url(pd.social_url))
     or not private.links_valid(pd.links) then
    raise exception 'profile_incomplete' using errcode = 'FH422';
  end if;
  insert into public.founder_profile_revisions (founder_id, name, bio, location, website_url, social_url, photo_path, links)
  values (uid, btrim(pd.name), btrim(pd.bio), btrim(pd.location),
          private.normalize_url(pd.website_url), private.normalize_url(pd.social_url), pd.photo_path,
          private.normalize_links(pd.links))
  returning id into rev;
  hold := private.link_hold(array[pd.website_url, pd.social_url] || private.link_urls(pd.links));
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

create or replace function public.publish_first(p_project_id uuid, p_opportunity_id uuid)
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
     or (btrim(pd.social_url) <> '' and not private.is_url(pd.social_url))
     or not private.links_valid(pd.links) then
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

  insert into public.founder_profile_revisions (founder_id, name, bio, location, website_url, social_url, photo_path, links)
  values (uid, btrim(pd.name), btrim(pd.bio), btrim(pd.location),
          private.normalize_url(pd.website_url), private.normalize_url(pd.social_url), pd.photo_path,
          private.normalize_links(pd.links))
  returning id into rev;
  hold := private.link_hold(array[pd.website_url, pd.social_url] || private.link_urls(pd.links));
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

-- Public founders gain the links (appended column; visibility unchanged).
create or replace view public.public_founders as
select f.id, f.slug, r.name, r.bio, r.location, r.website_url, r.social_url, f.avatar_tone, f.first_published_at,
       lower(concat_ws(' ', r.name, r.location, r.bio,
                       (select string_agg(pp.name, ' ') from public.public_projects pp where pp.founder_id = f.id))) as search_text,
       r.photo_path,
       r.links
  from public.founders f
  join public.founder_profile_revisions r on r.id = f.published_profile_revision_id
 where f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and not exists (select 1 from public.publishing_holds h where h.status = 'active' and h.revision_id = r.id)
   and not exists (select 1 from public.moderation_state mf where mf.target_type = 'founder' and mf.target_id = f.id and mf.removed)
   and (exists (select 1 from public.public_projects pp where pp.founder_id = f.id)
        or exists (select 1 from public.public_opportunities po where po.founder_id = f.id));
