-- Soft launch: invitation-only founder registration and the switch to open it.
-- (Enforcement on sign-up through Supabase Auth is covered end to end in tests/e2e/registration.)
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000009a0', 'inv-admin@example.test'),
  ('00000000-0000-0000-0000-0000000009b0', 'inv-founder@example.test');
insert into private.admin_users (user_id) values ('00000000-0000-0000-0000-0000000009a0');

create function pg_temp.as_user(uid text, email text, aal text default 'aal1')
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', uid, 'email', email, 'role', 'authenticated', 'aal', aal,
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint))
  )::text, true);
  execute 'set local role authenticated';
end;
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select pg_temp.as_user('00000000-0000-0000-0000-0000000009a0', 'inv-admin@example.test', 'aal2')
$$;

create temp table t (k text primary key, v text);
grant all on t to authenticated, anon, service_role;

---------------------------------------------------------------- the switch
select is((select registration from private.app_settings), 'open', 'registration starts open');
update private.app_settings set registration = 'invite' where id = (select id from private.app_settings);
set local role anon;
select is(public.registration_open(), false, 'visitors can see when registration is by invitation');
select throws_ok($$select public.check_invitation('x', 'y')$$, '42501', null, 'visitors cannot probe codes directly');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000009b0', 'inv-founder@example.test', 'aal2');
select throws_ok($$select public.admin_set_registration('open')$$, 'FH403', 'not_admin', 'founders cannot open registration');
select throws_ok($$select public.admin_create_invitation('x', 1, 30, '')$$, 'FH403', 'not_admin', 'or create invitations');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a0', 'inv-admin@example.test', 'aal1');
select throws_ok($$select public.admin_invitations()$$, 'FH403', 'not_admin', 'admins need two-step sign-in');
reset role;

select pg_temp.as_admin();
select public.admin_set_registration('open');
select is(public.registration_open(), true, 'an admin opens registration');
select public.admin_set_registration('invite');
select is(public.registration_open(), false, 'and makes it invitation-only again');
select throws_ok($$select public.admin_set_registration('closed')$$, 'FH422', 'invalid', 'only invite or open');
select is((select count(*)::int from public.admin_activity
            where admin_id = '00000000-0000-0000-0000-0000000009a0'
              and action in ('Opened founder registration', 'Made founder registration invitation-only')), 2,
  'both changes are in the activity record');

---------------------------------------------------------------- invitations
insert into t select 'c1', public.admin_create_invitation('For Kemi', 2, 30, '');
insert into t select 'c2', public.admin_create_invitation('For one address', 1, 7, 'Only@Example.test');
select matches((select v from t where k = 'c1'), '^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$',
  'codes are 12 unambiguous characters in groups of four');
select throws_ok($$select public.admin_create_invitation('x', 0, 30, '')$$, 'FH422', 'invalid', 'at least one use');
select throws_ok($$select public.admin_create_invitation('x', 1, 91, '')$$, 'FH422', 'invalid', 'at most 90 days');
select is((select count(*)::int from public.admin_invitations() where note like 'For %'), 2, 'admins see the invitations');
select is((select hint from public.admin_invitations() where note = 'For Kemi'),
  (select right(replace(v, '-', ''), 4) from t where k = 'c1'), 'with only the last four characters of the code');
select ok(exists (select 1 from public.admin_activity where action = 'Created invitation' and target_label = 'For Kemi'
                    and outcome not like '%' || (select v from t where k = 'c1') || '%'),
  'creation is recorded, without the code');
reset role;

select is(private.invitation_status((select v from t where k = 'c1'), 'anyone@example.test'), 'ok', 'a new code works');
select is(private.invitation_status(lower(replace((select v from t where k = 'c1'), '-', ' ')), 'a@example.test'), 'ok',
  'ignoring case, spaces and dashes');
select is(private.invitation_status('NOPE-NOPE-NOPE', 'a@example.test'), 'invalid', 'an unknown code is invalid');
select is(private.invitation_status((select v from t where k = 'c2'), 'someone@example.test'), 'email',
  'an address-limited code needs that address');
select is(private.invitation_status((select v from t where k = 'c2'), ' only@example.TEST '), 'ok', 'in any case');

update private.invitations set uses = 2 where note = 'For Kemi';
select is(private.invitation_status((select v from t where k = 'c1'), 'a@example.test'), 'used', 'a used-up code is refused');
update private.invitations set expires_at = now() - interval '1 day' where note = 'For one address';
select is(private.invitation_status((select v from t where k = 'c2'), 'only@example.test'), 'expired', 'an expired code is refused');

select pg_temp.as_admin();
insert into t select 'c3', public.admin_create_invitation('To revoke', 1, 30, '');
select public.admin_revoke_invitation((select id from public.admin_invitations() where note = 'To revoke'));
select throws_ok(format('select public.admin_revoke_invitation(%L)', (select id from public.admin_invitations() where note = 'To revoke')),
  'FH404', 'not_found', 'revoking twice is refused');
reset role;
select is(private.invitation_status((select v from t where k = 'c3'), 'a@example.test'), 'revoked', 'a revoked code is refused');

---------------------------------------------------------------- account creation and retention
insert into auth.users (id, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000009c0', 'operator-made@example.test', '{"invite_code": "ANYTHING"}');
select is((select raw_user_meta_data ? 'invite_code' from auth.users where id = '00000000-0000-0000-0000-0000000009c0'), false,
  'accounts an operator creates in SQL skip the check, and no code is ever stored');

update private.invitations set revoked_at = now() - interval '91 days' where note = 'To revoke';
select ok(public.purge_old_invitations() >= 1, 'invitations go 90 days after they are revoked or expire');

select * from finish();
rollback;
