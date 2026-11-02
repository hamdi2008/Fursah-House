-- D2: removing a profile without restricting the account. D4: one new-information request after
-- an upheld decision, with the stale-decision guard.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000008a0', 'd2-admin@example.test'),
  ('00000000-0000-0000-0000-0000000008b0', 'kemi@example.test');
insert into private.admin_users (user_id) values ('00000000-0000-0000-0000-0000000008a0');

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
create function pg_temp.as_admin() returns void language sql as $$
  select pg_temp.as_user('00000000-0000-0000-0000-0000000008a0', 'd2-admin@example.test', 'aal2')
$$;
create function pg_temp.as_kemi() returns void language sql as $$
  select pg_temp.as_user('00000000-0000-0000-0000-0000000008b0', 'kemi@example.test')
$$;
create function pg_temp.public_count() returns integer language sql as $$
  select ((select count(*) from public.public_founders where id = '00000000-0000-0000-0000-0000000008b0')
        + (select count(*) from public.public_projects where founder_id = '00000000-0000-0000-0000-0000000008b0')
        + (select count(*) from public.public_opportunities where founder_id = '00000000-0000-0000-0000-0000000008b0'))::int
$$;
grant execute on function pg_temp.public_count() to anon;

create temp table t (k text primary key, v uuid);
grant all on t to authenticated, anon, service_role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000008b0', 'kemi@example.test', 'aal1', 'otp');
select public.record_email_verification();
select public.save_profile_draft(1, 'Kemi D2', 'Runs a print shop.', '', '', '');
insert into t select 'p1', project_id from public.choose_onboarding_path('both');
insert into t select 'o1', id from public.opportunities where founder_id = '00000000-0000-0000-0000-0000000008b0';
select public.save_project_draft((select v from t where k = 'p1'),
  (select version from public.project_drafts where project_id = (select v from t where k = 'p1')),
  'Print shop D2', 'Posters and zines.', 'Idea', '', '', '', '');
select public.save_opportunity_draft((select v from t where k = 'o1'),
  (select version from public.opportunity_drafts where opportunity_id = (select v from t where k = 'o1')),
  (select v from t where k = 'p1'), 'Zine makers D2', 'Early Users', 'Make a zine.', 'A weekend.', 'Printed copies.',
  'Other benefit', 'remote', '', null, 'link', 'forms.example.com/d2');
select is((select held from public.publish_first((select v from t where k = 'p1'), (select v from t where k = 'o1'))), false,
  'setup: Kemi publishes a profile, a project and an opportunity');
reset role;

select pg_temp.as_admin();
-- The opportunity is removed separately first.
select public.admin_decide('remove_content', 'opportunity', (select v from t where k = 'o1'), 'Unclear.', null, null, false);
reset role;
set local role anon;
select is(pg_temp.public_count(), 2, 'setup: profile and project are public, the opportunity is not');
reset role;

---------------------------------------------------------------- D2: remove profile
select pg_temp.as_admin();
insert into t values ('dp', public.admin_decide('remove_content', 'founder', '00000000-0000-0000-0000-0000000008b0',
  'Impersonates a real company.', null, null, false));
select throws_ok($$select public.admin_decide('remove_content', 'founder', '00000000-0000-0000-0000-0000000008b0', 'x', null, null, false)$$,
  'FH409', 'already_removed', 'removing the profile twice is refused');
reset role;
set local role anon;
select is(pg_temp.public_count(), 0, 'a removed profile hides the profile and every item');
reset role;
select is((select account_status from public.founders where id = '00000000-0000-0000-0000-0000000008b0'), 'active',
  'the account is not restricted');
select is((select publication from public.projects where id = (select v from t where k = 'p1')), 'published',
  'the project keeps its own publication status');
select is((select removed from public.moderation_state where target_type = 'opportunity' and target_id = (select v from t where k = 'o1')), true,
  'and the opportunity keeps its own removal');
select is((select template from private.email_outbox where idempotency_key = 'decision:' || (select v from t where k = 'dp')),
  'remove_content', 'the founder is emailed');

select pg_temp.as_kemi();
select ok((public.publish_project((select v from t where k = 'p1')) ->> 'slug') is not null,
  'the founder can still publish (the account is active)');
reset role;
set local role anon;
select is(pg_temp.public_count(), 0, 'but republishing does not bypass the profile removal');
reset role;

-- Restricting and reinstating the account does not undo the profile removal.
select pg_temp.as_admin();
select public.admin_decide('restrict_account', 'founder', '00000000-0000-0000-0000-0000000008b0', 'x', null, null, false);
select public.admin_decide('reinstate_account', 'founder', '00000000-0000-0000-0000-0000000008b0', 'y', null, null, false);
reset role;
set local role anon;
select is(pg_temp.public_count(), 0, 'reinstating the account does not restore a removed profile');
reset role;

---------------------------------------------------------------- D4: reconsideration, upheld, then new information
select pg_temp.as_kemi();
select is((select count(*)::int from public.my_moderation() where target_type = 'founder' and action = 'remove_content'), 1,
  'the founder sees the profile removal');
select throws_ok($$select public.submit_appeal((select v from t where k = 'dp'), 'New facts', 'new_information')$$,
  'FH409', 'not_eligible', 'new information is not accepted before a request has been upheld');
select ok(public.submit_appeal((select v from t where k = 'dp'), 'We are that company.') > 0, 'the first request is accepted');
reset role;
insert into t select 'a1', id from public.appeals where decision_id = (select v from t where k = 'dp') and kind = 'standard';
select pg_temp.as_admin();
select public.admin_resolve_appeal((select v from t where k = 'a1'), 'upheld', 'No proof of that.', null);
reset role;

select pg_temp.as_kemi();
select is((public.my_appeal_view((select v from t where k = 'dp')) ->> 'can_add_information')::boolean, true,
  'after it is upheld, one request with new information is offered');
select throws_ok($$select public.submit_appeal((select v from t where k = 'dp'), 'Again')$$, 'FH409', 'already_requested',
  'a second standard request is still refused');
select throws_ok($$select public.submit_appeal((select v from t where k = 'dp'), '  ', 'new_information')$$, 'FH422',
  'explanation_required', 'new information needs a reason');
select ok(public.submit_appeal((select v from t where k = 'dp'), 'Here is our company registration.', 'new_information') > 0,
  'the new-information request is accepted');
select throws_ok($$select public.submit_appeal((select v from t where k = 'dp'), 'More', 'new_information')$$, 'FH409',
  'already_requested', 'only one new-information request per decision');
select is((public.my_appeal_view((select v from t where k = 'dp')) ->> 'can_add_information')::boolean, false,
  'and it is no longer offered');
reset role;
insert into t select 'a2', id from public.appeals where decision_id = (select v from t where k = 'dp') and kind = 'new_information';
select is((select count(*)::int from public.appeals where decision_id = (select v from t where k = 'dp')), 2,
  'both requests reference the same immutable decision');

select pg_temp.as_admin();
select public.admin_resolve_appeal((select v from t where k = 'a2'), 'reversed', 'The registration checks out.', null);
reset role;
set local role anon;
select is(pg_temp.public_count(), 2, 'reversing restores the profile and project; the separately removed opportunity stays removed');
reset role;
select is((select reverses_decision_id from public.moderation_decisions
            where id = (select final_decision_id from public.appeals where id = (select v from t where k = 'a2'))),
  (select v from t where k = 'dp'), 'the reversal is a new decision that references the original');

---------------------------------------------------------------- D4: an older decision cannot override a newer one
select pg_temp.as_admin();
insert into t values ('dq', public.admin_decide('remove_content', 'founder', '00000000-0000-0000-0000-0000000008b0',
  'Removed again.', null, null, false));
reset role;
select pg_temp.as_kemi();
select public.submit_appeal((select v from t where k = 'dq'), 'Please.');
reset role;
insert into t select 'a3', id from public.appeals where decision_id = (select v from t where k = 'dq');
select pg_temp.as_admin();
select public.admin_resolve_appeal((select v from t where k = 'a3'), 'upheld', 'Still removed.', null);
reset role;
select pg_temp.as_kemi();
select public.submit_appeal((select v from t where k = 'dq'), 'New details.', 'new_information');
reset role;
insert into t select 'a4', id from public.appeals where decision_id = (select v from t where k = 'dq') and kind = 'new_information';

-- Before the new information is decided, the admin restores and removes the profile again.
select pg_temp.as_admin();
select public.admin_decide('restore_content', 'founder', '00000000-0000-0000-0000-0000000008b0', 'Restored.', null, null, false);
insert into t values ('dr', public.admin_decide('remove_content', 'founder', '00000000-0000-0000-0000-0000000008b0',
  'Newest removal.', null, null, false));
select throws_ok($$select public.admin_resolve_appeal((select v from t where k = 'a4'), 'reversed', 'x', null)$$, 'FH409',
  'newer_decision', 'new information on an older decision cannot reverse a newer one');
select public.admin_resolve_appeal((select v from t where k = 'a4'), 'upheld', 'Superseded.', null);
reset role;
set local role anon;
select is(pg_temp.public_count(), 0, 'the newest removal stands');
reset role;
select pg_temp.as_kemi();
select is((public.my_appeal_view((select v from t where k = 'dq')) ->> 'in_effect')::boolean, false,
  'the old decision is no longer in effect');
select throws_ok($$select public.submit_appeal((select v from t where k = 'dq'), 'x', 'new_information')$$, 'FH409',
  'already_requested', 'and cannot be asked about again');
reset role;

select * from finish();
rollback;
