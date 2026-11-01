begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@example.test'),
  ('00000000-0000-0000-0000-00000000000f', 'founder@example.test');
insert into private.admin_users (user_id) values ('00000000-0000-0000-0000-00000000000a');

set local role anon;
select throws_ok('select public.is_admin()', '42501', null, 'anon cannot call is_admin()');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000f","aal":"aal2"}';
select is(public.is_admin(), false, 'a founder is not an admin');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","aal":"aal1"}';
select is(public.is_admin(), false, 'an admin without MFA (aal1) is not treated as admin');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","aal":"aal2"}';
select is(public.is_admin(), true, 'an admin with MFA (aal2) is admin');

select throws_ok('select * from private.admin_users', '42501', null,
  'authenticated users cannot read admin membership');

select * from finish();
rollback;
