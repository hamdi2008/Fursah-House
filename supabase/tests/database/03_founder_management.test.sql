-- M3: publishing changes, unpublishing, status, presence, deletion requests, response-email
-- verification, measurement and cross-founder protection.
begin;
create extension if not exists pgtap with schema extensions;
select plan(46);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'carla@example.test'),
  ('00000000-0000-0000-0000-0000000000d1', 'dawud@example.test');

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

-- Carla: verified, publishes a project-only page through onboarding.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test', 'otp');
select public.record_email_verification();
select public.save_profile_draft(1, 'Carla M.', 'Bakes bread.', '', '', '');
insert into t select 'p1', project_id from public.choose_onboarding_path('project');
select public.save_project_draft((select v from t where k = 'p1'), 1, 'Carla Bakery', 'Fresh bread.', 'Idea', '', '', '', '');
select public.publish_first((select v from t where k = 'p1'), null);

-- More content from the dashboard.
insert into t values ('o1', public.create_opportunity_draft((select v from t where k = 'p1')));
select is((select response_destination from public.opportunity_drafts where opportunity_id = (select v from t where k = 'o1')),
  'carla@example.test', 'a new opportunity defaults to the login email for responses');
select public.save_opportunity_draft((select v from t where k = 'o1'), 1, (select v from t where k = 'p1'),
  'Taste testers', 'Early Users', 'Try bread.', 'One morning.', 'Free bread.', 'Other benefit',
  'remote', '', null, 'email', 'orders@carla.example.test');
select throws_ok($$select public.publish_opportunity((select v from t where k = 'o1'))$$, 'FH422',
  'response_email_not_verified', 'an unverified alternative response email cannot be published');
select is(public.request_response_email_verification('Orders@Carla.example.test', repeat('a', 64)), 'sent',
  'requesting verification of an alternative address');
select throws_ok($$select public.publish_opportunity((select v from t where k = 'o1'))$$, 'FH422',
  'response_email_not_verified', 'still blocked until the link is used');
reset role;

set local role anon;
select is(public.confirm_response_email(repeat('a', 64)), 'orders@carla.example.test',
  'anyone holding the emailed link can confirm the address');
select throws_ok($$select public.confirm_response_email(repeat('a', 64))$$, 'FH410', null, 'a verification link works once');
select throws_ok($$select public.confirm_response_email(repeat('b', 64))$$, 'FH410', null, 'an unknown token is rejected');
reset role;

select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select is(public.request_response_email_verification('orders@carla.example.test', repeat('c', 64)), 'already_verified',
  'an already verified address is not re-sent');
select ok(public.publish_opportunity((select v from t where k = 'o1')) ->> 'slug' like 'taste-testers%',
  'a verified alternative address can be published');
reset role;

-- Expired links.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select public.request_response_email_verification('late@carla.example.test', repeat('d', 64));
reset role;
update private.response_email_verifications set expires_at = now() - interval '1 minute' where token_hash = repeat('d', 64);
set local role anon;
select throws_ok($$select public.confirm_response_email(repeat('d', 64))$$, 'FH410', null, 'an expired link is rejected');
reset role;

-- Publishing changes keeps the old revision public until the founder publishes.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select public.save_project_draft((select v from t where k = 'p1'), 2, 'Carla Bakery and Cafe', 'Fresh bread and coffee.', 'Building', '', '', '', '');
reset role;
set local role anon;
select is((select name from public.public_projects where id = (select v from t where k = 'p1')), 'Carla Bakery',
  'unpublished changes are not public');
reset role;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select is(public.publish_project((select v from t where k = 'p1')) ->> 'slug', 'carla-bakery', 'the slug stays fixed after a rename');
reset role;
set local role anon;
select is((select name from public.public_projects where id = (select v from t where k = 'p1')), 'Carla Bakery and Cafe',
  'published changes replace the public version');
reset role;

-- Unpublishing a project keeps its opportunity public, without the project link.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select public.unpublish_item('project', (select v from t where k = 'p1'));
reset role;
set local role anon;
select is((select count(*)::int from public.public_projects where id = (select v from t where k = 'p1')), 0, 'an unpublished project is not public');
select is((select project_id from public.public_opportunities where id = (select v from t where k = 'o1')), null,
  'its opportunity stays public without the project link');
select is((select count(*)::int from public.public_founders where id = '00000000-0000-0000-0000-0000000000c1'), 1,
  'the founder stays public through the remaining opportunity');
reset role;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select throws_ok($$select public.publish_opportunity((select v from t where k = 'o1'))$$, 'FH422',
  'linked_project_not_published', 'an opportunity cannot be republished linked to an unpublished project');
select is(public.publish_project((select v from t where k = 'p1')) ->> 'slug', 'carla-bakery', 'republishing keeps the same URL');
reset role;
set local role anon;
select is((select project_slug from public.public_opportunities where id = (select v from t where k = 'o1')), 'carla-bakery',
  'the project link returns when the project is republished');
reset role;

-- Opportunity status.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select public.set_opportunity_status((select v from t where k = 'o1'), 'paused');
reset role;
set local role anon;
select is((select status from public.public_opportunities where id = (select v from t where k = 'o1')), 'paused',
  'a paused opportunity keeps its public page');
select is((select response_destination from public.public_opportunities where id = (select v from t where k = 'o1')), null,
  'a paused opportunity exposes no response address');
reset role;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
insert into t values ('o2', public.create_opportunity_draft(null));
select throws_ok($$select public.set_opportunity_status((select v from t where k = 'o2'), 'closed')$$, 'FH404', null,
  'drafts have no Open/Paused/Closed status');
select lives_ok($$select public.delete_draft('opportunity', (select v from t where k = 'o2'))$$, 'a never-published draft can be deleted');
select throws_ok($$select public.delete_draft('opportunity', (select v from t where k = 'o1'))$$, 'FH404', null,
  'published content cannot be deleted as a draft');
reset role;

-- Dawud cannot touch Carla's content.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000d1', 'dawud@example.test', 'otp');
select public.record_email_verification();
select throws_ok($$select public.publish_project((select v from t where k = 'p1'))$$, 'FH403', 'finish_setup',
  'a founder who has not finished setup cannot publish from the dashboard');
select throws_ok($$select public.unpublish_item('project', (select v from t where k = 'p1'))$$, 'FH404', null,
  'another founder cannot unpublish someone else''s project');
select throws_ok($$select public.set_opportunity_status((select v from t where k = 'o1'), 'open')$$, 'FH404', null,
  'another founder cannot change someone else''s opportunity status');
select throws_ok($$select public.create_opportunity_draft((select v from t where k = 'p1'))$$, 'FH403', 'project_not_yours',
  'another founder cannot create an opportunity under someone else''s project');
select throws_ok($$select public.set_profile_photo('00000000-0000-0000-0000-0000000000c1/x.webp')$$, 'FH403', 'not_your_file',
  'a founder cannot point their photo at someone else''s file');
reset role;

-- Presence and deletion requests.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select public.set_presence_hidden(true);
reset role;
set local role anon;
select is((select count(*)::int from public.public_founders where id = '00000000-0000-0000-0000-0000000000c1'), 0, 'hidden presence hides the profile');
select is((select count(*)::int from public.public_opportunities where founder_id = '00000000-0000-0000-0000-0000000000c1'), 0, 'and every opportunity');
reset role;
select is((select count(*)::int from public.opportunity_drafts where founder_id = '00000000-0000-0000-0000-0000000000c1'), 1,
  'hiding keeps all the content');
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select public.set_presence_hidden(false);
select public.set_deletion_requested(true);
reset role;
set local role anon;
select is((select count(*)::int from public.public_projects where founder_id = '00000000-0000-0000-0000-0000000000c1'), 0,
  'a deletion request removes everything from public pages');
reset role;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select throws_ok($$select public.publish_profile()$$, 'FH403', 'not_allowed', 'nothing can be published while deletion is requested');
select public.set_deletion_requested(false);
reset role;

-- Restricted accounts cannot republish or reopen.
update public.founders set account_status = 'restricted' where id = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select throws_ok($$select public.publish_profile()$$, 'FH403', 'not_allowed', 'a restricted account cannot publish');
select throws_ok($$select public.set_opportunity_status((select v from t where k = 'o1'), 'open')$$, 'FH403', 'not_allowed',
  'a restricted account cannot reopen to get back into Explore');
reset role;
update public.founders set account_status = 'active' where id = '00000000-0000-0000-0000-0000000000c1';

-- Measurement (server-only intake; the server passes the signed-in viewer, if any).
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select public.set_opportunity_status((select v from t where k = 'o1'), 'open');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($$select public.record_page_event('opportunity', (select v from t where k = 'o1'), 'view', null, null)$$, '42501', null,
  'visitors cannot record events directly (the server rate-limits first)');
reset role;
set local role service_role;
select public.record_page_event('opportunity', (select v from t where k = 'o1'), 'view', '00000000-0000-0000-0000-0000000000c1', null);
select is((select count(*)::int from public.opportunity_daily_stats where opportunity_id = (select v from t where k = 'o1')), 0,
  'the owner''s own visits are not counted');
select public.record_page_event('opportunity', (select v from t where k = 'o1'), 'view', null, null);
select public.record_page_event('opportunity', (select v from t where k = 'o1'), 'view', null, null);
select public.record_page_event('opportunity', (select v from t where k = 'o1'), 'respond', null, null);
select public.record_page_event('opportunity', (select v from t where k = 'o1'), 'bogus', null, null);
reset role;
set local role anon;
select throws_ok('select * from public.opportunity_daily_stats', '42501', null, 'visitors cannot read stats');
reset role;
select is((select views from public.opportunity_daily_stats where opportunity_id = (select v from t where k = 'o1')), 2, 'views are counted');
select is((select respond_clicks from public.opportunity_daily_stats where opportunity_id = (select v from t where k = 'o1')), 1,
  'Respond clicks are counted separately');
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select public.unpublish_item('opportunity', (select v from t where k = 'o1'));
reset role;
set local role service_role;
select public.record_page_event('opportunity', (select v from t where k = 'o1'), 'view', null, null);
reset role;
select is((select views from public.opportunity_daily_stats where opportunity_id = (select v from t where k = 'o1')), 2,
  'non-public opportunities are not counted');
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000c1', 'carla@example.test');
select is((select count(*)::int from public.opportunity_daily_stats), 1, 'a founder can read their own stats');
reset role;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000d1', 'dawud@example.test');
select is((select count(*)::int from public.opportunity_daily_stats), 0, 'but not other founders'' stats');
reset role;

select ok((select count(*) = 0 from storage.buckets where id = 'drafts' and public), 'the drafts bucket is private');
select ok((select public from storage.buckets where id = 'public-media'), 'published media is served from the public bucket');

select * from finish();
rollback;
