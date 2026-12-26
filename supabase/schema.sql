-- Shared storage for the Disneyland Paris family trip planner.
-- Run this in Supabase Dashboard -> SQL Editor.
-- Access is restricted to users explicitly added to public.trip_members.

create table if not exists public.trip_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('admin','member')),
  added_at timestamptz not null default now()
);

create table if not exists public.trip_data (
  trip_id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create or replace function public.is_trip_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.trip_members
    where user_id = auth.uid()
  );
$$;

alter table public.trip_members enable row level security;
alter table public.trip_data enable row level security;

drop policy if exists "Members can read their own membership" on public.trip_members;
create policy "Members can read their own membership"
on public.trip_members for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Trip members can read shared trip data" on public.trip_data;
create policy "Trip members can read shared trip data"
on public.trip_data for select
to authenticated
using (public.is_trip_member());

drop policy if exists "Trip members can create shared trip data" on public.trip_data;
create policy "Trip members can create shared trip data"
on public.trip_data for insert
to authenticated
with check (public.is_trip_member());

drop policy if exists "Trip members can update shared trip data" on public.trip_data;
create policy "Trip members can update shared trip data"
on public.trip_data for update
to authenticated
using (public.is_trip_member())
with check (public.is_trip_member());

grant usage on schema public to authenticated;
grant select on public.trip_members to authenticated;
grant select, insert, update on public.trip_data to authenticated;

-- After inviting each family member in Supabase Authentication -> Users,
-- add them to this allowlist using their actual auth user IDs:
-- insert into public.trip_members (user_id, email, role)
-- values ('AUTH-USER-UUID-HERE', 'person@example.com', 'admin');
