-- Rajya Pravesh: the live feed and online count.
-- Run in Supabase > SQL Editor after 002. Safe to run again.

begin;

-- Who has the game open right now. Random browser ids only, removed within minutes.
create unlogged table if not exists public.visitors (id uuid primary key, seen timestamptz not null default now());
create index if not exists visitors_seen on public.visitors (seen);
alter table public.visitors enable row level security;
revoke all on public.visitors from public, anon, authenticated;
grant select, insert, update, delete on public.visitors to service_role;

create or replace function public.rp_here(v uuid) returns int
language plpgsql set search_path = '' as $$
begin
  insert into public.visitors (id) values (v) on conflict (id) do update set seen = now();
  return (select count(*) from public.visitors where seen > now() - interval '75 seconds');
end $$;

-- Same as before, plus "events": new files, tight contests and verdicts.
-- A plea's words appear only after its verdict, and never if it was removed.
create or replace function public.rp_world() returns jsonb language sql stable set search_path = '' as $$
  with decided as (
    select f.id, f.state, a.home_state, f.status, f.yes, f.no, f.bots, f.body, f.decided_at as at
    from public.pleas f join public.players a on a.id = f.player_id
    where f.status in ('approved','deported') order by f.decided_at desc limit 20
  ), filed as (
    select f.id, f.state, a.home_state, f.yes, f.no, f.bots, f.created_at as at
    from public.pleas f join public.players a on a.id = f.player_id
    where f.status = 'pending' order by f.id desc limit 12
  ), events as (
    select id, status as kind, state, home_state, yes, no, bots, body, at from decided
    union all select id, 'filed', state, home_state, yes, no, bots, null, at from filed
    union all select f.id, 'close', f.state, f.home_state, f.yes, f.no, f.bots, null, (select max(v.created_at) from public.votes v where v.plea_id = f.id)
      from filed f where f.yes >= 7 and f.no >= 7
  )
  select jsonb_build_object(
    'states', coalesce((select jsonb_object_agg(state, jsonb_build_object('yes', y, 'no', n)) from
      (select state, sum(yes) y, sum(no) n from public.pleas where decided_at > now() - interval '7 days' and status in ('approved','deported') group by state) s), '{}'),
    'news', coalesce((select jsonb_agg(jsonb_build_object('state', state, 'from', home_state, 'status', status, 'yes', yes, 'no', no) order by at desc) from (select * from decided order by at desc limit 12) d), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'state', state, 'from', home_state, 'yes', yes, 'no', no, 'bots', bots, 'body', body, 'at', at) order by at desc) from
      (select * from events where at is not null order by at desc limit 24) e), '[]'),
    'rivalry', coalesce((select jsonb_object_agg(side, c) from
      (select side, count(*) c from public.rivalry_votes where day = public.rp_today() group by side) r), '{}'),
    'waiting', (select count(*) from public.pleas where status = 'pending'))
$$;

revoke all on function public.rp_here(uuid), public.rp_world() from public, anon, authenticated;
grant execute on function public.rp_here(uuid), public.rp_world() to service_role;

commit;

select cron.schedule('rajya-visitors', '*/10 * * * *', $$delete from public.visitors where seen < now() - interval '10 minutes'$$);
