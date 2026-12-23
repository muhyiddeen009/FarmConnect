create table if not exists public.farm_workspaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{"crops":[],"inventory":[],"orders":[]}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint farm_workspaces_data_shape check (
    jsonb_typeof(data) = 'object'
    and coalesce(jsonb_typeof(data -> 'crops') = 'array', false)
    and coalesce(jsonb_typeof(data -> 'inventory') = 'array', false)
    and coalesce(jsonb_typeof(data -> 'orders') = 'array', false)
  )
);

alter table public.farm_workspaces enable row level security;

drop policy if exists "Farmers can read their own workspace" on public.farm_workspaces;
create policy "Farmers can read their own workspace"
  on public.farm_workspaces for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select auth.jwt() ->> 'aal') = 'aal2'
  );

drop policy if exists "Farmers can create their own workspace" on public.farm_workspaces;
create policy "Farmers can create their own workspace"
  on public.farm_workspaces for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select auth.jwt() ->> 'aal') = 'aal2'
  );

drop policy if exists "Farmers can update their own workspace" on public.farm_workspaces;
create policy "Farmers can update their own workspace"
  on public.farm_workspaces for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select auth.jwt() ->> 'aal') = 'aal2'
  )
  with check (
    (select auth.uid()) = user_id
    and (select auth.jwt() ->> 'aal') = 'aal2'
  );

grant select, insert, update on public.farm_workspaces to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'farm_workspaces'
  ) then
    alter publication supabase_realtime add table public.farm_workspaces;
  end if;
end
$$;
