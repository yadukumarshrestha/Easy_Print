# Supabase Edge Functions

This folder will contain the server-side API. Customer and agent requests must not write directly to application tables or Storage.

## Planned endpoints

### create-print-job
- Accept multipart form data from the customer page.
- Validate shop code, service type, options, file count, MIME signatures, and 10 MB per-file limit.
- Parse PDF files and count pages on the server.
- Validate the ID-card output and citizenship-paper file rules.
- Read active shop rates, calculate the amount on the server, upload to the private bucket, and create the job.
- Return a job ID and a high-entropy tracking secret once. Store only a hash of that secret.

### get-job-status
- Accept job ID and tracking secret.
- Compare the supplied secret with the stored hash using a safe server-side verification routine.
- Return only status, safe status text, and the amount due. Never return Storage paths or signed file URLs.

### owner-job-action
- Require a valid Supabase Auth user and an active owner_profiles row.
- Validate each allowed status transition.
- Support approve, reject, delete, mark printed, and retry.
- Write a minimal job_events audit row.

### agent-poll / agent-job-result
- Require a revocable, shop-scoped agent credential.
- Allow the agent to claim only approved jobs for its shop.
- Use short-lived file access; never expose the service-role key to the agent.
- Record print started, success, or a safe failure code.

### cleanup-expired-jobs
- Run on a server schedule.
- Delete expired objects from the private Storage bucket and then delete/mark corresponding database rows safely.
- Apply the retention rules in docs/SECURITY.md even when the shop PC is offline.

## Function implementation requirements

- Read service secrets only from Edge Function environment variables.
- Use strict CORS allowlists for deployed frontend origins.
- Apply request size limits and rate limits.
- Do not trust client-supplied page_count, unit price, total price, status, or storage path.
- Do not return stack traces, SQL errors, or private file details to customers.
- Do not log file content, personal identity data, or tracking secrets.
- Validate all state transitions and authorization on the server.
