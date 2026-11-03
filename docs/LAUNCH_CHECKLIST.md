# Fursah House: production launch checklist

Nothing here has been done yet. Every step that creates an account or hosted resource, costs
money, changes DNS, sends something outside this machine, or makes the site public is marked
**(approval)** and needs the owner's explicit go-ahead first.

Settled decisions:

- Operator: a Minnesota-based sole proprietor; worldwide audience; US data hosting.
- Founders are 18+, verify by email only (no identity or business checks), and control their
  public information. Visitors browse without an account. Founder membership is free,
  permanently (Terms → "Free founder membership"); optional paid extras may come later.
- Paid work and services are allowed; upfront fees to access jobs, contracts or partnerships are
  not.
- Contact: hello@fursahhouse.com.
- Registration is open to everyone. An admin can switch it to invitation-only if needed
  (Admin → Settings → Founder registration).
- Production starts empty. Every local account, project, opportunity and Activity count is test
  data and is never copied: production gets only the schema from `db push`.
- GA4 runs only after an opt-in consent banner; nothing personal is sent to it.
- Deletion: 30 days, then permanent. Retention follows `private.retention_policy`. Moderation
  rules D2 and D4 are built.

---

## Part 1: Mandatory before the first real founder

### 1.1 Legal text (no cost)

- [ ] Replace the two highlighted placeholders, in `src/app/(site)/privacy/page.tsx` and
      `src/app/(site)/terms/page.tsx`:
  - `[operator's full legal name]`: in the Privacy Policy and the Terms
  - `[operator's mailing address]`: Privacy Policy only

  Then remove `pending` from both `<LegalDocument>` calls, so the "Before launch" notice goes.

- [ ] Set `POLICY_DATE` in `src/lib/content.ts` to the publication date.
- [ ] Strongly recommended, but not a blocker you've chosen: a short review by a lawyer. Points
      worth asking about:
  - whether you need an EU/UK representative, given worldwide visitors
  - the US$100 liability cap
  - whether a registered agent or business address can be used instead of a home address

### 1.2 Domain and DNS **(approval: DNS changes)**

Use the values each provider shows you; the ones below are typical.

| Record                          | Type  | Name                | Value                                                              |
| ------------------------------- | ----- | ------------------- | ------------------------------------------------------------------ |
| Website (apex)                  | A     | `@`                 | `76.76.21.21` (as shown by Vercel)                                 |
| Website (www)                   | CNAME | `www`               | `cname.vercel-dns.com` (as shown by Vercel)                        |
| Email sending (Resend), DKIM    | TXT   | `resend._domainkey` | value from Resend                                                  |
| Email sending (Resend), SPF     | TXT   | `send`              | `v=spf1 include:amazonses.com ~all` (from Resend)                  |
| Email sending (Resend), bounces | MX    | `send`              | `feedback-smtp.us-east-1.amazonses.com`, priority 10 (from Resend) |
| DMARC                           | TXT   | `_dmarc`            | `v=DMARC1; p=none; rua=mailto:hello@fursahhouse.com`               |
| Receiving hello@                | MX    | `@`                 | from your mail forwarding or mailbox provider (1.3)                |

- If DNS is on Cloudflare, set the Vercel records to **DNS only** (grey cloud).
- After two clean weeks, change DMARC to `p=quarantine`.

### 1.3 The hello@fursahhouse.com inbox **(approval: new service)**

The policies give this as the official contact, so it must receive mail before launch.

- **Free:** email forwarding from your registrar, Cloudflare Email Routing (if DNS is on
  Cloudflare), or ImprovMX's free plan. Each forwards hello@ to your personal inbox.
- **Paid alternative:** a real mailbox (for example Google Workspace or Zoho Mail; see Part 2).
- [ ] Send a test email to hello@fursahhouse.com and confirm it arrives.

### 1.4 Resend: email sending **(approval: new account)**

1. Create a Resend account (Free plan).
2. Go to **Domains → Add domain** → `fursahhouse.com`, region **North Virginia (us-east-1)**. Add
   the DNS records it shows (see 1.2) and wait for **Verified**.
3. Go to **API Keys → Create API key**. Name it "fursah-house-production", with permission
   **Sending access**, limited to the domain `fursahhouse.com`. Copy it once into your password
   manager; it goes into Vercel as `RESEND_API_KEY` and into Supabase SMTP (1.5, step 7).
4. Leave open and click tracking **off** for the domain. They would rewrite links and add
   tracking pixels, which the Privacy Policy doesn't cover.

### 1.5 Supabase: database, sign-in, storage **(approval: new project)**

1. **New project:** Free plan, name `fursah-house`, region **East US (North Virginia)**. Generate
   a strong database password and keep it in your password manager.
2. **Apply the schema without sample content**, from `fursah-house/`:
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```
   Never run `db reset` against production; it wipes data and loads the sample content.
3. **Check it** in the SQL editor. Expected results: `0`, `0`, `0`, `open`, `0`, and two rows:
   `drafts` false and `public-media` true.
   ```sql
   select count(*) from auth.users;
   select count(*) from public.founders;
   select count(*) from public.page_daily_stats;
   select registration from private.app_settings;
   select count(*) from private.invitations;
   select id, public from storage.buckets;
   ```
4. **Authentication → Sign In / Providers → Email:**
   - Email provider **on**
   - **Confirm email off** (the app verifies email itself)
   - **Secure email change on**
   - **Secure password change off**
   - Minimum password length **8**
   - Email OTP expiry **3600** seconds
5. **Authentication → URL Configuration:**
   - Site URL: `https://fursahhouse.com`
   - Redirect URLs: `https://fursahhouse.com/**` and `https://www.fursahhouse.com/**`
6. **Authentication → Email Templates.** Paste each file's HTML and set its subject:
   | Template             | Subject                                 | File                                     |
   | -------------------- | --------------------------------------- | ---------------------------------------- |
   | Magic Link           | Verify your email for Fursah House      | `supabase/templates/verify-email.html`   |
   | Change Email Address | Confirm your new email for Fursah House | `supabase/templates/email-change.html`   |
   | Reset Password       | Reset your Fursah House password        | `supabase/templates/reset-password.html` |
7. **Authentication → Emails → SMTP Settings → Enable custom SMTP:**
   - Host `smtp.resend.com`, port `465`, username `resend`
   - Password: the Resend API key
   - Sender email `hello@fursahhouse.com`, sender name `Fursah House`
8. **Authentication → Rate Limits:** emails sent per hour **60**. Leave the rest at their
   defaults.
9. **Authentication → Multi-Factor:** TOTP (authenticator app) **enabled**; phone **off**.
10. **Project Settings → API Keys.** Copy these for Vercel:
    - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
    - Publishable key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
    - Secret key → `SUPABASE_SECRET_KEY`

    The secret key is server-only: never add `NEXT_PUBLIC_` to it.

The Free plan pauses after a week without activity and has no backups. The daily jobs usually
keep it active, but Supabase doesn't promise that. See Part 2.

### 1.6 Code hosting and Vercel **(approval: new GitHub repository and Vercel project)**

1. Push the `fursah-house` repository to a **private** GitHub repository.
2. In Vercel, go to **Add New → Project** and import it (framework: Next.js, Node.js 24).
3. **Settings → Functions → Function Region:** **Washington, D.C., USA (iad1)**, next to the
   database.
4. **Settings → Environment Variables (Production).** Make the secrets **Sensitive**, and
   generate each random secret with `openssl rand -base64 48` (never reuse local values):

   | Name                                   | Value                                                  |
   | -------------------------------------- | ------------------------------------------------------ |
   | `NEXT_PUBLIC_SITE_URL`                 | `https://fursahhouse.com`                              |
   | `NEXT_PUBLIC_SUPABASE_URL`             | from 1.5, step 10                                      |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | from 1.5, step 10                                      |
   | `SUPABASE_SECRET_KEY`                  | from 1.5, step 10 (Sensitive)                          |
   | `RESEND_API_KEY`                       | from 1.4 (Sensitive)                                   |
   | `EMAIL_FROM`                           | `Fursah House <hello@fursahhouse.com>`                 |
   | `ADMIN_ALERT_EMAIL`                    | `hello@fursahhouse.com`                                |
   | `FINGERPRINT_SECRET`                   | random (Sensitive)                                     |
   | `APPEAL_LINK_SECRET`                   | random (Sensitive)                                     |
   | `CRON_SECRET`                          | random (Sensitive); Vercel Cron sends it automatically |
   | `ALLOW_INDEXING`                       | `false`                                                |
   | `NEXT_PUBLIC_GA_MEASUREMENT_ID`        | from 1.7 (or empty for no analytics)                   |

   Don't set `MAILPIT_URL` in Vercel; it's for local development only.

5. **Settings → Domains:** add `fursahhouse.com`, and `www.fursahhouse.com` redirecting to it.
   Add the DNS records Vercel shows (1.2) and wait for valid certificates.
6. **Settings → Deployment Protection:** keep **Standard Protection**, so preview deployments
   need a Vercel login.
7. **Plan:** Hobby's terms are for personal, non-commercial use. If Fursah House is commercial
   (you've said it's free at launch; confirm against Vercel's current terms), use Pro (Part 2).
8. Deploy. Check **Settings → Cron Jobs** lists two jobs:
   - `/api/cron/outbox` daily at 07:00 UTC
   - `/api/cron/maintenance` daily at 03:30 UTC

### 1.7 Google Analytics 4 **(approval: new account)**

Skip this section to launch without analytics: leave `NEXT_PUBLIC_GA_MEASUREMENT_ID` empty, and no
banner or Google code appears. In that case, remove the "Cookies and analytics" GA paragraphs
from the Privacy Policy.

1. analytics.google.com → **Admin → Create → Account**, named "Fursah House". Under data
   sharing, **untick every option**.
2. **Create property:** "Fursah House", time zone **(GMT-06:00) Central Time**, currency **USD**.
3. **Data streams → Web:** URL `https://fursahhouse.com`, stream name "fursahhouse.com".
   - Turn **Enhanced measurement off**. The app sends its own cleaned page views; enhanced
     measurement would send full URLs and outbound links.
   - Copy the **Measurement ID** (`G-…`) into Vercel.
4. **Admin → Data collection and modification → Data collection:**
   - **Google signals off**
   - **Granular location and device data collection off**, for all regions
5. **Admin → Data collection and modification → Data retention:** event data **14 months**.
   Turn "Reset user data on new activity" **off**.
6. **Admin → Account settings:** accept the **Data Processing Terms** (needed for visitors in the
   EU and UK).
7. **Admin → Product links:** link nothing (no Google Ads or other products).
8. **Admin → Custom definitions → Create custom dimension** (event scope), one each for
   `search_scope`, `has_query`, `filters_used`, `content_type`, `method` and `location`.
9. **Admin → Events:** mark `sign_up` and `respond_click` as **key events** (they appear after the
   first occurrence).
10. Redeploy in Vercel, since the ID is a build-time value.
11. Open the site, choose **Allow analytics**, and confirm the page view in **Reports → Realtime**.

The app sends:

- `page_view`, as a generalised path (for example `/founders/:founder`) and generic title
- `search`: scope, whether text was typed, and whether filters were used
- `select_content`: result type
- `sign_up`: when the email is verified
- `respond_click`: by link or email

### 1.8 First founder (#001) and first admin

1. Open `https://fursahhouse.com/join`, sign up with your own address and verify your email.
   You're Founder #001.
2. Make yourself an admin:
   ```sql
   insert into private.admin_users (user_id)
   select id from auth.users where lower(email) = 'you@example.com';
   ```
3. At `/admin/signin`, sign in and set up an authenticator app.
4. Share `https://fursahhouse.com/join` with your first founders. (Invitations are optional:
   switch registration to **Invitation only** in Admin → Settings to require them.)

### 1.9 Content and checks on the real site

- [ ] An Arabic proofread of the homepage hadith (Sahih al-Bukhari 2446) and فرصة, by a qualified
      reader.
- [ ] One full journey with a real inbox:
  - sign up → verify → publish (with a photo and links) → a visitor's view shows in Activity
  - report → admin decision → email → reconsideration
  - deletion request and cancellation
- [ ] **Cookie settings:** "No thanks" loads nothing from Google; "Allow analytics" shows a page
      view in Realtime.
- [ ] `/robots.txt` disallows everything, and pages carry `noindex`.
- [ ] `/api/health` returns `{"ok":true}`.
- [ ] Spot checks: iPhone Safari, Android Chrome, and VoiceOver through sign-up.

---

## Part 2: Optional upgrades

| Upgrade                           | Why                                                                   | Approx. cost               |
| --------------------------------- | --------------------------------------------------------------------- | -------------------------- |
| Supabase Pro                      | No pausing, daily backups kept 7 days, higher limits                  | ~$25/month                 |
| Supabase PITR add-on              | Restore to any moment in the last 7 days                              | ~$100/month on top of Pro  |
| Vercel Pro                        | Allows commercial use; cron as often as every minute (faster retries) | ~$20/month per seat        |
| Resend Pro                        | Above 3,000 emails a month or 100 a day                               | ~$20/month                 |
| Real mailbox for hello@           | Reply from hello@ directly rather than through forwarding             | ~$1–8/month                |
| Uptime monitor (e.g. UptimeRobot) | Alerts if `/api/health` fails; the free tier is enough                | Free                       |
| Error tracking (e.g. Sentry)      | Stack-trace alerts. A new processor, so add it to the Privacy Policy  | Free tier; paid ~$26/month |
| Lawyer review of the policies     | See 1.1                                                               | One-off                    |

Free monitoring worth doing:

- Vercel log alerts for 5xx responses, "Outbox delivery deferred" and "Account deletion deferred".
- A weekly check for failed emails:
  `select * from private.email_outbox where status = 'failed';`

---

## Part 3: Later switches (each needs approval)

- **Invitation-only registration:** Admin → Settings → Founder registration →
  **Invitation only** → Save. No deploy needed. Switch back the same way.
- **Enable indexing:** set `ALLOW_INDEXING=true` in Vercel, redeploy, then submit
  `https://fursahhouse.com/sitemap.xml` in Google Search Console.
