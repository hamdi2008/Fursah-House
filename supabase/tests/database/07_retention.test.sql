-- M7: deletion requests, permanent deletion after the grace period, and retention.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000007a0', 'ret-admin@example.test'),
  ('00000000-0000-0000-0000-0000000007b0', 'jamal@example.test');
insert into private.admin_users (user_id) values ('00000000-0000-0000-0000-0000000007a0');

create function pg_temp.as_user(uid text, email text, aal text default 'aal1', method text default 'password')
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', uid, 'email', email, 'role', 'authenticated', 'aal', aal,
    'amr', json_build_array(json_build_object('method', method, 'timestamp', extract(epoch from now())::bigint))
  )::text, true);
  execute 'set local role authenticated';
end;
$$;
create function pg_temp.as_jamal() returns void language sql as $$
  select pg_temp.as_user('00000000-0000-0000-0000-0000000007b0', 'jamal@example.test')
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select pg_temp.as_user('00000000-0000-0000-0000-0000000007a0', 'ret-admin@example.test', 'aal2')
$$;

create temp table t (k text primary key, v uuid);
grant all on t to authenticated, anon, service_role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000007b0', 'jamal@example.test', 'aal1', 'otp');
select public.record_email_verification();
select public.save_profile_draft(1, 'Jamal M7', 'Fixes bikes.', '', '', '');
insert into t select 'p1', project_id from public.choose_onboarding_path('project');
select public.save_project_draft((select v from t where k = 'p1'),
  (select version from public.project_drafts where project_id = (select v from t where k = 'p1')),
  'Bike shed M7', 'Bike repairs.', 'Idea', '', '', '', '');
select is((select held from public.publish_first((select v from t where k = 'p1'), null)), false, 'setup: Jamal publishes');
reset role;

-- A report and a removal, so there is moderation history to keep.
set local role service_role;
insert into t values ('r1', public.submit_report('project', (select v from t where k = 'p1'), 'spam_misleading', 'x', 'fp-m7'));
reset role;
select pg_temp.as_admin();
insert into t values ('d1', public.admin_decide('remove_content', 'project', (select v from t where k = 'p1'),
  'Spam.', null, (select v from t where k = 'r1'), true));
select throws_ok($$select public.set_deletion_requested(true)$$, 'FH403', 'admin_account',
  'admin accounts cannot request deletion from the app');
reset role;

---------------------------------------------------------------- deletion request
select pg_temp.as_jamal();
select public.set_deletion_requested(true);
select is(public.my_deletion_date(), (now() + interval '30 days')::date, 'the founder is told when deletion happens');
reset role;
select is((select count(*)::int from private.email_outbox where founder_id = '00000000-0000-0000-0000-0000000007b0'
            and template = 'deletion_requested'), 1, 'and emailed a confirmation');
set local role anon;
select is((select count(*)::int from public.public_founders where id = '00000000-0000-0000-0000-0000000007b0'), 0,
  'public pages go at once');
reset role;

set local role service_role;
select is((select count(*)::int from public.deletions_due() d where d = '00000000-0000-0000-0000-0000000007b0'), 0,
  'not due during the grace period');
select is(public.purge_founder('00000000-0000-0000-0000-0000000007b0'), false, 'and purging early is refused');
reset role;
set local role authenticated;
select throws_ok($$select public.purge_founder('00000000-0000-0000-0000-0000000007b0')$$, '42501', null,
  'only the server can purge');
select throws_ok($$select public.run_retention()$$, '42501', null, 'or run retention');
reset role;

-- The grace period passes.
update public.founders set deletion_requested_at = now() - interval '31 days' where id = '00000000-0000-0000-0000-0000000007b0';
set local role service_role;
select is((select count(*)::int from public.deletions_due() d where d = '00000000-0000-0000-0000-0000000007b0'), 1, 'now it is due');
select is(public.purge_founder('00000000-0000-0000-0000-0000000007b0'), true, 'and purged');
reset role;

select is((select count(*)::int from auth.users where id = '00000000-0000-0000-0000-0000000007b0'), 0, 'the sign-in account is gone');
select is((select count(*)::int from public.founders where id = '00000000-0000-0000-0000-0000000007b0'), 0, 'the founder record is gone');
select is((select count(*)::int from public.projects where id = (select v from t where k = 'p1')), 0, 'projects are gone');
select is((select count(*)::int from public.project_revisions where project_id = (select v from t where k = 'p1')), 0,
  'published revisions are gone');
select is((select count(*)::int from public.project_drafts where project_id = (select v from t where k = 'p1')), 0, 'drafts are gone');
select is((select count(*)::int from public.moderation_state where target_id = (select v from t where k = 'p1')), 0,
  'moderation state is gone');
select is((select count(*)::int from public.moderation_decisions where id = (select v from t where k = 'd1')), 1,
  'the decision is kept for the retention period');
select ok((select content ->> 'name' = 'Bike shed M7' from private.retained_evidence where decision_id = (select v from t where k = 'd1')),
  'with a frozen snapshot of what it was about');
select is((select founder_id from public.reports where id = (select v from t where k = 'r1')), null,
  'the report is kept without the link to the account');
select is((select count(*)::int from private.email_outbox where to_email = 'jamal@example.test' and template = 'account_deleted'), 1,
  'a final confirmation goes to the old address');

---------------------------------------------------------------- retention
-- now() is fixed inside the test transaction, so put the cutoffs in the future.
update private.retention_policy set moderation_years = -1, unlinked_report_months = -1;
set local role service_role;
select ok((public.run_retention() ->> 'decisions')::int >= 1, 'old decisions are purged');
reset role;
select is((select count(*)::int from public.moderation_decisions where id = (select v from t where k = 'd1')), 0,
  'including this one');
select is((select count(*)::int from private.retained_evidence where decision_id = (select v from t where k = 'd1')), 0,
  'with its snapshot');
select is((select count(*)::int from public.reports where id = (select v from t where k = 'r1')), 0, 'and old closed reports');

select * from finish();
rollback;
