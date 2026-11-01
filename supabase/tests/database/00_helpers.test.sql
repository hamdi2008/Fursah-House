-- Shared assertions about privileges that every later migration must keep true.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') and not c.relrowsecurity),
  0,
  'every table in public and private has RLS enabled'
);

-- A table created the way migrations create them gets no implicit grants.
create table public.__privilege_probe (id int);
select ok(not has_table_privilege('anon', 'public.__privilege_probe', 'select'),
  'anon gets no default SELECT on new public tables');
select ok(not has_table_privilege('authenticated', 'public.__privilege_probe', 'insert'),
  'authenticated gets no default INSERT on new public tables');

create function public.__privilege_probe_fn() returns int language sql as 'select 1';
select ok(not has_function_privilege('anon', 'public.__privilege_probe_fn()', 'execute'),
  'anon gets no default EXECUTE on new public functions');

select ok(not has_schema_privilege('anon', 'private', 'usage')
          and not has_schema_privilege('authenticated', 'private', 'usage'),
  'private schema is not usable by anon or authenticated');

select * from finish();
rollback;
