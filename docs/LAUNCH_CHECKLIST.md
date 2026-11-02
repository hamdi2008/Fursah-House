# Fursah House — launch checklist

Nothing in this list has been done in a hosted environment. Every step marked **(approval)**
creates a hosted resource, costs money, sends something outside this machine, or publishes
content, so it needs the owner's explicit go-ahead first.

## 1. Decisions still open

- [ ] **D2** Profile problems: is restricting the account enough, or add a separate "remove profile" action?
- [ ] **D4** One "I have new information" request after an upheld decision, or one request per decision only?
- [ ] **D5 / D6** Approve the deletion and retention rules as built (30-day grace; moderation records 3 years; other reports 12 months; connection codes 24 hours; email records 30 days). They live in `private.retention_policy`, so changing them is one SQL update.
- [ ] **D7** Jurisdiction and audience, so the Privacy Policy and Terms can be finished.

## 2. Legal text

- [ ] Fill every `[square bracket]` in `/privacy` and `/terms`: legal name and address, contact emails, minimum age, legal bases, user rights, data transfer safeguards, warranty, liability, governing law, and the policy on payment requests in opportunities.
- [ ] Legal review of both pages.
- [ ] Remove the "Draft for review" notice and set the "Last updated" date.
- [ ] Remove `robots: NOINDEX` from both pages when indexing is turned on.

## 3. Content

- [ ] Arabic proofread by a qualified reader: the hadith on the homepage (Sahih al-Bukhari 2446: chain and wording) and فرصة in the logo.
- [ ] No sample content in production. `supabase/seed.sql` runs only on a local `db reset`; `supabase db push` never seeds. After the first deploy, confirm that Explore is empty.

## 4. Production services (approval)

- [ ] **Supabase project.** Choose a region close to your users; the paid plan is needed for point-in-time recovery.
  - [ ] Apply migrations with `supabase db push` (never `db reset`).
  - [ ] Auth: turn "Confirm email" off, as locally (verification is the app's own). Set the Site URL and redirect URLs to the production domain, and the minimum password length to 8.
  - [ ] Auth: turn on TOTP MFA.
  - [ ] Auth email templates: copy from `supabase/templates/`.
  - [ ] Auth SMTP: send through Resend from the production domain.
  - [ ] Storage: check that the `drafts` bucket is private and `public-media` is public.
  - [ ] Backups: turn on point-in-time recovery, then do a test restore into a scratch project.
  - [ ] Optional: session inactivity timeout (on plans that offer it).
- [ ] **Resend.** Verify the sending domain with SPF, DKIM and DMARC records, and set `EMAIL_FROM`.
- [ ] **Vercel project.** Connect the repository, set the production domain, and add the environment variables:
  - `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`
  - `FINGERPRINT_SECRET`, `APPEAL_LINK_SECRET`, `CRON_SECRET` (each a new random value of 32+ characters, never reused from local)
  - `ADMIN_ALERT_EMAIL`, and `ALLOW_INDEXING=false` until public launch
- [ ] **Cron jobs** (`vercel.json`): `/api/cron/outbox` daily at 07:00 and `/api/cron/maintenance` daily at 03:30 UTC. Check the plan's cron limits. More frequent email retries would need a paid plan or Supabase `pg_cron`.
- [ ] **Admin account.** Sign up, then run the INSERT from `scripts/grant-admin.mjs` in the Supabase SQL editor. Sign in at `/admin/signin` and set up the authenticator app.

## 5. Monitoring (approval for any new service)

- [ ] Uptime check on `/api/health` (returns 200 or 503, with no details).
- [ ] Vercel log alerts for 5xx responses and for "Outbox delivery deferred" / "Account deletion deferred".
- [ ] Weekly look at failed outbox emails (`private.email_outbox where status = 'failed'`) until there's an admin view for them.
- [ ] Optional error tracking (e.g. Sentry), if wanted; this is a new processor, so add it to the Privacy Policy.

## 6. Checks on the real deployment

- [ ] Full journey on the production URL with a real inbox: sign up → verify → publish → report → admin decision → email → reconsideration.
- [ ] Real devices: iPhone Safari, Android Chrome, desktop Safari, Firefox and Chrome.
- [ ] Screen readers: VoiceOver (macOS and iOS) and NVDA (Windows) through the founder journeys and the admin decision dialog.
- [ ] Contrast spot-check on real screens. The tokens are verified by unit tests, and pages by axe at both widths.
- [ ] Security headers and HTTPS on the domain; `robots.txt` disallows everything while `ALLOW_INDEXING=false`.

## 7. Soft launch

- [ ] Invite a small group of founders; leave indexing off.
- [ ] Watch reports, holds and the outbox daily for the first two weeks.
- [ ] When ready: finish the legal text, set `ALLOW_INDEXING=true`, redeploy and submit the sitemap.
