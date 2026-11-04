-- Founder links, Activity for every public page (views, visitors, Respond clicks) and open
-- registration by default.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000a11', 'lina@example.test'),
  ('00000000-0000-0000-0000-000000000a12', 'omar@example.test');

create function pg_temp.as_founder(uid text, email text, method text default 'password')
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', uid, 'email', email, 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', method, 'timestamp', extract(epoch from now())::bigint))
  )::text, true);
  execute 'set local role authenticated';
end;
$$;

create temp table t (k text primary key, v uuid);
grant all on t to authenticated, anon, service_role;

select is((select registration from private.app_settings), 'open', 'founder registration is open by default');

---------------------------------------------------------------- links
select pg_temp.as_founder('00000000-0000-0000-0000-000000000a11', 'lina@example.test', 'otp');
select public.record_email_verification();
select throws_ok($$select public.save_profile_draft(1, 'Lina', 'Makes candles.', '', '', '',
    (select jsonb_agg(jsonb_build_object('label', 'L' || n, 'url', 'example.com/' || n)) from generate_series(1, 11) n))$$,
  'FH422', 'invalid_links', 'no more than 10 links');
select throws_ok($$select public.save_profile_draft(1, 'Lina', 'Makes candles.', '', '', '',
    '[{"label": "x", "url": "example.com", "extra": 1}]')$$,
  'FH422', 'invalid_links', 'a link is only a label and an address');
select throws_ok($$select public.save_profile_draft(1, 'Lina', 'Makes candles.', '', '', '',
    jsonb_build_array(jsonb_build_object('label', repeat('a', 41), 'url', 'example.com')))$$,
  'FH422', 'invalid_links', 'labels are at most 40 characters');

select public.save_profile_draft(1, 'Lina', 'Makes candles.', '', '', '',
  '[{"label": " Shop ", "url": "lina.example.com"}, {"label": "", "url": ""}, {"label": "", "url": "not a link"}]');
select is((select jsonb_array_length(links) from public.founder_profile_drafts where founder_id = '00000000-0000-0000-0000-000000000a11'),
  3, 'drafts can hold unfinished links');
select public.save_profile_draft(2, 'Lina', 'Makes candles, slowly.', '', '', '');
select is((select jsonb_array_length(links) from public.founder_profile_drafts where founder_id = '00000000-0000-0000-0000-000000000a11'),
  3, 'saving without links keeps them');
insert into t select 'p1', project_id from public.choose_onboarding_path('project');
select public.save_project_draft((select v from t where k = 'p1'), 1, 'Lina Candles', 'Hand-poured candles.', 'Idea', '', '', '', '');
select throws_ok($$select public.publish_first((select v from t where k = 'p1'), null)$$, 'FH422', 'profile_incomplete',
  'an invalid link blocks publishing');

select public.save_profile_draft(3, 'Lina', 'Makes candles, slowly.', '', '', '',
  '[{"label": " Shop ", "url": "lina.example.com"}, {"label": "", "url": ""}, {"label": "", "url": "instagram.com/lina"},
    {"label": "Tip jar", "url": "https://ko-fi.com/lina"}]');
select public.publish_first((select v from t where k = 'p1'), null);
reset role;
select is((select links from public.public_founders where id = '00000000-0000-0000-0000-000000000a11'),
  '[{"label": "Shop", "url": "https://lina.example.com"}, {"label": "", "url": "https://instagram.com/lina"},
    {"label": "Tip jar", "url": "https://ko-fi.com/lina"}]'::jsonb,
  'published links are trimmed and normalised, empty rows dropped, order kept');

update private.app_settings set hold_suspicious_links = true where id = (select id from private.app_settings);
insert into private.suspicious_domains (domain) values ('bad.example.test') on conflict do nothing;
select pg_temp.as_founder('00000000-0000-0000-0000-000000000a11', 'lina@example.test');
select public.save_profile_draft(4, 'Lina', 'Makes candles, slowly.', '', '', '',
  '[{"label": "Shop", "url": "bad.example.test/shop"}]');
select is((public.publish_profile() ->> 'held')::boolean, true, 'a suspicious link holds the change for review');
reset role;
select is((select links -> 0 ->> 'label' from public.public_founders where id = '00000000-0000-0000-0000-000000000a11'),
  'Shop', 'while the live profile keeps its published links');
select is((select links -> 0 ->> 'url' from public.public_founders where id = '00000000-0000-0000-0000-000000000a11'),
  'https://lina.example.com', '(the earlier version)');

---------------------------------------------------------------- activity
set local role anon;
select throws_ok($$select public.record_page_event('founder', '00000000-0000-0000-0000-000000000a11', 'view', null, 'x')$$,
  '42501', null, 'visitors cannot record events directly (the server rate-limits first)');
select throws_ok('select * from public.page_daily_stats', '42501', null, 'or read the counts');
reset role;

set local role service_role;
select public.record_page_event('founder', '00000000-0000-0000-0000-000000000a11', 'view', null, 'visitor-a');
select public.record_page_event('founder', '00000000-0000-0000-0000-000000000a11', 'view', null, 'visitor-a');
select public.record_page_event('founder', '00000000-0000-0000-0000-000000000a11', 'view', null, 'visitor-b');
select public.record_page_event('founder', '00000000-0000-0000-0000-000000000a11', 'view',
  '00000000-0000-0000-0000-000000000a11', 'visitor-owner');
select public.record_page_event('founder', '00000000-0000-0000-0000-000000000a11', 'respond', null, 'visitor-c');
select public.record_page_event('project', (select v from t where k = 'p1'), 'view', null, 'visitor-a-project');
reset role;
select is((select views from public.page_daily_stats where founder_id = '00000000-0000-0000-0000-000000000a11' and project_id is null),
  3, 'every profile view is counted, except the owner''s');
select is((select visitors from public.page_daily_stats where founder_id = '00000000-0000-0000-0000-000000000a11' and project_id is null),
  2, 'and each visitor once a day');
select is((select views from public.page_daily_stats where project_id = (select v from t where k = 'p1')), 1,
  'project views are counted separately');
select is((select count(*)::int from public.page_daily_stats where founder_id = '00000000-0000-0000-0000-000000000a11'), 2,
  'Respond clicks only exist for opportunities');

-- Hidden pages aren't public, so they aren't counted.
select pg_temp.as_founder('00000000-0000-0000-0000-000000000a11', 'lina@example.test');
select public.set_presence_hidden(true);
reset role;
select is((select count(*)::int from public.public_founders where id = '00000000-0000-0000-0000-000000000a11'), 0,
  'a hidden profile is not public');
select is((select count(*)::int from public.public_projects where id = (select v from t where k = 'p1')), 0,
  'and neither are its projects');
set local role service_role;
select public.record_page_event('founder', '00000000-0000-0000-0000-000000000a11', 'view', null, 'visitor-d');
reset role;
select is((select views from public.page_daily_stats where founder_id = '00000000-0000-0000-0000-000000000a11' and project_id is null),
  3, 'hidden pages are not counted');

select pg_temp.as_founder('00000000-0000-0000-0000-000000000a11', 'lina@example.test');
select is((select count(*)::int from public.page_daily_stats), 2, 'a founder reads their own counts');
reset role;
select pg_temp.as_founder('00000000-0000-0000-0000-000000000a12', 'omar@example.test');
select is((select count(*)::int from public.page_daily_stats), 0, 'but not other founders''');
reset role;

-- Only this test's codes are moved back a day; other local rows may also be old, so count at least 3.
update private.page_visitors set day = current_date - 1 where visitor like 'visitor-%';
create temp table purged as select public.purge_page_visitors() as n;
select ok((select n from purged) >= 3
          and not exists (select 1 from private.page_visitors where visitor like 'visitor-%'),
  'visitor codes are deleted once their day is over');

select * from finish();
rollback;
