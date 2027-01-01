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


## Local owner invitation setup (Windows)

The first owner invitation currently needs a local callback page. The repository includes an invitation/password setup handler in web/admin.html and web/admin.js.

1. Download the repository ZIP from GitHub and extract it on the Windows computer that will open the invitation email.
2. In Supabase Dashboard, open Project Settings > API Keys. Copy the project's publishable key (or legacy anon key). Do not copy the secret/service_role key.
3. In the extracted project, copy web/config.example.js to web/config.js.
4. Edit web/config.js and set:
   - supabaseUrl: https://ipuqkwtvqvowdccyvrod.supabase.co
   - anonKey: your publishable/anon key
   Keep config.js on your computer; it is excluded from Git.
5. Open PowerShell in the extracted Easy_Print/web folder and run:
   
       py -m http.server 5500

6. Keep that terminal open. Visit http://localhost:5500/admin.html once to confirm the owner page loads.
7. In Supabase Dashboard, open Authentication > URL Configuration:
   - Site URL: http://localhost:5500
   - Additional Redirect URLs: http://localhost:5500/** and http://127.0.0.1:5500/**
   Save changes.
8. In Authentication > Users, locate the pending invitation for the exact owner email. Use the resend-invitation option if available. If it cannot be resent, delete only that unconfirmed pending invite user, then use Add user > Send invitation again.
9. Open the newest invitation email on the same Windows computer where the local server is running. Click the link once, promptly. It should land on localhost:5500 and forward the auth callback to admin.html, where the owner can set a password.
10. After the password is set, open Authentication > Users and copy that user's UUID. Run the owner_profiles insert query from this setup guide.

Important:
- localhost only works on the computer running the local server. If the email link opens on a phone or another computer, it will not reach this local page.
- The invite token is one-time-use and expires according to the project's Email OTP Expiration setting (one hour by default).
- Do not share the invitation URL, token, password, anon key, or any secret key in chat or screenshots.
