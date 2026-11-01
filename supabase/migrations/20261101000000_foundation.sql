-- M0 foundation: least-privilege defaults and the admin role check.

-- Supabase grants anon/authenticated full privileges on new objects in `public` by default,
-- leaving RLS as the only guard. Revoke those defaults so every table, sequence and function
-- must be granted explicitly; RLS stays enabled on every table as a second layer.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
-- PUBLIC's implicit EXECUTE on new functions can only be revoked globally, not per schema.
alter default privileges for role postgres revoke execute on functions from public;

-- Internal tables live in `private`, which the Data API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Admin membership is granted only via SQL / service role, never through the app.
create table private.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.admin_users enable row level security;

-- True only for an admin whose session completed MFA (aal2).
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from private.admin_users where user_id = auth.uid());
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
