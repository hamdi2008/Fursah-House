-- M4: reports (intake, merging, privacy), rate limits and publishing holds.
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'esra@example.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'faris@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'aya@example.test');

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

-- Esra publishes an opportunity-only page.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000e1', 'esra@example.test', 'otp');
select public.record_email_verification();
select public.save_profile_draft(1, 'Esra K.', 'Runs a bakery.', '', '', '');
insert into t select 'o1', opportunity_id from public.choose_onboarding_path('opportunity');
select public.save_opportunity_draft((select v from t where k = 'o1'), 1, null, 'Bread testers', 'Early Users',
  'Taste our sourdough.', 'One morning.', 'Free bread.', 'Other benefit', 'remote', '', null, 'link', 'forms.example.com/bread');
select is((select held from public.publish_first(null, (select v from t where k = 'o1'))), false, 'a clean first publication is not held');
reset role;

---------------------------------------------------------------- reports
set local role anon;
select throws_ok($$select public.submit_report('opportunity', (select v from t where k = 'o1'), 'other', '', 'fp1')$$,
  '42501', null, 'visitors cannot call report intake directly (the server rate-limits first)');
select throws_ok('select * from public.reports', '42501', null, 'visitors cannot read reports');
reset role;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000e1', 'esra@example.test');
select is((select count(*)::int from public.reports), 0, 'founders cannot read reports about them (RLS: admins only)');
reset role;

set local role service_role;
insert into t values ('r1', public.submit_report('opportunity', (select v from t where k = 'o1'), 'spam_misleading', 'Looks fake', 'fp1'));
select is((select important from public.reports where id = (select v from t where k = 'r1')), false, 'a spam report is not marked important');
select is(public.submit_report('opportunity', (select v from t where k = 'o1'), 'other', 'Also this', 'fp1'),
  (select v from t where k = 'r1'), 'the same reporter within 24 hours is merged into the first report');
select is((select merged_count from public.reports where id = (select v from t where k = 'r1')), 1, 'the merge is counted');
select ok((select details like 'Looks fake%Also this' from public.reports where id = (select v from t where k = 'r1')),
  'merged details are kept');
insert into t values ('r2', public.submit_report('opportunity', (select v from t where k = 'o1'), 'suspicious_fraud', null, 'fp2'));
select is((select important from public.reports where id = (select v from t where k = 'r2')), true,
  'a fraud report is marked important');
insert into t values ('r3', public.submit_report('opportunity', (select v from t where k = 'o1'), 'other', null, 'fp3'));
select is((select important from public.reports where id = (select v from t where k = 'r3')), true,
  'a third report on the same item within 24 hours is marked important');
select is((select count(*)::int from public.report_events where report_id = (select v from t where k = 'r1')), 2,
  'report history records creation and the merge');
select throws_ok($$select public.submit_report('founder', gen_random_uuid(), 'other', null, 'fp1')$$, 'FH404', 'not_found',
  'only public content can be reported');
select throws_ok($$select public.submit_report('opportunity', (select v from t where k = 'o1'), 'nonsense', null, 'fp1')$$, 'FH422',
  'invalid', 'unknown reasons are rejected');
reset role;
update private.app_settings set merge_duplicate_reports = false;
set local role service_role;
select isnt(public.submit_report('opportunity', (select v from t where k = 'o1'), 'other', null, 'fp1'),
  (select v from t where k = 'r1'), 'with merging switched off, a repeat report is kept separately');
reset role;
update private.app_settings set merge_duplicate_reports = true;
select is((select status from public.opportunities where id = (select v from t where k = 'o1')), 'open',
  'reports never change the content they are about');

---------------------------------------------------------------- rate limits
update private.rate_limits set max_hits = 2 where action = 'report';
set local role service_role;
select ok(public.check_rate_limit('report', 'hash-a'), 'first request allowed');
select ok(public.check_rate_limit('report', 'hash-a'), 'second request allowed');
select ok(not public.check_rate_limit('report', 'hash-a'), 'over the limit is refused');
select ok(public.check_rate_limit('report', 'hash-b'), 'other connections are counted separately');
reset role;
set local role anon;
select throws_ok($$select public.check_rate_limit('report', 'x')$$, '42501', null, 'visitors cannot touch rate limits');
reset role;
set local role authenticated;
select throws_ok('select * from private.rate_limits', '42501', null, 'thresholds are not readable');
reset role;

-- Publishing velocity.
update private.rate_limits set max_hits = 1 where action = 'publish';
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000e1', 'esra@example.test');
select throws_ok($$select public.publish_profile()$$, 'FH429', 'rate_limited', 'too many publishes in an hour are refused');
reset role;
update private.rate_limits set max_hits = 30 where action = 'publish';
delete from private.rate_limit_hits;

---------------------------------------------------------------- holds
-- Changes to live content with a link shortener: the live version stays, the change waits.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000e1', 'esra@example.test');
select public.save_opportunity_draft((select v from t where k = 'o1'), 2, null, 'Bread testers wanted', 'Early Users',
  'Taste our sourdough.', 'One morning.', 'Free bread.', 'Other benefit', 'remote', '', null, 'link', 'bit.ly/bread');
select is((public.publish_opportunity((select v from t where k = 'o1')) ->> 'held')::boolean, true,
  'a link shortener holds the change for review');
select is((select count(*)::int from public.my_holds()), 1, 'the founder can see that something is in review');
select is((select count(*)::int from public.publishing_holds), 0, 'but not the internal reason (RLS: admins only)');
reset role;
set local role anon;
select is((select title from public.public_opportunities where id = (select v from t where k = 'o1')), 'Bread testers',
  'the previously published version stays public while changes are held (D3)');
reset role;

-- A clean publish replaces the held change.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000e1', 'esra@example.test');
select public.save_opportunity_draft((select v from t where k = 'o1'), 3, null, 'Bread testers wanted', 'Early Users',
  'Taste our sourdough.', 'One morning.', 'Free bread.', 'Other benefit', 'remote', '', null, 'link', 'forms.example.com/bread');
select is((public.publish_opportunity((select v from t where k = 'o1')) ->> 'held')::boolean, false, 'a clean version publishes');
select is((select count(*)::int from public.my_holds()), 0, 'and the earlier hold is superseded');
reset role;
set local role anon;
select is((select title from public.public_opportunities where id = (select v from t where k = 'o1')), 'Bread testers wanted',
  'the clean change is public');
reset role;

-- Faris copies Esra's opportunity: duplicate content is held on first publication.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000f2', 'faris@example.test', 'otp');
select public.record_email_verification();
select public.save_profile_draft(1, 'Faris', 'Sells bread.', '', '', '');
insert into t select 'o2', opportunity_id from public.choose_onboarding_path('opportunity');
select public.save_opportunity_draft((select v from t where k = 'o2'), 1, null, 'Bread testers wanted', 'Early Users',
  'Taste our sourdough.', 'Two mornings.', 'Free bread.', 'Other benefit', 'remote', '', null, 'link', 'forms.example.com/x');
select is((select held from public.publish_first(null, (select v from t where k = 'o2'))), true,
  'copied content is held for review');
reset role;
set local role anon;
select is((select count(*)::int from public.public_opportunities where id = (select v from t where k = 'o2')), 0,
  'a held first publication is not public');
select is((select count(*)::int from public.public_founders where id = '00000000-0000-0000-0000-0000000000f2'), 0,
  'and neither is a founder whose only item is held');
reset role;

-- Releasing a hold (the admin action arrives in M5) makes it public; holds stay separate records.
update public.publishing_holds set status = 'released', resolved_at = now()
 where target_id = (select v from t where k = 'o2') and status = 'active';
set local role anon;
select is((select count(*)::int from public.public_opportunities where id = (select v from t where k = 'o2')), 1,
  'a released hold makes the item public');
reset role;

-- A suspicious profile link holds the whole first publication; the switch turns link checks off.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000a3', 'aya@example.test', 'otp');
select public.record_email_verification();
select public.save_profile_draft(1, 'Aya', 'Makes candles.', '', 'tinyurl.com/aya', '');
insert into t select 'p3', project_id from public.choose_onboarding_path('project');
select public.save_project_draft((select v from t where k = 'p3'), 1, 'Aya Candles', 'Hand-poured candles.', 'Idea', '', '', '', '');
select is((select held from public.publish_first((select v from t where k = 'p3'), null)), true, 'a shortened profile link is held');
reset role;
set local role anon;
select is((select count(*)::int from public.public_projects where id = (select v from t where k = 'p3')), 0,
  'items of a founder whose profile is held are not public');
reset role;
update private.app_settings set hold_suspicious_links = false;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000a3', 'aya@example.test');
select is(public.publish_profile() ->> 'held', 'false', 'with link checks switched off, the same link publishes');
reset role;

select * from finish();
rollback;
