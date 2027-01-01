-- Server-side customer upload protection.
-- Edge Functions use the service_role key; no browser policies are added.

create table if not exists public.upload_rate_limits (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists upload_rate_limits_ip_created_idx
  on public.upload_rate_limits (ip_hash, created_at desc);
alter table public.upload_rate_limits enable row level security;

create or replace function public.consume_upload_rate_limit(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  recent_count integer;
begin
  if p_ip_hash is null or length(p_ip_hash) <> 64 then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_ip_hash, 0));
  delete from public.upload_rate_limits
   where created_at < now() - interval '1 day';

  select count(*) into recent_count
    from public.upload_rate_limits
   where ip_hash = p_ip_hash
     and created_at > now() - interval '10 minutes';

  if recent_count >= 5 then
    return false;
  end if;

  insert into public.upload_rate_limits (ip_hash) values (p_ip_hash);
  return true;
end;
$$;

create or replace function public.verify_shop_code(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored_hash text;
begin
  if p_code is null or length(p_code) < 12 or length(p_code) > 128 then
    return false;
  end if;

  select shop_code_hash into stored_hash
    from public.shop_settings
   where id = 1 and is_accepting_jobs = true;

  if stored_hash is null then
    return false;
  end if;

  return extensions.crypt(p_code, stored_hash) = stored_hash;
end;
$$;

revoke all on function public.consume_upload_rate_limit(text) from public, anon, authenticated;
revoke all on function public.verify_shop_code(text) from public, anon, authenticated;
grant execute on function public.consume_upload_rate_limit(text) to service_role;
grant execute on function public.verify_shop_code(text) to service_role;
