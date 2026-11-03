-- Founder Activity for every public page: founder profiles, projects and opportunities.
--
-- Still daily counters only. A page view is each time a public page is opened; a visitor is
-- counted once per page per day. To tell visitors apart for that one day, the server passes a
-- one-way hash of the connection fingerprint (itself salted and rotated daily, never an IP
-- address) and this page. Those hashes are kept only until the day ends (purge_page_visitors).
-- A Respond click is an outbound click, never a confirmed contact. Owners' own visits are skipped.

alter table public.opportunity_daily_stats add column visitors integer not null default 0;

create table public.page_daily_stats (
  founder_id uuid not null references public.founders (id) on delete cascade,
  -- Null for the founder profile itself.
  project_id uuid references public.projects (id) on delete cascade,
  day date not null default current_date,
  views integer not null default 0,
  visitors integer not null default 0,
  unique nulls not distinct (founder_id, project_id, day)
);
alter table public.page_daily_stats enable row level security;
create policy "founders read own stats" on public.page_daily_stats for select to authenticated
  using (founder_id = (select auth.uid()));
create policy "admins read" on public.page_daily_stats for select to authenticated using ((select public.is_admin()));
grant select on public.page_daily_stats to authenticated;

create table private.page_visitors (
  day date not null default current_date,
  visitor text not null check (char_length(visitor) <= 128),
  primary key (day, visitor)
);
alter table private.page_visitors enable row level security;

drop function public.record_opportunity_event(uuid, text, uuid);

-- p_type: founder · project · opportunity. p_kind: view · respond (opportunities only).
create function public.record_page_event(p_type text, p_id uuid, p_kind text, p_viewer uuid, p_visitor text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  is_new boolean := false;
begin
  if p_kind not in ('view', 'respond') or (p_kind = 'respond' and p_type <> 'opportunity') then
    return;
  end if;
  -- Only public pages are counted, and never the owner's own visits.
  owner := case p_type
    when 'founder' then (select id from public.public_founders where id = p_id)
    when 'project' then (select founder_id from public.public_projects where id = p_id)
    when 'opportunity' then (select founder_id from public.public_opportunities where id = p_id)
  end;
  if owner is null or owner = p_viewer then
    return;
  end if;
  if p_kind = 'view' and p_visitor is not null and char_length(p_visitor) <= 128 then
    insert into private.page_visitors (visitor) values (p_visitor) on conflict do nothing;
    is_new := found;
  end if;

  if p_type = 'opportunity' then
    insert into public.opportunity_daily_stats (opportunity_id, day, views, visitors, respond_clicks)
    values (p_id, current_date, (p_kind = 'view')::int, is_new::int, (p_kind = 'respond')::int)
    on conflict (opportunity_id, day) do update
      set views = public.opportunity_daily_stats.views + excluded.views,
          visitors = public.opportunity_daily_stats.visitors + excluded.visitors,
          respond_clicks = public.opportunity_daily_stats.respond_clicks + excluded.respond_clicks;
  else
    insert into public.page_daily_stats (founder_id, project_id, day, views, visitors)
    values (owner, case when p_type = 'project' then p_id end, current_date, 1, is_new::int)
    on conflict (founder_id, project_id, day) do update
      set views = public.page_daily_stats.views + excluded.views,
          visitors = public.page_daily_stats.visitors + excluded.visitors;
  end if;
end;
$$;
revoke execute on function public.record_page_event(text, uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_page_event(text, uuid, text, uuid, text) to service_role;

-- Run daily by the maintenance job: yesterday's visitor hashes are no longer needed.
create function public.purge_page_visitors() returns integer
language sql security definer set search_path = '' as $$
  with gone as (delete from private.page_visitors where day < current_date returning 1)
  select count(*)::integer from gone
$$;
revoke execute on function public.purge_page_visitors() from public, anon, authenticated;
grant execute on function public.purge_page_visitors() to service_role;
