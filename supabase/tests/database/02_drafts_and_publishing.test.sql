-- Ownership, private drafts, save conflicts, email verification and atomic first publication.
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

-- Two founders. A: ...a1  B: ...b1
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'amina@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'bilal@example.test');

-- Session helpers (claims mirror what Supabase Auth puts in the JWT).
create function pg_temp.as_founder(uid text, email text, method text default 'password', age_seconds int default 0)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', uid, 'email', email, 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', method, 'timestamp', extract(epoch from now())::bigint - age_seconds))
  )::text, true);
  execute 'set local role authenticated';
end;
$$;

select is((select count(*)::int from public.founders where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1')), 2, 'sign-up creates a founder row per account');
select is((select count(*)::int from public.founder_profile_drafts where founder_id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1')), 2, 'sign-up creates an empty private profile draft');

-- Anonymous visitors cannot reach any base table.
set local role anon;
select throws_ok('select * from public.founder_profile_drafts', '42501', null, 'anon cannot read profile drafts');
select throws_ok('select * from public.founders', '42501', null, 'anon cannot read founders');
select throws_ok('select * from public.opportunity_drafts', '42501', null, 'anon cannot read opportunity drafts');
select throws_ok($$select public.save_profile_draft(1, 'x', '', '', '', '')$$, '42501', null, 'anon cannot call save functions');
select is((select count(*)::int from public.public_founders where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1')), 0, 'nothing is public before publishing');
reset role;

-- Founder A drafts.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000a1', 'amina@example.test');
select is((select count(*)::int from public.founder_profile_drafts), 1, 'a founder sees only their own draft');
select is((select version from public.save_profile_draft(1, 'Amina Y.', 'Builds a coffee cart.', 'Minneapolis', 'amina.example.com', '')),
  2, 'saving with the current version succeeds and returns the next version');
select throws_ok($$select public.save_profile_draft(1, 'Stale tab', '', '', '', '')$$, 'FH409', 'draft_conflict',
  'saving with a stale version is rejected as a conflict');
select is((select name from public.founder_profile_drafts), 'Amina Y.', 'a rejected stale save does not overwrite the draft');
select throws_ok($$update public.founder_profile_drafts set name = 'direct'$$, '42501', null, 'founders cannot write tables directly');
select throws_ok($$update public.founders set email_verified_at = now()$$, '42501', null,
  'founders cannot mark themselves verified');
select throws_ok($$select public.save_profile_draft(2, repeat('x', 81), '', '', '', '')$$, '23514', null,
  'field length limits are enforced by the database');

select ok((select project_id is not null and opportunity_id is not null from public.choose_onboarding_path('both')),
  'choosing "both" creates a project and an opportunity draft');
select is((select d.project_id from public.opportunity_drafts d), (select id from public.projects),
  'with "both" the opportunity is linked to the founder''s project');
select is((select project_id from public.choose_onboarding_path('both')), (select id from public.projects),
  're-choosing a path keeps the existing drafts');
reset role;

-- Founder B cannot touch A's drafts or link to A's project.
create temp table ids as select (select id from public.projects where founder_id = '00000000-0000-0000-0000-0000000000a1') as a_project,
  (select id from public.opportunities where founder_id = '00000000-0000-0000-0000-0000000000a1') as a_opp;
grant select on ids to authenticated;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000b1', 'bilal@example.test');
select is((select count(*)::int from public.project_drafts), 0, 'another founder cannot see someone else''s project draft');
select throws_ok($$select public.save_project_draft((select a_project from ids), 1, 'Hijack', '', '', '', '', '', '')$$,
  'FH404', 'not_found', 'another founder cannot save someone else''s project');
select throws_ok($$select public.publish_first((select a_project from ids), null)$$, 'FH403', 'email_not_verified',
  'publishing is refused before verification, before anything else is checked');
select ok((select opportunity_id is not null from public.choose_onboarding_path('opportunity')), 'B starts an opportunity');
select throws_ok($$select public.save_opportunity_draft((select onboarding_opportunity_id from public.founders), 1,
    (select a_project from ids), 'T', 'Other', '', '', '', null, null, '', null, 'email', '')$$,
  'FH403', 'project_not_yours', 'an opportunity cannot be linked to another founder''s project');
reset role;
select throws_ok($$update public.opportunity_drafts set project_id = (select a_project from ids)
    where founder_id = '00000000-0000-0000-0000-0000000000b1'$$, '23503', null,
  'even a direct write cannot link to another founder''s project (composite foreign key)');

-- Email verification needs a one-time email link session.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000a1', 'amina@example.test', 'password');
select throws_ok('select public.record_email_verification()', 'FH403', 'not_an_email_link_session',
  'a password session cannot record verification');
reset role;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000a1', 'amina@example.test', 'otp', 3600);
select throws_ok('select public.record_email_verification()', 'FH403', 'not_an_email_link_session',
  'an old email-link session cannot record verification');
reset role;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000a1', 'old@example.test', 'otp');
select throws_ok('select public.record_email_verification()', 'FH403', 'email_mismatch',
  'a link for a different address cannot verify the current one');
reset role;
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000a1', 'amina@example.test', 'otp');
select ok((select public.record_email_verification() is not null), 'a fresh email-link session records verification');

-- Incomplete content is never published, and a failure publishes nothing at all.
select is((select version from public.save_project_draft((select a_project from ids), 1, 'Northside Coffee Cart',
  'A small coffee cart.', 'Idea', '', 'Minneapolis', '', '')), 2, 'project draft saved');
select throws_ok($$select public.publish_first((select a_project from ids), (select a_opp from ids))$$, 'FH422',
  'opportunity_incomplete', 'publishing with an incomplete opportunity is refused');
select is((select publication from public.projects), 'never', 'the complete project was not published by the failed attempt');
select is((select first_published_at from public.founders), null, 'the profile was not published by the failed attempt');

select is((select version from public.save_opportunity_draft((select a_opp from ids), 2, (select a_project from ids),
  'Neighbours to taste-test a first menu', 'Early Users', 'Try the menu.', 'One evening.', 'Free drinks. And snacks.',
  'Other benefit', 'in_person', 'North Minneapolis', null, 'email', 'someone-else@example.test')), 3, 'opportunity draft saved');
select throws_ok($$select public.publish_first((select a_project from ids), (select a_opp from ids))$$, 'FH422',
  'response_email_not_verified', 'an unverified response email cannot be published (M1: login email only)');
select is((select version from public.save_opportunity_draft((select a_opp from ids), 3, (select a_project from ids),
  'Neighbours to taste-test a first menu', 'Early Users', 'Try the menu.', 'One evening.', 'Free drinks. And snacks.',
  'Other benefit', 'in_person', 'North Minneapolis', null, 'email', 'Amina@Example.test')), 4, 'response email set to login email');

select ok((select founder_slug like 'amina-y%' and project_slug like 'northside-coffee-cart%' and opportunity_slug like 'neighbours-to-taste-test-a-first-menu%'
  from public.publish_first((select a_project from ids), (select a_opp from ids))), 'first publication succeeds and sets slugs');
select throws_ok($$select public.publish_first(null, (select a_opp from ids))$$, 'FH403', 'already_published',
  'first publication cannot run twice');
reset role;

-- What the public sees.
set local role anon;
select is((select count(*)::int from public.public_founders where id = '00000000-0000-0000-0000-0000000000a1'), 1, 'the published founder is public');
select is((select website_url from public.public_founders where id = '00000000-0000-0000-0000-0000000000a1'), 'https://amina.example.com', 'public links are normalised to https');
select is((select project_slug like 'northside-coffee-cart%' from public.public_opportunities where founder_id = '00000000-0000-0000-0000-0000000000a1'), true, 'the opportunity links to its public project');
select is((select response_destination from public.public_opportunities where founder_id = '00000000-0000-0000-0000-0000000000a1'), 'amina@example.test', 'an open opportunity shows its response email');
reset role;

-- Later draft edits do not change the public page.
select pg_temp.as_founder('00000000-0000-0000-0000-0000000000a1', 'amina@example.test');
select public.save_profile_draft(2, 'Amina (editing)', 'Builds a coffee cart.', '', '', '');
reset role;
set local role anon;
select is((select name from public.public_founders where id = '00000000-0000-0000-0000-0000000000a1'), 'Amina Y.', 'draft edits do not leak to the public revision');
reset role;

-- D1 and lifecycle visibility (state set directly; dashboard actions arrive in M3).
update public.opportunities set status = 'closed' where founder_id = '00000000-0000-0000-0000-0000000000a1';
update public.projects set publication = 'unpublished' where founder_id = '00000000-0000-0000-0000-0000000000a1';
set local role anon;
select is((select count(*)::int from public.public_founders where id = '00000000-0000-0000-0000-0000000000a1'), 1, 'a closed opportunity still qualifies the founder profile (D1)');
select is((select response_destination from public.public_opportunities where founder_id = '00000000-0000-0000-0000-0000000000a1'), null, 'a closed opportunity exposes no response destination');
select is((select project_slug from public.public_opportunities where founder_id = '00000000-0000-0000-0000-0000000000a1'), null, 'an unpublished project is not linked from its opportunity');
reset role;
update public.opportunities set publication = 'unpublished' where founder_id = '00000000-0000-0000-0000-0000000000a1';
set local role anon;
select is((select count(*)::int from public.public_founders where id = '00000000-0000-0000-0000-0000000000a1'), 0, 'unpublishing the last qualifying item hides the profile');
reset role;

select throws_ok($$update public.founder_profile_revisions set name = 'rewritten' where founder_id = '00000000-0000-0000-0000-0000000000a1'$$, 'FH400', null,
  'published revisions are immutable');

update auth.users set email = 'amina.new@example.test' where id = '00000000-0000-0000-0000-0000000000a1';
select is((select email_verified_at from public.founders where id = '00000000-0000-0000-0000-0000000000a1'), null,
  'changing the account email clears verification');

select * from finish();
rollback;
