# Testing the whole MVP locally

## Start

```bash
colima start --cpu 4 --memory 6 --vm-type vz
npm run db:start          # local Supabase; Mailpit (all emails) at http://127.0.0.1:54324
npm run db:reset          # fresh database with "(sample)" seed content
npm run dev               # http://localhost:3000
```

Automated suite: `npm run check && npm run test:db && npm run build && CI=1 npx playwright test`.

## 1. Visitor

- A consent banner asks about analytics on the first public page. **No thanks** loads nothing from Google. **Allow analytics** loads Google's script; the local ID `G-LOCALTEST1` in `.env.local` isn't a real property, so no data is stored anywhere. Remove that line for no banner. **Cookie settings** in the footer shows the choice again.

- Home (`/`): search and filter Explore, and open a founder, a project and an opportunity.
- On an opportunity, click Respond. Paused or closed opportunities show no Respond button.
- Use "Report it" on any page (no account needed). Reports from the same connection are merged and rate limited.

## 2. Founder

1. `/join` → tick "I’m 18 or older" → sign up → open the link in Mailpit (http://127.0.0.1:54324) → **Verify my email**. Registration is open; `LOCAL-INVITE` only matters if an admin switches it to invitation-only.
2. Onboarding: name and bio → a project, an opportunity, or both → preview → **Publish my page**.
3. `/dashboard`:
   - Edits autosave as unpublished changes until you press **Publish changes**.
   - Try a second tab to see the conflict warning.
   - Upload a photo or logo.
   - Set an opportunity to Open, Paused or Closed.
   - Unpublish an item.
   - Use an alternative response email (confirm it in Mailpit).
4. A link through a shortener (e.g. `bit.ly/x`) holds the item for review.
5. Settings:
   - change email or password
   - hide everything
   - **Delete account** (an email arrives with the deletion date; you can cancel)

## 3. Admin

1. Sign up a second account, then `npm run admin:grant -- that@email`.
2. `/admin/signin`: password, then set up an authenticator app (scan the QR code or type the key in).
3. Overview, then Founders, Projects and Opportunities (search, filters).
4. Reports & Moderation: open a report → Mark In review → **Remove content**. Note "Also mark resolved" and the live email preview.
5. Check Mailpit: the founder email contains the reason and a **Request reconsideration** link; the admin alert contains a link only.
6. Restore. Release a held item.
7. On a founder page:
   - **Remove profile** hides the profile and items; the account stays active.
   - **Restrict account** and **Reinstate**.
8. Settings & Activity:
   - **Invitations:** create one, copy the link, and use it in a private window; then revoke one.
   - **Founder registration:** switch to **Open to everyone**, and `/join` no longer asks for a code. Switch back.
   - Change alert settings, use **Sign out other sessions**, **Download CSV**.

## 4. Reconsideration

1. As the founder, open the email link (or use the dashboard's "Ask us to reconsider") and send a request.
2. As the admin, use the Reconsideration tab → **Start review** → **Uphold**.
3. As the founder, revisit the link and send the one **new-information** request.
4. As the admin, **Reverse** it; the content returns and the founder is emailed. Restore and remove an item again before deciding, and Reverse is blocked.

## 5. Deletion and retention

- Request deletion, then fast-forward the grace period:
  ```bash
  npx supabase db query --local "update public.founders set deletion_requested_at = now() - interval '31 days' where id = (select id from auth.users where email = 'you@example.test')"
  ```
- Run the daily job:
  ```bash
  curl -H "Authorization: Bearer $(grep CRON_SECRET .env.local | cut -d= -f2)" localhost:3000/api/cron/maintenance
  ```
  The account is gone and a final email arrives.

## 6. Accessibility

- Keyboard only: Tab to "Skip to content", work through the dialogs and the editors, and press Esc to close dialogs.
- macOS VoiceOver (Cmd+F5) through sign-up and the admin decision dialog.
- Reduce motion (System Settings → Accessibility → Display), then reload the home page.
- 320px wide in browser devtools: nothing should scroll sideways.
