-- Soft launch: founder registration by invitation, switchable to open registration by an admin.
--
-- The switch lives in private.app_settings.registration ('invite' | 'open'). While it is
-- 'invite', every account created through Supabase Auth (the sign-up page, the Auth API, the
-- dashboard's "Add user") must carry a valid invitation code in its sign-up metadata. A BEFORE
-- INSERT trigger on auth.users checks and redeems the code in the same transaction, then strips it
-- from the stored metadata, so calling the Auth API directly can't skip the check.
--
-- Accounts inserted by an operator in the SQL editor (or by the local seed and tests) are not
-- checked: only sessions of Supabase Auth's own database role are.
--
-- Codes are shown once when created and stored only as a SHA-256 hash, plus the last four
-- characters so admins can tell them apart.

alter table private.app_settings
  add column registration text not null default 'invite' check (registration in ('invite', 'open'));

create table private.invitations (
  id uuid primary key default gen_random_uuid(),
  code_hash bytea not null unique,
  hint text not null,
  note text not null default '' check (char_length(note) <= 120),
  -- Optional: only this address can use the invitation.
  email text check (email is null or char_length(email) <= 254),
  -- Null only for the local development invitation in seed.sql.
  max_uses integer check (max_uses is null or max_uses between 1 and 100),
  uses integer not null default 0,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table private.invitations enable row level security;

-- Codes are typed by people: ignore case, spaces and dashes.
create function private.invitation_hash(p_code text) returns bytea
language sql immutable set search_path = '' as $$
  select extensions.digest(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'sha256')
$$;

-- 'ok', or why the code can't be used: invalid · revoked · expired · used · email.
create function private.invitation_status(p_code text, p_email text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare inv private.invitations;
begin
  select * into inv from private.invitations where code_hash = private.invitation_hash(p_code);
  if not found then return 'invalid'; end if;
  if inv.revoked_at is not null then return 'revoked'; end if;
  if inv.expires_at <= now() then return 'expired'; end if;
  if inv.max_uses is not null and inv.uses >= inv.max_uses then return 'used'; end if;
  if inv.email is not null and lower(inv.email) <> lower(btrim(coalesce(p_email, ''))) then return 'email'; end if;
  return 'ok';
end;
$$;

-- Creates an invitation and returns its code (XXXX-XXXX-XXXX). Also used from the SQL editor to
-- create the very first invitation, for the first admin's own account.
create function private.create_invitation(
  p_by uuid, p_note text, p_max_uses integer, p_days integer, p_email text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0/O, 1/I/L
  bytes bytea := extensions.gen_random_bytes(12);
  raw text := '';
  i integer;
begin
  if p_max_uses is null or p_max_uses not between 1 and 100 or p_days is null or p_days not between 1 and 90 then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  for i in 0..11 loop
    raw := raw || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  insert into private.invitations (code_hash, hint, note, email, max_uses, expires_at, created_by)
  values (private.invitation_hash(raw), right(raw, 4), left(btrim(coalesce(p_note, '')), 120),
          nullif(lower(btrim(coalesce(p_email, ''))), ''), p_max_uses, now() + make_interval(days => p_days), p_by);
  return substr(raw, 1, 4) || '-' || substr(raw, 5, 4) || '-' || substr(raw, 9, 4);
end;
$$;
revoke execute on function private.create_invitation(uuid, text, integer, integer, text) from public;

---------------------------------------------------------------------------------------------------
-- Enforcement on account creation
---------------------------------------------------------------------------------------------------

create function private.enforce_invitation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  code text := new.raw_user_meta_data ->> 'invite_code';
  redeemed uuid;
begin
  -- Auth copies the sign-up metadata again after creating the user, so strip it on update too.
  if new.raw_user_meta_data ? 'invite_code' then
    new.raw_user_meta_data := new.raw_user_meta_data - 'invite_code';
  end if;
  if tg_op = 'UPDATE' then return new; end if;
  -- Operators (SQL editor), the local seed and database tests are not Supabase Auth.
  if session_user <> 'supabase_auth_admin' then return new; end if;
  if (select registration from private.app_settings) = 'open' then return new; end if;

  update private.invitations i
     set uses = i.uses + 1
   where i.code_hash = private.invitation_hash(code)
     and i.revoked_at is null
     and i.expires_at > now()
     and (i.max_uses is null or i.uses < i.max_uses)
     and (i.email is null or lower(i.email) = lower(new.email))
  returning i.id into redeemed;
  if redeemed is null then
    raise exception 'invitation_required' using errcode = 'FH403';
  end if;
  return new;
end;
$$;

create trigger enforce_invitation before insert or update of raw_user_meta_data on auth.users
  for each row execute function private.enforce_invitation();

---------------------------------------------------------------------------------------------------
-- Public and server functions
---------------------------------------------------------------------------------------------------

-- The join page shows the invitation field only while registration is invitation-only.
create function public.registration_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select registration = 'open' from private.app_settings
$$;
grant execute on function public.registration_open() to anon, authenticated;

-- Checked by the sign-up action (server only) so people get a clear message before Auth is called.
create function public.check_invitation(p_code text, p_email text) returns text
language sql stable security definer set search_path = '' as $$
  select private.invitation_status(p_code, p_email)
$$;
revoke execute on function public.check_invitation(text, text) from public, anon, authenticated;
grant execute on function public.check_invitation(text, text) to service_role;

---------------------------------------------------------------------------------------------------
-- Admin functions (aal2 admins only; every change goes in the activity record)
---------------------------------------------------------------------------------------------------

create function public.admin_set_registration(p_mode text) returns void
language plpgsql security definer set search_path = '' as $$
declare aid uuid := private.require_admin();
begin
  if p_mode not in ('invite', 'open') then
    raise exception 'invalid' using errcode = 'FH422';
  end if;
  if (select registration from private.app_settings) = p_mode then return; end if;
  update private.app_settings set registration = p_mode, updated_at = now() where id;
  insert into public.admin_activity (admin_id, action, outcome)
  values (aid,
          case p_mode when 'open' then 'Opened founder registration' else 'Made founder registration invitation-only' end,
          case p_mode when 'open' then 'Anyone can create a founder account' else 'New founders need an invitation' end);
end;
$$;

create function public.admin_create_invitation(p_note text, p_max_uses integer, p_days integer, p_email text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  aid uuid := private.require_admin();
  code text := private.create_invitation(aid, p_note, p_max_uses, p_days, p_email);
begin
  insert into public.admin_activity (admin_id, action, target_label, outcome)
  values (aid, 'Created invitation', nullif(left(btrim(coalesce(p_note, '')), 120), ''),
          format('Code ending %s · %s %s · expires in %s days%s', right(code, 4), p_max_uses,
                 case when p_max_uses = 1 then 'use' else 'uses' end, p_days,
                 case when nullif(btrim(coalesce(p_email, '')), '') is null then '' else ' · one email address only' end));
  return code;
end;
$$;

create function public.admin_revoke_invitation(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  aid uuid := private.require_admin();
  inv private.invitations;
begin
  update private.invitations set revoked_at = now() where id = p_id and revoked_at is null returning * into inv;
  if not found then
    raise exception 'not_found' using errcode = 'FH404';
  end if;
  insert into public.admin_activity (admin_id, action, target_label, outcome)
  values (aid, 'Revoked invitation', nullif(inv.note, ''), format('Code ending %s can no longer be used', inv.hint));
end;
$$;

-- Never returns codes or their hashes. The address an invitation is limited to is shown to admins.
create function public.admin_invitations()
returns table (id uuid, hint text, note text, email text, max_uses integer, uses integer,
               expires_at timestamptz, revoked_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
    select i.id, i.hint, i.note, i.email, i.max_uses, i.uses, i.expires_at, i.revoked_at, i.created_at
      from private.invitations i
     order by i.created_at desc
     limit 200;
end;
$$;

create function public.admin_registration() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select registration from private.app_settings);
end;
$$;

revoke execute on function public.admin_set_registration(text), public.admin_create_invitation(text, integer, integer, text),
  public.admin_revoke_invitation(uuid), public.admin_invitations(), public.admin_registration() from public, anon;
grant execute on function public.admin_set_registration(text), public.admin_create_invitation(text, integer, integer, text),
  public.admin_revoke_invitation(uuid), public.admin_invitations(), public.admin_registration() to authenticated;

-- Daily (with the retention job): invitations go 90 days after they expire or are revoked,
-- including any email address an invitation was limited to.
create function public.purge_old_invitations() returns integer
language sql security definer set search_path = '' as $$
  with gone as (
    delete from private.invitations
     where coalesce(revoked_at, expires_at) < now() - interval '90 days'
    returning 1
  ) select count(*)::integer from gone
$$;
revoke execute on function public.purge_old_invitations() from public, anon, authenticated;
grant execute on function public.purge_old_invitations() to service_role;
