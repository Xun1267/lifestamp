-- Create your confirmed password account in Authentication → Users first.
-- Replace the placeholder below with that account's User UID before running.
begin;

create table if not exists public.shelf_cloud (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  payload jsonb not null default '{"works":[],"editions":[],"readingRecords":[],"readingBlocks":[],"screenings":[]}'::jsonb,
  check (jsonb_typeof(payload) = 'object')
);

create table if not exists public.shelf_cloud_signal (
  owner_id uuid primary key references public.shelf_cloud(owner_id) on delete cascade,
  revision integer not null default 0
);

alter table public.shelf_cloud enable row level security;
alter table public.shelf_cloud_signal enable row level security;
revoke all on public.shelf_cloud, public.shelf_cloud_signal from anon, authenticated;
grant select on public.shelf_cloud, public.shelf_cloud_signal to authenticated;
grant update (payload, revision) on public.shelf_cloud to authenticated;

drop policy if exists shelf_read_owner on public.shelf_cloud;
create policy shelf_read_owner on public.shelf_cloud for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists shelf_write_owner on public.shelf_cloud;
create policy shelf_write_owner on public.shelf_cloud for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
drop policy if exists shelf_signal_owner on public.shelf_cloud_signal;
create policy shelf_signal_owner on public.shelf_cloud_signal for select to authenticated using ((select auth.uid()) = owner_id);

create or replace function public.notify_shelf_cloud()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.shelf_cloud_signal (owner_id, revision)
  values (new.owner_id, new.revision)
  on conflict (owner_id) do update set revision = excluded.revision;
  return new;
end;
$$;
revoke execute on function public.notify_shelf_cloud() from public, anon, authenticated;

drop trigger if exists shelf_cloud_changed on public.shelf_cloud;
create trigger shelf_cloud_changed after insert or update on public.shelf_cloud
for each row execute function public.notify_shelf_cloud();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shelf_cloud_signal'
  ) then
    alter publication supabase_realtime add table public.shelf_cloud_signal;
  end if;
end;
$$;

insert into public.shelf_cloud (owner_id) values ('41a0a2f0-f441-49e5-bef0-c5691011d8a2'::uuid)
on conflict (owner_id) do nothing;
commit;
