-- M2: Explore search. Adds the founder's public name, avatar tone and a lower-cased search_text column to the
-- public views. Columns are appended (CREATE OR REPLACE VIEW can't reorder), and the visibility
-- conditions are unchanged.

create or replace view public.public_projects as
select p.id, p.slug, p.founder_id, f.slug as founder_slug,
       r.name, r.short_description, r.stage, r.category, r.location, r.website_url, r.about,
       p.first_published_at,
       fr.name as founder_name,
       f.avatar_tone as founder_avatar_tone,
       lower(concat_ws(' ', r.name, r.short_description, r.stage, r.category, r.location, fr.name)) as search_text
  from public.projects p
  join public.project_revisions r on r.id = p.published_revision_id
  join public.founders f on f.id = p.founder_id
  join public.founder_profile_revisions fr on fr.id = f.published_profile_revision_id
 where p.publication = 'published'
   and f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and f.published_profile_revision_id is not null;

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
   and f.published_profile_revision_id is not null;

create or replace view public.public_founders as
select f.id, f.slug, r.name, r.bio, r.location, r.website_url, r.social_url, f.avatar_tone, f.first_published_at,
       lower(concat_ws(' ', r.name, r.location, r.bio,
                       (select string_agg(pp.name, ' ') from public.public_projects pp where pp.founder_id = f.id))) as search_text
  from public.founders f
  join public.founder_profile_revisions r on r.id = f.published_profile_revision_id
 where f.account_status = 'active' and not f.presence_hidden and f.deletion_requested_at is null
   and (exists (select 1 from public.public_projects pp where pp.founder_id = f.id)
        or exists (select 1 from public.public_opportunities po where po.founder_id = f.id));
