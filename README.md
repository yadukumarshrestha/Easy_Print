# Easy Print

A QR-based print ordering system for Barahi Communication and Suppliers Pvt. Ltd.

Customers scan the shop QR code, choose a print service, upload documents or photos, select print options, and receive a tracking token. The shop owner reviews jobs in a private dashboard and sends approved jobs to a Windows computer connected to any printer installed in Windows.

## Project status

**Stage: foundation / Phase 1.** This repository is being built from the beginning. The initial scaffold documents the architecture and security boundaries; live Supabase credentials, database deployment, payment verification, and actual printer execution are not configured yet.

## Planned components

- web/ — customer upload page and owner dashboard (mobile-first static frontend).
- supabase/ — database migration, private Storage bucket, and Edge Functions.
- agent/ — Windows print agent that discovers installed printers and handles print jobs.
- docs/ — setup, security, operations, and testing notes.

## Core workflow

1. Customer scans the shop QR and enters the shop code.
2. Customer selects Document / Photo, ID Card, or Citizenship Paper.
3. Customer uploads supported files (PDF, JPG, or PNG; maximum 10 MB per file).
4. Customer chooses B&W or color, copies, paper size, and simplex or manual-duplex printing where applicable.
5. The server validates files, counts pages, reads current shop rates, and calculates the price. Browser values are never trusted.
6. A random job ID and tracking secret are returned. The customer uses them to check status.
7. An authenticated owner approves or rejects the job. Approved jobs are sent to the shop computer's print agent.
8. The owner confirms successful printing. Temporary customer files are deleted according to the retention policy.

## Security principles

- Supabase Storage is private; customer files are never exposed through public URLs.
- The browser contains only the Supabase project URL and anon/publishable key. Never place a service-role key or other secret in frontend code.
- Customer operations go through server-side Edge Functions with strict validation and rate limiting.
- Owner access is invite-only; public owner registration is not part of the design.
- RLS is enabled on application tables. Owner access is limited to authorized owner profiles.
- Do not log document contents, customer secrets, or unnecessary personal information.
- The Windows agent stores its own pairing credential locally and must not use the Supabase service-role key.

## Development prerequisites

- Node.js LTS (for frontend tooling and Supabase CLI workflows)
- Supabase account and CLI
- Windows 10/11 shop computer
- Python 3.11+ for the Windows print agent
- A PDF viewer/print helper such as SumatraPDF (to be configured after printer testing)

## Getting started

1. Read docs/ARCHITECTURE.md and docs/SECURITY.md.
2. Create a Supabase project and keep its database password private.
3. Copy web/config.example.js to web/config.js and add only the project URL and anon/publishable key after the database foundation is ready.
4. Review the SQL migration in supabase/migrations/ before applying it.
5. Follow the setup guides as they are added.

## Local preview

The first frontend scaffold is plain HTML/CSS/JavaScript and can be previewed by opening web/index.html. Supabase-powered submission will remain disabled until configuration and Edge Functions are deployed.

## Important

This project handles customer identity documents. Do not deploy it publicly until the private bucket, RLS, Edge Function validation, owner authentication, retention cleanup, and print-agent authentication have all been tested. Do not upload real citizenship or ID documents during development.

## License

All rights reserved unless a license is added by the repository owner.
