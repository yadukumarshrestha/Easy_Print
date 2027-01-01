# Security baseline

This application may handle citizenship papers and identity-card images. Treat every upload as confidential.

## Secrets

- Never commit database passwords, service-role keys, agent pairing secrets, customer tracking secrets, or private signing keys.
- The browser may use only the Supabase project URL and anon/publishable key.
- The service-role key exists only in Supabase Edge Function secrets.
- The Windows agent gets a separate scoped pairing credential in a local config file excluded from Git.
- Never ask customers to enter wallet PINs, bank passwords, OTPs, or other payment credentials.

## Access control

- Keep the Storage bucket private.
- Enable RLS on every application table.
- Do not provide anonymous table select/insert/update/delete policies.
- Customer upload, tracking, and status changes go through server functions that validate the request.
- Owners are invited manually. Do not expose public owner registration.
- Verify owner identity and active owner profile on every privileged Edge Function request.
- Agent credentials must be revocable and scoped to the shop computer.

## Upload validation

- Enforce a 10 MB maximum per file and a small maximum file count.
- Allow PDF, JPEG, and PNG only.
- Check both declared MIME type and file signature. Do not trust the filename extension.
- Parse PDFs on the server to count actual pages and reject encrypted, malformed, or excessive-page documents.
- Treat browser page counts and prices as untrusted.
- Do not make original or processed files public.

## Tracking

- Use an unguessable job identifier and a separate cryptographically random tracking secret.
- Store only a strong hash of the tracking secret.
- A tracking request must provide both values; limit failed attempts.
- Never put tracking secrets in analytics, logs, or support screenshots.

## Retention

- Rejected jobs are eligible for immediate deletion.
- Pending jobs older than one hour are eligible for deletion.
- After successful printing, delete after owner confirmation or the configured 30-minute grace period.
- Failed jobs are retained only for the retry window (up to one hour after failure).
- Owner may delete a job immediately.
- A scheduled cloud cleanup must work even when the shop computer is offline.
- Delete both Storage objects and database records; remove temporary local files after the job is finished or expires.

## Logging and incident handling

- Log job IDs, action names, timestamps, and safe error codes only.
- Do not log document bytes, customer names, citizenship numbers, tracking secrets, or full request bodies.
- Keep an owner-visible audit trail for approval, rejection, print, retry, and deletion actions.
- If an agent credential is exposed, revoke it and pair the shop computer again.
