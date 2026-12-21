-- Append-only snapshots. The domain FK also removes pages when premium is revoked.
create table if not exists public.dashboard_page_versions (
 dashboard_id uuid not null references public.custom_dashboard_domains(id) on delete cascade,
 revision integer not null check(revision>0),
 published boolean not null,
 author text not null,
 created_at timestamptz not null default now(),
 book jsonb not null check(jsonb_typeof(book)='object'),
 primary key(dashboard_id,revision)
);
create index if not exists dashboard_published_pages on public.dashboard_page_versions(dashboard_id,revision desc) where published;
create table if not exists public.dashboard_page_events (
 dashboard_id uuid not null references public.custom_dashboard_domains(id) on delete cascade,
 actor text not null, page_id text not null, item text not null,
 updated_at timestamptz not null default now(), hits bigint not null default 1,
 primary key(dashboard_id,actor,page_id,item)
);
alter table public.dashboard_page_versions enable row level security;
alter table public.dashboard_page_events enable row level security;
revoke all on public.dashboard_page_versions,public.dashboard_page_events from public,anon,authenticated;
grant select,insert on public.dashboard_page_versions to service_role;
grant select,insert,update,delete on public.dashboard_page_events to service_role;
create or replace function public.dashboard_visit(d uuid,a text,p text) returns void
language sql security invoker set search_path='' as $$
 insert into public.dashboard_page_events as e (dashboard_id,actor,page_id,item) values(d,a,p,'visit')
 on conflict(dashboard_id,actor,page_id,item) do update set hits=e.hits+1,updated_at=now();
$$;
revoke all on function public.dashboard_visit(uuid,text,text) from public,anon,authenticated;
grant execute on function public.dashboard_visit(uuid,text,text) to service_role;
create or replace function public.staff_shift_pause(p_server text,p_job text,p_discord text,p_roblox text,p_username text) returns void
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.staff_shift_settings where server_id=p_server and enabled and not automatic_start)
 then raise exception 'Manual shifts are disabled'; end if;
 perform public.staff_shift_action(p_server,p_job,p_discord,p_roblox,p_username,'break');
end $$;
revoke all on function public.staff_shift_pause(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.staff_shift_pause(text,text,text,text,text) to service_role;

-- An external domain is a verified sign-in entry, never a session cookie domain.
create table if not exists public.dashboard_aliases(
 dashboard_id uuid primary key references public.custom_dashboard_domains(id) on delete cascade,
 hostname text not null unique,
 verified_at timestamptz not null default now()
);
alter table public.dashboard_aliases enable row level security;
revoke all on public.dashboard_aliases from public,anon,authenticated;
grant select,insert,update,delete on public.dashboard_aliases to service_role;

-- Aggregate inside PostgreSQL to avoid PostgREST's row limit on individual responses.
create or replace function public.dashboard_page_totals(d uuid)
returns table(page_id text,item text,hits bigint) language sql stable security invoker set search_path='' as $$
 select e.page_id,e.item,sum(e.hits)::bigint from public.dashboard_page_events e
 where e.dashboard_id=d group by e.page_id,e.item
$$;
revoke all on function public.dashboard_page_totals(uuid) from public,anon,authenticated;
grant execute on function public.dashboard_page_totals(uuid) to service_role;
