# Fursah House — production readiness checklist

Nothing here has been done in a hosted environment. Steps marked **(approval)** create a hosted
resource, cost money, send something outside this machine, or publish content. Each needs the
owner's explicit go-ahead first.

Decisions are settled:

- D2: Remove profile, built.
- D4: one new-information request, built.
- D5: 30-day cancellation window, then permanent deletion.
- D6: current retention periods, subject to legal review.
- D7: Minnesota, United States.
- Deleted images are not kept as evidence.

## A. True launch blockers (must be done before real users)

1. **Legal text:** fill every `[bracket]` in `/privacy` and `/terms` (14 placeholders, listed in `IMPLEMENTATION_PLAN.md` §18), have a lawyer review both, remove the "Draft for review" notice, and set the date.
2. **Hosting plan that allows the use:** Vercel Hobby is for non-commercial personal use only. If Fursah House counts as commercial, Vercel Pro is required (see C). Confirm with Vercel's terms before launch.
3. **A production database that doesn't pause and has backups.** Supabase Free pauses after a week of inactivity and has no backups. Either accept that for a private soft launch, or move to Supabase Pro (see C).
4. **Email deliverability:** verify the sending domain in Resend (SPF, DKIM, DMARC), and send Supabase Auth emails through it (custom SMTP). Without this, sign-up and verification emails won't reliably arrive.
5. **Production secrets:** new values for `FINGERPRINT_SECRET`, `APPEAL_LINK_SECRET` and `CRON_SECRET` (32+ random characters each, never reused from local), plus `SUPABASE_SECRET_KEY`, `RESEND_API_KEY` and `ADMIN_ALERT_EMAIL`.
6. **Auth settings matching local:**
   - "Confirm email" off (the app does its own verification)
   - TOTP MFA on
   - Site URL and redirect URLs set to the production domain
   - minimum password length 8
   - the templates from `supabase/templates/`
7. **Admin account:** sign up, grant admin with the SQL in `scripts/grant-admin.mjs` (run in the SQL editor), then set up two-step sign-in.
8. **No sample content:** apply migrations with `supabase db push` only (never `db reset`, which seeds), then confirm Explore is empty.
9. **Arabic proofread** of the homepage hadith (Sahih al-Bukhari 2446) and فرصة, by a qualified reader.
10. **A full journey on the real deployment** with a real inbox: sign up → verify → publish → report → admin decision → email → reconsideration → deletion.

## B. Free requirements (no cost, but must be done)

- [ ] Create the Supabase project (Free plan) **(approval)**. Apply migrations and set the Auth settings above.
- [ ] Check storage buckets: `drafts` private, `public-media` public.
- [ ] Create the Vercel project (Hobby, if the use qualifies) **(approval)**. Connect the repository, add the domain and environment variables, and set `ALLOW_INDEXING=false`.
- [ ] Create a Resend account (Free) **(approval)** and verify the domain with DNS records.
- [ ] Cron jobs from `vercel.json`: `/api/cron/outbox` daily at 07:00 and `/api/cron/maintenance` daily at 03:30 UTC. Hobby allows daily runs.
- [ ] Uptime check on `/api/health` with a free monitor (e.g. UptimeRobot) **(approval: new service)**.
- [ ] Vercel log alerts for 5xx responses and for "Outbox delivery deferred" / "Account deletion deferred".
- [ ] Weekly check of failed emails: `select * from private.email_outbox where status = 'failed'`.
- [ ] Real devices: iPhone Safari, Android Chrome, desktop Safari, Firefox and Chrome.
- [ ] Screen readers: VoiceOver (macOS and iOS) and NVDA (Windows), through the founder journeys and the admin decision dialog.
- [ ] HTTPS, security headers, and `robots.txt` disallowing everything while indexing is off.

## C. Optional paid upgrades

| Upgrade                      | Why                                                                           | Approx. cost                              |
| ---------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------- |
| Supabase Pro                 | No pausing, 7 days of daily backups, higher limits                            | ~$25/month                                |
| Supabase PITR add-on         | Restore to any point in the last 7 days                                       | ~$100/month on top of Pro                 |
| Vercel Pro                   | Required for commercial use; cron down to every minute (faster email retries) | ~$20/month per seat                       |
| Resend Pro                   | Above 3,000 emails a month or 100 a day                                       | ~$20/month for 50,000 emails              |
| Error tracking (e.g. Sentry) | Alerts with stack traces; a new processor, so add it to the Privacy Policy    | Free tier available; paid from ~$26/month |

## D. Soft launch, then public launch

- [ ] Invite a small group of founders. Indexing stays off.
- [ ] Watch reports, holds, reconsideration requests and failed emails daily for two weeks.
- [ ] When ready **(approval)**: finish the legal text, set `ALLOW_INDEXING=true`, remove `NOINDEX` from `/privacy` and `/terms`, redeploy, and submit the sitemap.
