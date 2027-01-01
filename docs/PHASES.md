# Implementation phases

## Phase 1 — Repository foundation
- [x] Initialize repository and project documentation.
- [x] Add initial database schema and RLS baseline.
- [x] Add customer/admin frontend shells.
- [x] Add Windows printer discovery skeleton.
- [ ] Run local setup checks and review the migration before deployment.

## Phase 2 — Supabase setup
- [x] Create Supabase project.
- [x] Apply initial schema and verify RLS/private bucket.
- [x] Create the first owner account manually.
- [ ] Configure Edge Function secrets and deploy functions.

## Phase 3 — Customer flow
- [x] Shop-code validation and secure document/citizenship upload endpoint (pending deployment and SQL migration).
- [x] PDF page counting and image signature validation (pending live tests).
- [x] Server-side price calculation (pending live tests).
- [ ] Secure job status tracking endpoint.
- [ ] ID-card crop/rotation/preview and final A4 output.
- [ ] Retention and end-to-end acceptance tests.

## Phase 4 — Owner dashboard
- [x] Owner login and protected job queue interface.
- [x] Private signed previews for PDF/JPEG/PNG job files.
- [x] Approve/reject, retry failed job, and Printed OK status actions.
- [x] Realtime subscription with polling fallback.
- [ ] Storage-aware delete/retention actions.
- [ ] Rate, shop code, printer, and QR settings.
- [ ] Daily summary and sound notification.
- [ ] End-to-end acceptance test after customer upload functions are deployed.

## Phase 5 — Windows print agent
- [ ] Secure pairing and job polling.
- [ ] Select from Windows-installed printers.
- [ ] PDF/image printing and B&W/color.
- [ ] Manual-duplex pause/flip/resume workflow.
- [ ] Retry handling and local temporary-file cleanup.

## Phase 6 — Operations and launch
- [ ] Scheduled cloud cleanup and retention tests.
- [ ] Payment QR display (owner verifies payment in their own wallet/bank app).
- [ ] QR generation and print-ready sign.
- [ ] Mobile, security, and real-printer acceptance tests.
- [ ] Deploy only after all security checks pass.
