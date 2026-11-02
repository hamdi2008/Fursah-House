// Local development only: makes an existing account an admin.
//   npm run admin:grant -- someone@example.com
// In production, run the same INSERT in the Supabase SQL editor (admin membership is never
// grantable from the app). The admin then sets up two-step sign-in at /admin/signin.
import { execFileSync } from "node:child_process";

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!/^[^\s@'"\\]+@[^\s@'"\\]+\.[^\s@'"\\]+$/.test(email)) {
  console.error("Usage: npm run admin:grant -- someone@example.com");
  process.exit(1);
}
const sql = `insert into private.admin_users (user_id)
  select id from auth.users where lower(email) = '${email}'
  on conflict do nothing
  returning user_id`;
const out = execFileSync(
  "npx",
  ["supabase", "db", "query", "--local", "--output-format", "json", sql],
  {
    encoding: "utf8",
  },
);
console.log(out.includes("user_id") ? `${email} is an admin.` : `No account found for ${email}.`);
