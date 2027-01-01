# Supabase Edge Functions

Customer and agent requests must not write directly to application tables or Storage.

## Implemented: create-print-job

Deploy `supabase/functions/create-print-job/index.ts` as the `create-print-job` Edge Function. It:
- Verifies the shop code against the bcrypt hash stored in `shop_settings`.
- Applies a server-side IP-hash rate limit (5 attempts per 10 minutes).
- Accepts document/photo and citizenship requests only; ID-card processing remains disabled until the A4 composition and preview workflow is implemented.
- Checks PDF/JPEG/PNG file signatures, declared MIME type, file size and file count.
- Parses PDFs server-side and counts actual pages (maximum 200 pages total).
- Reads current shop rates and calculates the total on the server.
- Stores originals only in the private `easy-print-private` bucket.
- Returns a one-time token containing the job ID and random tracking secret. Only the SHA-256 hash of the secret is stored.

### Required Edge Function secrets

Set these in Supabase Dashboard > Edge Functions > Secrets:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

The service-role key must never be added to Vercel, the browser, or GitHub.

### Deploy

After applying migrations 001, 002 and 003:
```sh
supabase functions deploy create-print-job --no-verify-jwt
```

The function deliberately does not require a Supabase user JWT because customers are anonymous. All privileged database/storage work uses the Edge Function's service-role secret. CORS is restricted to the production site and local development origins.

Do not accept real citizenship or identity documents until upload, deletion/retention, tracking, and security tests have been completed.

## Planned endpoints

### get-job-status
- Accept job ID and tracking secret.
- Compare the supplied secret with the stored hash.
- Return only status, safe status text, and amount due. Never return Storage paths or signed file URLs.

### owner-job-action
- Require a valid Supabase Auth user and an active owner_profiles row.
- Validate each allowed status transition.
- Write a minimal job_events audit row.

### agent-poll / agent-job-result
- Require a revocable, shop-scoped agent credential.
- Allow the agent to claim only approved jobs for its shop.
- Use short-lived file access.

### cleanup-expired-jobs
- Run on a server schedule and delete expired Storage objects and database records.
