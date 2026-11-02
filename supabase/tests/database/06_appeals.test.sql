-- M6: reconsideration requests: one per decision, only while in effect, uphold/reverse with the
-- stale-decision guard, privacy of what founders see, and who may call what.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000006a0', 'appeal-admin@example.test'),
  ('00000000-0000-0000-0000-0000000006b0', 'hana@example.test'),
  ('00000000-0000-0000-0000-0000000006c0', 'idris@example.test');
insert into private.admin_users (user_id) values ('00000000-0000-0000-0000-0000000006a0');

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
  select pg_temp.as_user('00000000-0000-0000-0000-0000000006a0', 'appeal-admin@example.test', 'aal2')
$$;
create function pg_temp.as_hana() returns void language sql as $$
  select pg_temp.as_user('00000000-0000-0000-0000-0000000006b0', 'hana@example.test')
$$;

create temp table t (k text primary key, v uuid);
grant all on t to authenticated, anon, service_role;

-- Hana publishes a project with an opportunity.
select pg_temp.as_user('00000000-0000-0000-0000-0000000006b0', 'hana@example.test', 'aal1', 'otp');
select public.record_email_verification();
select public.save_profile_draft(1, 'Hana M6', 'Sews bags.', '', '', '');
insert into t select 'p1', project_id from public.choose_onboarding_path('both');
insert into t select 'o1', id from public.opportunities where founder_id = '00000000-0000-0000-0000-0000000006b0';
select public.save_project_draft((select v from t where k = 'p1'),
  (select version from public.project_drafts where project_id = (select v from t where k = 'p1')),
  'Bag studio M6', 'Handmade bags.', 'Idea', '', '', '', '');
select public.save_opportunity_draft((select v from t where k = 'o1'),
  (select version from public.opportunity_drafts where opportunity_id = (select v from t where k = 'o1')),
  (select v from t where k = 'p1'), 'Bag testers M6', 'Early Users', 'Try our bags.', 'A week.', 'A free bag.',
  'Other benefit', 'remote', '', null, 'link', 'forms.example.com/m6');
select is((select held from public.publish_first((select v from t where k = 'p1'), (select v from t where k = 'o1'))), false,
  'setup: Hana publishes');
reset role;

select pg_temp.as_admin();
insert into t values ('d1', public.admin_decide('remove_content', 'project', (select v from t where k = 'p1'),
  'Misleading claims.', 'internal: checked supplier', null, false));
insert into t values ('d2', public.admin_decide('remove_content', 'opportunity', (select v from t where k = 'o1'),
  'Unclear offer.', null, null, false));
reset role;

---------------------------------------------------------------- what founders see
select pg_temp.as_hana();
select is((select count(*)::int from public.my_moderation()), 2, 'the founder sees removals affecting them');
select is((public.my_appeal_view((select v from t where k = 'd1')) ->> 'reason'), 'Misleading claims.',
  'with the founder-facing reason');
select ok(not (public.my_appeal_view((select v from t where k = 'd1'))::text like '%internal%'),
  'never the internal note');
select is((public.my_appeal_view((select v from t where k = 'd1')) ->> 'in_effect')::boolean, true, 'and that it is in effect');
select is((select count(*)::int from public.appeals), 0, 'founders cannot read the appeals table');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000006c0', 'idris@example.test');
select is((public.my_appeal_view((select v from t where k = 'd1')) ->> 'found')::boolean, false,
  'another founder cannot see the decision');
select throws_ok($$select public.submit_appeal((select v from t where k = 'd1'), 'Please')$$, 'FH404', 'not_found',
  'or appeal it');
reset role;

---------------------------------------------------------------- one request per decision
select pg_temp.as_hana();
select throws_ok($$select public.submit_appeal((select v from t where k = 'd1'), '   ')$$, 'FH422', 'explanation_required',
  'an explanation is required');
select ok(public.submit_appeal((select v from t where k = 'd1'), 'The claims are accurate; here is why.') > 0,
  'the founder asks for reconsideration from the dashboard');
select throws_ok($$select public.submit_appeal((select v from t where k = 'd1'), 'Again')$$, 'FH409', 'already_requested',
  'a second request for the same decision is refused');
select is((select appeal_status from public.my_moderation() where decision_id = (select v from t where k = 'd1')), 'received',
  'the dashboard shows the request is with us');
reset role;
set local role anon;
select is((select count(*)::int from public.public_projects where id = (select v from t where k = 'p1')), 0,
  'asking changes nothing by itself');
select throws_ok($$select public.link_submit_appeal((select v from t where k = 'd2'), 'x')$$, '42501', null,
  'visitors cannot use the link functions directly');
reset role;

-- The emailed link path (server-verified, then service role) works for the other decision.
set local role service_role;
select ok(public.link_submit_appeal((select v from t where k = 'd2'), 'The offer is clear now.') > 0,
  'a request through the emailed link is accepted');
reset role;
select is((select via from public.appeals where decision_id = (select v from t where k = 'd2')), 'link', 'and recorded as such');
select is((select count(*)::int from private.email_outbox where template = 'admin_appeal_alert'
            and payload ->> 'appeal_id' in (select id::text from public.appeals where founder_id = '00000000-0000-0000-0000-0000000006b0')), 2,
  'each request alerts the admin (link only)');
insert into t select 'a1', id from public.appeals where decision_id = (select v from t where k = 'd1');
insert into t select 'a2', id from public.appeals where decision_id = (select v from t where k = 'd2');

---------------------------------------------------------------- uphold and reverse
select pg_temp.as_hana();
select throws_ok($$select public.admin_resolve_appeal((select v from t where k = 'a1'), 'reversed', 'x', null)$$, 'FH403',
  'not_admin', 'founders cannot decide appeals');
reset role;

select pg_temp.as_admin();
select public.admin_appeal_start_review((select v from t where k = 'a1'));
select is((select status from public.appeals where id = (select v from t where k = 'a1')), 'under_review', 'review starts');
select throws_ok($$select public.admin_resolve_appeal((select v from t where k = 'a1'), 'reversed', '', null)$$, 'FH422',
  'reason_required', 'a reason is required');
select public.admin_resolve_appeal((select v from t where k = 'a1'), 'reversed', 'You showed the claims are true.', null);
select is((select status from public.appeals where id = (select v from t where k = 'a1')), 'reversed', 'the appeal is reversed');
select throws_ok($$select public.admin_resolve_appeal((select v from t where k = 'a1'), 'upheld', 'x', null)$$, 'FH409',
  'already_decided', 'a decided appeal cannot be decided again');
select is((select reverses_decision_id from public.moderation_decisions
            where id = (select final_decision_id from public.appeals where id = (select v from t where k = 'a1'))),
  (select v from t where k = 'd1'), 'the reversal is an immutable decision referencing the original');
reset role;
set local role anon;
select is((select count(*)::int from public.public_projects where id = (select v from t where k = 'p1')), 1,
  'reversing restores the content');
reset role;
select is((select count(*)::int from private.email_outbox where idempotency_key = 'appeal:' || (select v from t where k = 'a1')), 1,
  'the founder is emailed the outcome');

-- Stale-decision guard: the opportunity is restored and removed again before the appeal is decided.
select pg_temp.as_admin();
select public.admin_decide('restore_content', 'opportunity', (select v from t where k = 'o1'), 'Fixed.', null, null, false);
select public.admin_decide('remove_content', 'opportunity', (select v from t where k = 'o1'), 'Broken again.', null, null, false);
select throws_ok($$select public.admin_resolve_appeal((select v from t where k = 'a2'), 'reversed', 'x', null)$$, 'FH409',
  'newer_decision', 'reversing a decision that a newer one replaced is refused');
select public.admin_resolve_appeal((select v from t where k = 'a2'), 'upheld', 'The newer removal stands.', null);
select is((select status from public.appeals where id = (select v from t where k = 'a2')), 'upheld', 'it can still be upheld');
reset role;
set local role anon;
select is((select count(*)::int from public.public_opportunities where id = (select v from t where k = 'o1')), 0,
  'upholding changes nothing');
reset role;

---------------------------------------------------------------- restrictions
select pg_temp.as_admin();
insert into t values ('d3', public.admin_decide('restrict_account', 'founder', '00000000-0000-0000-0000-0000000006b0',
  'Spam.', null, null, false));
select public.admin_decide('reinstate_account', 'founder', '00000000-0000-0000-0000-0000000006b0', 'OK.', null, null, false);
reset role;
select pg_temp.as_hana();
select throws_ok($$select public.submit_appeal((select v from t where k = 'd3'), 'Please')$$, 'FH409', 'nothing_to_reconsider',
  'nothing to reconsider once the restriction has been lifted');
reset role;
select throws_ok($$update public.appeal_events set note = 'x'$$, 'FH400', null, 'appeal history is append-only');

select * from finish();
rollback;
