-- Founder registration is open: anyone 18 or over can create a founder account. The invitation
-- switch stays available to admins (Admin → Settings) but is off by default.

alter table private.app_settings alter column registration set default 'open';
update private.app_settings set registration = 'open' where registration = 'invite';
