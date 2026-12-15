create table if not exists public.hive_records (
 path text primary key,
 etag text not null,
 metadata jsonb,
 payload text not null
);
alter table public.hive_records enable row level security;
revoke all on public.hive_records from anon, authenticated;
grant select, insert, update on public.hive_records to service_role;
