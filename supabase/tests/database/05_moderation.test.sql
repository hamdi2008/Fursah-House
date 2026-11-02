-- M5: admin authorisation, moderation decisions, holds, report status, activity and the email outbox.
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000005a0', 'mod-admin@example.test'),
  ('00000000-0000-0000-0000-0000000005b0', 'bilal@example.test'),
  ('00000000-0000-0000-0000-0000000005c0', 'carla@example.test');
insert into private.admin_users (user_id) values ('00000000-0000-0000-0000-0000000005a0');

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
  select pg_temp.as_user('00000000-0000-0000-0000-0000000005a0', 'mod-admin@example.test', 'aal2')
$$;
create function pg_temp.as_bilal() returns void language sql as $$
  select pg_temp.as_user('00000000-0000-0000-0000-0000000005b0', 'bilal@example.test')
$$;
create function pg_temp.reset_claims() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true)
$$;

create temp table t (k text primary key, v uuid);
grant all on t to authenticated, anon, service_role;

-- Bilal publishes a project with an opportunity.
select pg_temp.as_user('00000000-0000-0000-0000-0000000005b0', 'bilal@example.test', 'aal1', 'otp');
select public.record_email_verification();
select public.save_profile_draft(1, 'Bilal M5', 'Builds tools.', '', '', '');
insert into t select 'p1', project_id from public.choose_onboarding_path('both');
insert into t select 'o1', id from public.opportunities where founder_id = '00000000-0000-0000-0000-0000000005b0';
select public.save_project_draft((select v from t where k = 'p1'), 1, 'Toolshed M5', 'Shared tools.', 'Idea', '', '', '', '');
select public.save_opportunity_draft((select v from t where k = 'o1'),
  (select version from public.opportunity_drafts where opportunity_id = (select v from t where k = 'o1')), (select v from t where k = 'p1'), 'Tool testers M5',
  'Early Users', 'Try our tools.', 'An hour.', 'Free tools.', 'Other benefit', 'remote', '', null, 'link', 'forms.example.com/m5');
select is((select held from public.publish_first((select v from t where k = 'p1'), (select v from t where k = 'o1'))), false,
  'setup: Bilal publishes');
reset role;

---------------------------------------------------------------- authorisation
select pg_temp.as_bilal();
select throws_ok($$select public.admin_metrics()$$, 'FH403', 'not_admin', 'founders cannot use admin functions');
select is(public.admin_membership(), false, 'founders are not admin members');
select is((select count(*)::int from public.moderation_decisions), 0, 'founders cannot read moderation decisions');
select is((select count(*)::int from public.admin_activity), 0, 'founders cannot read admin activity');
select is((select count(*)::int from public.founders where id <> '00000000-0000-0000-0000-0000000005b0'), 0,
  'founders still see only their own account');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000005a0', 'mod-admin@example.test', 'aal1');
select is(public.admin_membership(), true, 'an admin can learn membership before MFA (to pick the sign-in step)');
select throws_ok($$select public.admin_metrics()$$, 'FH403', 'not_admin', 'but admin powers need MFA (aal2)');
select throws_ok($$select public.admin_decide('remove_content', 'project', (select v from t where k = 'p1'), 'x', null, null, false)$$,
  'FH403', 'not_admin', 'no decisions without MFA');
select is((select count(*)::int from public.founders where id = '00000000-0000-0000-0000-0000000005b0'), 0,
  'no admin reads without MFA');
reset role;
set local role anon;
select throws_ok($$select public.admin_metrics()$$, '42501', null, 'visitors cannot call admin functions');
reset role;

select pg_temp.as_admin();
select is((select count(*)::int from public.founders where id = '00000000-0000-0000-0000-0000000005b0'), 1,
  'an admin with MFA reads founders');
select ok((public.admin_metrics() ->> 'founder_accounts')::int >= 1, 'and gets overview counts');
select is((select email from public.admin_founder_accounts() where id = '00000000-0000-0000-0000-0000000005b0'),
  'bilal@example.test', 'and founder emails through a function');
select is((select count(*)::int from public.project_drafts where founder_id = '00000000-0000-0000-0000-0000000005b0')
        + (select count(*)::int from public.opportunity_drafts where founder_id = '00000000-0000-0000-0000-0000000005b0'), 0,
  'but never draft content');
select is((select title from public.admin_draft_titles() where id = (select v from t where k = 'o1')), 'Tool testers M5',
  'only draft titles');
reset role;

---------------------------------------------------------------- remove and restore
select pg_temp.reset_claims();
set local role service_role;
insert into t values ('r1', public.submit_report('project', (select v from t where k = 'p1'), 'spam_misleading', 'Spammy', 'fp-m5'));
reset role;

select pg_temp.as_admin();
select throws_ok($$select public.admin_decide('remove_content', 'project', (select v from t where k = 'p1'), '  ', null, null, false)$$,
  'FH422', 'reason_required', 'a founder-facing reason is required');
insert into t values ('d1', public.admin_decide('remove_content', 'project', (select v from t where k = 'p1'),
  'Misleading description.', 'Internal: looked at links', (select v from t where k = 'r1'), true));
select throws_ok($$select public.admin_decide('remove_content', 'project', (select v from t where k = 'p1'), 'again', null, null, false)$$,
  'FH409', 'already_removed', 'removing twice is refused');
select is((select status from public.reports where id = (select v from t where k = 'r1')), 'resolved',
  '"Also mark resolved" resolves the report in the same transaction');
reset role;

set local role anon;
select is((select count(*)::int from public.public_projects where id = (select v from t where k = 'p1')), 0,
  'a removed project is not public');
select is((select count(*)::int from public.public_opportunities where id = (select v from t where k = 'o1')), 1,
  'its opportunity stays public');
select is((select project_id from public.public_opportunities where id = (select v from t where k = 'o1')), null,
  'without a link to the removed project');
reset role;

select is((select count(*)::int from private.email_outbox where idempotency_key = 'decision:' || (select v from t where k = 'd1')), 1,
  'the founder email is queued with the decision');
select ok((select not (payload::text like '%Internal%') and not (payload::text like '%Spammy%') from private.email_outbox
            where idempotency_key = 'decision:' || (select v from t where k = 'd1')),
  'the email carries no internal note or report text');
select is((select count(*)::int from public.admin_activity where target_id = (select v from t where k = 'p1')), 1,
  'the decision is recorded in admin activity');
select throws_ok($$update public.moderation_decisions set founder_reason = 'changed'$$, 'FH400', null,
  'decisions are immutable');
select throws_ok($$delete from public.admin_activity$$, 'FH400', null, 'admin activity is append-only');

---------------------------------------------------------------- republishing can't bypass removal or holds
select pg_temp.as_bilal();
select public.unpublish_item('project', (select v from t where k = 'p1'));
select public.save_project_draft((select v from t where k = 'p1'),
  (select version from public.project_drafts where project_id = (select v from t where k = 'p1')), 'Toolshed M5 v2', 'Shared tools.', 'Idea', '', '',
  'bit.ly/toolshed', '');
select is((public.publish_project((select v from t where k = 'p1')) ->> 'held')::boolean, true,
  'setup: a republish with a shortened link is held');
reset role;
set local role anon;
select is((select count(*)::int from public.public_projects where id = (select v from t where k = 'p1')), 0,
  'unpublishing and republishing does not bypass a removal');
reset role;

select pg_temp.as_admin();
select public.admin_decide('restore_content', 'project', (select v from t where k = 'p1'), 'Fixed.', null, null, false);
select is((select count(*)::int from public.publishing_holds where target_id = (select v from t where k = 'p1') and status = 'active'), 1,
  'restoring does not release a hold');
reset role;
set local role anon;
select is((select name from public.public_projects where id = (select v from t where k = 'p1')), 'Toolshed M5',
  'after restoring, the last released version is public; the held change still waits (D3)');
reset role;
select is((select count(*)::int from private.email_outbox where founder_id = '00000000-0000-0000-0000-0000000005b0'
            and template = 'restore_content'), 0, 'restores are recorded without emailing the founder');

select pg_temp.as_admin();
select public.admin_decide('release_hold', 'project', (select v from t where k = 'p1'), 'Link checked.', null, null, false);
select throws_ok($$select public.admin_decide('release_hold', 'project', (select v from t where k = 'p1'), 'x', null, null, false)$$,
  'FH409', 'no_active_hold', 'a released hold cannot be released again');
reset role;
set local role anon;
select is((select name from public.public_projects where id = (select v from t where k = 'p1')), 'Toolshed M5 v2',
  'releasing the hold publishes the held version');
reset role;
select is((select count(*)::int from private.email_outbox where founder_id = '00000000-0000-0000-0000-0000000005b0'
            and template = 'release_hold'), 1, 'the founder is emailed that it is live');

---------------------------------------------------------------- restrict and reinstate
select pg_temp.as_admin();
select public.admin_decide('remove_content', 'opportunity', (select v from t where k = 'o1'), 'Unclear offer.', null, null, false);
select public.admin_decide('restrict_account', 'founder', '00000000-0000-0000-0000-0000000005b0', 'Repeated spam.', null, null, false);
select throws_ok($$select public.admin_decide('restore_content', 'founder', '00000000-0000-0000-0000-0000000005b0', 'x', null, null, false)$$,
  'FH409', 'not_removed', 'a profile that was not removed cannot be restored');
reset role;
set local role anon;
select is((select count(*)::int from public.public_founders where id = '00000000-0000-0000-0000-0000000005b0')
        + (select count(*)::int from public.public_projects where founder_id = '00000000-0000-0000-0000-0000000005b0'), 0,
  'a restricted account has no public profile or content');
reset role;
select pg_temp.as_bilal();
select throws_ok($$select public.publish_profile()$$, 'FH403', 'not_allowed', 'a restricted founder cannot publish');
select throws_ok($$select public.set_opportunity_status((select v from t where k = 'o1'), 'open')$$, null, null,
  'or reopen opportunities');
reset role;

select pg_temp.as_admin();
select public.admin_decide('reinstate_account', 'founder', '00000000-0000-0000-0000-0000000005b0', 'Resolved.', null, null, false);
reset role;
set local role anon;
select is((select count(*)::int from public.public_projects where id = (select v from t where k = 'p1')), 1,
  'reinstating restores published content');
select is((select count(*)::int from public.public_opportunities where id = (select v from t where k = 'o1')), 0,
  'except items removed separately');
reset role;
select is((select array_agg(template order by created_at)::text from private.email_outbox
            where founder_id = '00000000-0000-0000-0000-0000000005b0'),
  '{remove_content,release_hold,remove_content,restrict_account,reinstate_account}', 'each decision queues one founder email');

---------------------------------------------------------------- report status never changes content
select pg_temp.reset_claims();
set local role service_role;
insert into t values ('r2', public.submit_report('project', (select v from t where k = 'p1'), 'suspicious_fraud', null, 'fp-m5b'));
reset role;
select is((select count(*)::int from private.email_outbox where idempotency_key = 'alert:report:' || (select v from t where k = 'r2')), 1,
  'an important report queues an admin alert');
select ok((select payload ? 'report_id' and not (payload ? 'details') from private.email_outbox
            where idempotency_key = 'alert:report:' || (select v from t where k = 'r2')), 'the alert carries a link id only');

select pg_temp.as_admin();
select public.admin_set_report_status((select v from t where k = 'r2'), 'in_review', null);
select throws_ok($$select public.admin_set_report_status((select v from t where k = 'r2'), 'dismissed', '')$$, 'FH422', 'reason_required',
  'dismissing needs an internal reason');
select public.admin_set_report_status((select v from t where k = 'r2'), 'dismissed', 'Not fraud.');
select is((select array_agg(to_status order by at, kind)::text from public.report_events
            where report_id = (select v from t where k = 'r2') and kind = 'status'), '{in_review,dismissed}', 'status history is kept');
reset role;
set local role anon;
select is((select count(*)::int from public.public_projects where id = (select v from t where k = 'p1')), 1,
  'report status never changes the content');
reset role;

---------------------------------------------------------------- outbox
select pg_temp.as_bilal();
select throws_ok($$select * from public.outbox_claim(10)$$, '42501', null, 'only the server can drain the outbox');
reset role;
update private.email_outbox set next_attempt_at = now() + interval '1 day' where status = 'pending';
update private.email_outbox set next_attempt_at = now() - interval '1 second'
 where idempotency_key = 'alert:report:' || (select v from t where k = 'r2');
set local role service_role;
insert into t select 'm1', id from public.outbox_claim(10);
select is((select count(*)::int from t where k = 'm1'), 1, 'claiming returns due messages only');
select public.outbox_complete((select v from t where k = 'm1'), false, 'timeout');
reset role;
select ok((select status = 'pending' and attempts = 1 and next_attempt_at > now() from private.email_outbox
            where id = (select v from t where k = 'm1')), 'a failed send is retried later');
update private.email_outbox set attempts = 8, status = 'sending' where id = (select v from t where k = 'm1');
set local role service_role;
select public.outbox_complete((select v from t where k = 'm1'), false, 'still down');
reset role;
select is((select status from private.email_outbox where id = (select v from t where k = 'm1')), 'failed',
  'after eight attempts it is marked failed');

select * from finish();
rollback;
