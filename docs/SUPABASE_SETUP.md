# Supabase project setup

This guide is for the first backend setup. Do not upload real customer identity documents during setup or testing.

## Free plan notes (checked 1 January 2027)

The public Supabase Free plan currently lists:
- 500 MB database per project
- 1 GB file storage
- 5 GB egress and 5 GB cached egress
- 50,000 monthly active users
- Up to 2 active free projects
- Free projects may pause after about one week with too little database activity
- Automatic database backups are not included in the Free plan

A paused project retains its data and settings and can be resumed from the Supabase Dashboard. Activity may help avoid pausing, but does not guarantee it will stay active. Because the Free plan has no automatic backups, keep customer files only for the minimum required retention period and do not treat it as a long-term document archive. Free plan availability and quotas can change; check the official pricing page before relying on a limit.

Official references:
- https://supabase.com/pricing
- https://supabase.com/docs/guides/platform/free-project-pausing

## Create the project

1. Open https://supabase.com/dashboard and sign in.
2. Create a new project in an organization on the Free plan.
3. Use the project name easy-print.
4. Choose a nearby supported region with reliable latency for Nepal (compare Mumbai and Singapore in the dashboard).
5. Set a strong database password. Save it in a password manager; never commit it or paste it into chat.
6. Wait for the database to finish provisioning.

## Apply the database migration

1. Open the project SQL Editor.
2. Open the repository file supabase/migrations/202701010001_initial_schema.sql.
3. Review it, then paste and run the full SQL in the SQL Editor.
4. Confirm the tables exist: owner_profiles, shop_settings, print_jobs, job_files, and job_events.
5. In Storage, confirm the easy-print-private bucket exists and is marked private.
6. Do not create public access policies for the bucket or tables.

## Add the first owner

1. In Authentication > Users, invite the shop owner's email or create the account manually.
2. Copy the new user's UUID from the Users page.
3. In SQL Editor, insert the UUID into owner_profiles. Replace the placeholder only inside the SQL Editor:

   insert into public.owner_profiles (user_id, role, is_active)
   values ('REPLACE_WITH_AUTH_USER_UUID', 'owner', true);

4. Confirm the owner can sign in only after the dashboard authentication module is implemented.

Do not enable public sign-ups for the owner dashboard.

## Initialize shop settings

Choose a shop code that is not easy to guess. Do not use the phone number, address, or a short sequence such as 1234. Store only its password hash using pgcrypto.

Run this SQL in the Supabase SQL Editor after replacing the placeholder shop code and setting the actual rates:

   insert into public.shop_settings (
     id, shop_code_hash, bw_rate, color_rate, id_card_rate, citizenship_rate
   )
   values (
     1,
     extensions.crypt('REPLACE_WITH_A_LONG_RANDOM_SHOP_CODE', extensions.gen_salt('bf')),
     0,
     0,
     0,
     0
   );

The zero rates are placeholders. Set real rates only after agreeing on the price per printed side with the shop owner. Never put the raw shop code in Git.

## Frontend configuration

1. Copy web/config.example.js to web/config.js.
2. Add the Supabase project URL and anon/publishable key only after the Edge Functions are deployed.
3. The anon/publishable key is public by design, but database RLS and function validation must still be correct.
4. Never paste the service_role key into config.js, HTML, JavaScript, or a customer computer.

## Important production warning

Do not go live yet. Customer upload, job status, owner authentication, agent pairing, scheduled cleanup, and real printer operations are not implemented in this foundation commit. Those are later phases and must be tested before real documents are accepted.


## Vercel deployment and owner invitation setup

The customer page and owner invitation callback are served from the production Vercel domain. No local web server is required.

Production URL:
- Customer page: https://easy-print-ten.vercel.app/
- Owner page: https://easy-print-ten.vercel.app/admin.html

### Vercel environment variables

The Vercel project is connected to GitHub repository `yadukumarshrestha/Easy_Print`, with project root `web/`.

Set these project environment variables in Vercel > Project > Settings > Environment Variables:

| Name | Value | Environments |
| --- | --- | --- |
| `SUPABASE_URL` | `https://ipuqkwtvqvowdccyvrod.supabase.co` | Production, Preview, Development |
| `SUPABASE_ANON_KEY` | Supabase publishable key (or legacy anon key) | Production, Preview, Development |

The URL variable is already configured by the project setup. Add the publishable/anon key in Vercel. This key is intended for browser use and is protected by Supabase RLS. Never add a Supabase secret/service_role key to this variable or any client-visible configuration.

After changing environment variables, redeploy the project so the new deployment receives them. The site reads them through `/api/config.js`; the browser does not need a committed config file.

### Supabase Auth redirect URLs

In Supabase Dashboard > Authentication > URL Configuration, set:

- Site URL: `https://easy-print-ten.vercel.app`
- Additional Redirect URL: `https://easy-print-ten.vercel.app/**`
- Additional Redirect URL: `https://easy-print-ten.vercel.app/admin.html`

Remove stale `http://localhost:3000` and any other local URLs that were added for this production app.

When Supabase sends an invitation to the Site URL, the root page detects the one-time auth callback and forwards its fragment to `admin.html`. The owner page completes the invitation by allowing the invited user to set a password.

### Send a fresh owner invitation

1. Open Supabase Dashboard > Authentication > Users.
2. Find the unconfirmed pending invitation for the owner email.
3. Resend the invitation. If it cannot be resent, remove only that pending unconfirmed invitation and create it again with Add user > Send invitation.
4. Open the newest invitation email and click its link promptly.
5. It should open the Easy Print Vercel domain, then the owner setup page. Set a strong password there.
6. Copy the invited user's UUID from Authentication > Users.
7. Run this SQL in Supabase SQL Editor, replacing the placeholder email:

   ```sql
   insert into public.owner_profiles (user_id, role, is_active)
   select id, 'owner', true
   from auth.users
   where email = 'OWNER_EMAIL'
   on conflict (user_id)
   do update set role = 'owner', is_active = true;
   ```

8. Open `https://easy-print-ten.vercel.app/admin.html` and sign in.

### Invitation troubleshooting

- `otp_expired`: resend the invitation and use only the newest email link once.
- Redirecting to `localhost:3000`: the Supabase Site URL or invitation Redirect URL still points to localhost; change it to the Vercel production URL above.
- Owner page says the publishable key is missing: add `SUPABASE_ANON_KEY` to Vercel and redeploy.
- Owner account not authorized: run the owner_profiles SQL query after the invite has been accepted.

Important: customer uploads, the owner job queue, agent pairing, and print execution are not production-ready yet. Do not accept real identity documents until the later phases are implemented and security-tested.


## Deploy secure customer upload

1. In Supabase SQL Editor, run `supabase/migrations/202701010003_customer_upload_security.sql`.
2. In Supabase Dashboard > Edge Functions > Secrets, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Use the project's service-role/secret key only here. Never put it in Vercel or browser code.
3. Deploy the function from the repository root with Supabase CLI:
   `supabase functions deploy create-print-job --no-verify-jwt`
4. The customer page calls `/functions/v1/create-print-job` automatically through its runtime configuration.
5. Ensure the single `shop_settings` row exists and its rates are correct. The shop code must be a long random value (at least 12 characters); only its bcrypt hash is stored.
6. Test only with non-sensitive sample PDFs and images. Do not use real citizenship or identity documents until status tracking, deletion/retention, and end-to-end tests are complete.

The upload endpoint currently supports document/photo and citizenship jobs. ID-card uploads are deliberately disabled until the front/back A4 composition and preview feature is implemented.
