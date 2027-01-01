-- Easy Print initial schema.
-- Review this migration before applying it to a hosted project.
-- No customer document data or secrets are seeded here.

create extension if not exists pgcrypto with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.owner_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role = 'owner'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.is_active_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.owner_profiles p
    where p.user_id = (select auth.uid())
      and p.role = 'owner'
      and p.is_active = true
  );
$$;

revoke all on function public.is_active_owner() from public;
grant execute on function public.is_active_owner() to authenticated;

create table if not exists public.shop_settings (
  id smallint primary key default 1 check (id = 1),
  shop_name text not null default 'Barahi Communication and Suppliers Pvt. Ltd.',
  shop_code_hash text not null,
  bw_rate numeric(10,2) not null default 0 check (bw_rate >= 0),
  color_rate numeric(10,2) not null default 0 check (color_rate >= 0),
  id_card_rate numeric(10,2) not null default 0 check (id_card_rate >= 0),
  citizenship_rate numeric(10,2) not null default 0 check (citizenship_rate >= 0),
  is_accepting_jobs boolean not null default true,
  payment_qr_path text,
  selected_printer text,
  updated_at timestamptz not null default now()
);

create table if not exists public.print_jobs (
  id uuid primary key default gen_random_uuid(),
  customer_token_hash text not null,
  service_type text not null check (service_type in ('document_photo', 'id_card', 'citizenship_paper')),
  color_mode text not null check (color_mode in ('bw', 'color')),
  duplex_mode text not null default 'simplex' check (duplex_mode in ('simplex', 'manual_duplex')),
  paper_size text not null default 'A4' check (paper_size in ('A4', 'A5', '4x6', 'card_85x54')),
  copies integer not null default 1 check (copies between 1 and 20),
  page_count integer not null check (page_count between 1 and 200),
  rate_per_side numeric(10,2) not null check (rate_per_side >= 0),
  total_price numeric(10,2) not null check (total_price >= 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'queued', 'printing', 'failed', 'completed')),
  owner_note text,
  failure_code text,
  approved_at timestamptz,
  print_started_at timestamptz,
  failed_at timestamptz,
  completed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists print_jobs_status_created_idx
  on public.print_jobs (status, created_at desc);
create index if not exists print_jobs_expiry_idx
  on public.print_jobs (expires_at)
  where expires_at is not null;

create table if not exists public.job_files (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.print_jobs(id) on delete cascade,
  storage_path text not null unique,
  file_role text not null default 'document'
    check (file_role in ('document', 'photo', 'id_front', 'id_back', 'processed_output', 'citizenship')),
  original_name text not null,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  page_count integer not null default 1 check (page_count between 1 and 200),
  created_at timestamptz not null default now()
);

create index if not exists job_files_job_id_idx on public.job_files (job_id);

create table if not exists public.job_events (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.print_jobs(id) on delete cascade,
  actor_type text not null check (actor_type in ('customer', 'owner', 'agent', 'system')),
  event_type text not null,
  safe_message text,
  created_at timestamptz not null default now()
);

create index if not exists job_events_job_created_idx
  on public.job_events (job_id, created_at desc);

drop trigger if exists shop_settings_set_updated_at on public.shop_settings;
create trigger shop_settings_set_updated_at
before update on public.shop_settings
for each row execute function public.set_updated_at();

drop trigger if exists print_jobs_set_updated_at on public.print_jobs;
create trigger print_jobs_set_updated_at
before update on public.print_jobs
for each row execute function public.set_updated_at();

alter table public.owner_profiles enable row level security;
alter table public.shop_settings enable row level security;
alter table public.print_jobs enable row level security;
alter table public.job_files enable row level security;
alter table public.job_events enable row level security;

-- Owners can read only their own profile. Profile creation is an out-of-band admin action.
drop policy if exists owner_profiles_read_self on public.owner_profiles;
create policy owner_profiles_read_self
on public.owner_profiles for select
to authenticated
using (user_id = (select auth.uid()) and is_active = true);

drop policy if exists shop_settings_owner_read on public.shop_settings;
create policy shop_settings_owner_read
on public.shop_settings for select
to authenticated
using ((select public.is_active_owner()));

drop policy if exists shop_settings_owner_update on public.shop_settings;
create policy shop_settings_owner_update
on public.shop_settings for update
to authenticated
using ((select public.is_active_owner()))
with check ((select public.is_active_owner()));

drop policy if exists print_jobs_owner_read on public.print_jobs;
create policy print_jobs_owner_read
on public.print_jobs for select
to authenticated
using ((select public.is_active_owner()));

drop policy if exists print_jobs_owner_update on public.print_jobs;
create policy print_jobs_owner_update
on public.print_jobs for update
to authenticated
using ((select public.is_active_owner()))
with check ((select public.is_active_owner()));

drop policy if exists print_jobs_owner_delete on public.print_jobs;
create policy print_jobs_owner_delete
on public.print_jobs for delete
to authenticated
using ((select public.is_active_owner()));

drop policy if exists job_files_owner_read on public.job_files;
create policy job_files_owner_read
on public.job_files for select
to authenticated
using ((select public.is_active_owner()));

drop policy if exists job_files_owner_delete on public.job_files;
create policy job_files_owner_delete
on public.job_files for delete
to authenticated
using ((select public.is_active_owner()));

drop policy if exists job_events_owner_read on public.job_events;
create policy job_events_owner_read
on public.job_events for select
to authenticated
using ((select public.is_active_owner()));

-- All customer and agent mutations are intentionally server-side only at this stage.
-- Do not add anon table policies. Service-side functions will validate every request.

-- Create a private bucket with a strict upload limit. Storage object policies below
-- allow active owners to read/delete only; service-side functions handle uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'easy-print-private',
  'easy-print-private',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png'];

drop policy if exists easy_print_owner_read_objects on storage.objects;
create policy easy_print_owner_read_objects
on storage.objects for select
to authenticated
using (
  bucket_id = 'easy-print-private'
  and (select public.is_active_owner())
);

drop policy if exists easy_print_owner_delete_objects on storage.objects;
create policy easy_print_owner_delete_objects
on storage.objects for delete
to authenticated
using (
  bucket_id = 'easy-print-private'
  and (select public.is_active_owner())
);

-- No public/anon Storage policies are created.
