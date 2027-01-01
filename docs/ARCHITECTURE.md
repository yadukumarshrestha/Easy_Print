# Easy Print architecture

## Components

### Customer web page
A static, mobile-first page opened from the shop QR code. It collects the shop code, service type, files, print mode, color mode, copies, and paper size. The browser may validate obvious input errors, but it must never determine the authoritative page count or price.

### Supabase backend
Supabase Postgres stores shop settings, authorized owner profiles, jobs, file metadata, and a minimal audit trail. A private Storage bucket holds uploaded files. Edge Functions validate customer requests, verify the shop code, inspect uploads, calculate prices, create tracking credentials, and expose only narrowly scoped status/actions. Owner dashboard reads and writes are protected by authentication and RLS.

### Owner dashboard
An authenticated, invite-only page for reviewing jobs, viewing permitted previews, approving/rejecting work, selecting printer settings, retrying failed jobs, marking jobs printed, and viewing daily totals. No public owner signup.

### Windows print agent
A Python program on the shop computer. It discovers printer names from Windows printer drivers and reports the available devices. A later phase will add authenticated job polling, secure download to a temporary folder, PDF/image preparation, print submission, and manual-duplex prompts. It must not contain a Supabase service-role key.

## Job flow

1. Customer opens the QR URL and enters the shop code.
2. Browser submits files and requested options to a server-side Edge Function.
3. Server checks shop code, file count, MIME signatures, size limits, and service-specific rules.
4. Server counts PDF pages (images count as one page), reads current rates, and computes the authoritative price.
5. Server uploads to the private bucket and inserts the job and file metadata in one controlled workflow.
6. Customer receives an opaque job ID plus a random tracking secret. Only a hash of the secret is stored.
7. Owner signs in and approves or rejects the job.
8. The agent securely claims approved jobs and downloads files using short-lived authorization.
9. Owner confirms print success. The system applies the configured deletion policy.

## Print assumptions

- The shop computer can use any printer installed in Windows; printer models are not hardcoded.
- Color and black-and-white are print options.
- Duplex is manual. The agent must pause between sides and show clear paper-flip instructions; it must not assume automatic duplex hardware.
- A card-sized ID is prepared to 85.6 × 54 mm. A two-sided ID card workflow places front and back on one A4 page, top and bottom. The final server-validated output is one page.
- Citizenship paper is fitted to A4 width with its aspect ratio preserved.
- SumatraPDF may be used for predictable PDF printing after a real printer test.

## Deployment boundaries

The frontend can be hosted as static files. Supabase holds database, private Storage, and server functions. The Windows agent runs only on the shop computer. Keep development, staging, and production credentials separate.
