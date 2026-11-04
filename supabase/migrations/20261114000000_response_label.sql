-- An optional label for an opportunity's response button ("Become a Tester", "Submit Your
-- Business"). Empty means the default, "Respond to Opportunity". Backward compatible: existing
-- drafts and revisions get an empty label.

alter table public.opportunity_drafts
  add column response_label text not null default '' check (char_length(response_label) <= 40);
alter table public.opportunity_revisions
  add column response_label text not null default '' check (char_length(response_label) <= 40);

-- Every publish path copies the draft into a new revision; the label follows it here, so the
-- publish functions don't need rewriting.
create function private.revision_response_label() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.response_label := coalesce(
    (select btrim(d.response_label) from public.opportunity_drafts d where d.opportunity_id = new.opportunity_id), '');
  return new;
end;
$$;
create trigger opportunity_revisions_response_label before insert on public.opportunity_revisions
  for each row execute function private.revision_response_label();

drop function public.save_opportunity_draft(uuid, integer, uuid, text, text, text, text, text, text, text, text, date, text, text);
-- p_response_label null keeps the saved label.
create function public.save_opportunity_draft(
  p_opportunity_id uuid, p_expected_version integer, p_project_id uuid,
  p_title text, p_category text, p_what text, p_involve text, p_gain text, p_compensation text,
  p_location_type text, p_location_text text, p_deadline date,
  p_response_type text, p_response_destination text, p_response_label text default null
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
  if char_length(btrim(coalesce(p_response_label, ''))) > 40 then
    raise exception 'invalid_response_label' using errcode = 'FH422';
  end if;
  return query
    update public.opportunity_drafts d
       set project_id = p_project_id, title = coalesce(p_title, ''), category = nullif(p_category, ''),
           what = coalesce(p_what, ''), involve = coalesce(p_involve, ''), gain = coalesce(p_gain, ''),
           compensation = nullif(p_compensation, ''), location_type = nullif(p_location_type, ''),
           location_text = coalesce(p_location_text, ''), deadline = p_deadline,
           response_type = coalesce(nullif(p_response_type, ''), 'email'),
           response_destination = coalesce(p_response_destination, ''),
           response_label = coalesce(btrim(p_response_label), d.response_label),
           version = d.version + 1, updated_at = now()
     where d.opportunity_id = p_opportunity_id and d.founder_id = uid and d.version = p_expected_version
    returning d.version, d.updated_at;
  if not found then
    raise exception 'draft_conflict' using errcode = 'FH409';
  end if;
end;
$$;
revoke execute on function public.save_opportunity_draft(uuid, integer, uuid, text, text, text, text, text, text, text, text, date, text, text, text) from public, anon;
grant execute on function public.save_opportunity_draft(uuid, integer, uuid, text, text, text, text, text, text, text, text, date, text, text, text) to authenticated;

-- Same view as before, plus the label (new columns go last).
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
                       fr.name, pp.name)) as search_text,
       r.response_label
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
