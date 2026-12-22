-- Rajya Pravesh: screens for the app, and the timed jobs.
-- Run in Supabase > SQL Editor after 001_initial_schema. Safe to run again.

begin;

-- Everything the app needs about one player, in one call.
create or replace function public.rp_me(p uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare me public.players;
begin
  me := public.rp_player(p);
  return jsonb_build_object(
    'player', to_jsonb(me) - 'id',
    'stamps', coalesce((select jsonb_object_agg(state, jsonb_build_object('gold', gold, 'at', created_at)) from public.stamps where player_id = p), '{}'),
    'lost', coalesce((select jsonb_object_agg(state, c) from (select state, count(*) c from public.pleas where player_id = p and status = 'deported' group by state) l), '{}'),
    'side', (select side from public.rivalry_votes where player_id = p and day = public.rp_today()),
    'files', coalesce((select jsonb_agg(to_jsonb(f) - 'player_id' - 'score' order by f.created_at desc) from
      (select * from public.pleas where player_id = p order by created_at desc limit 20) f), '[]'));
end $$;

-- One of the player's own pleas, with its votes.
create or replace function public.rp_file(p uuid, pid bigint) returns jsonb
language sql stable set search_path = '' as $$
  select (to_jsonb(f) - 'player_id' - 'score') || jsonb_build_object('votes', coalesce((
    select jsonb_agg(jsonb_build_object('id', v.id, 'kind', v.kind, 'yes', v.yes, 'stamp', v.stamp, 'voided', v.voided, 'from', a.home_state) order by v.id)
    from public.votes v left join public.players a on a.id = v.voter_id where v.plea_id = f.id), '[]'))
  from public.pleas f where f.id = pid and f.player_id = p
$$;

revoke all on function public.rp_me(uuid), public.rp_file(uuid, bigint) from public, anon, authenticated;
grant execute on function public.rp_me(uuid), public.rp_file(uuid, bigint) to service_role;

commit;

-- Timed jobs run inside the database, so they work on any host.
create extension if not exists pg_cron;
-- Every 5 minutes: bot judges finish pleas that have waited over 1 hour. Raise this once enough real players join.
select cron.schedule('rajya-bots', '*/5 * * * *', $$select public.rp_bots('1 hour', 100)$$);
-- Every night at 3:30 am India time.
select cron.schedule('rajya-cleanup', '0 22 * * *', $$select public.rp_cleanup()$$);
