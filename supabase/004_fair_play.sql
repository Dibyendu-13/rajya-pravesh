-- Rajya Pravesh: 5 votes per verdict, and limits per internet connection.
-- Run in Supabase > SQL Editor after 003. Safe to run again. The version of the site
-- that is already live keeps working while you deploy the new one.

begin;

-- How many votes decide a plea. Change this one number to 10 once plenty of people play.
create or replace function public.rp_need() returns int language sql immutable set search_path = '' as $$ select 5 $$;

-- Which connection sent a plea or a vote, as a keyed hash made by the server. Never the address itself.
create table if not exists public.net_marks (
  id bigint generated always as identity primary key,
  plea_id bigint not null references public.pleas(id) on delete cascade,
  kind text not null check (kind in ('plea','vote','report')),
  net text not null check (char_length(net) = 32),
  created_at timestamptz not null default now()
);
create index if not exists net_marks_plea on public.net_marks (plea_id, kind, net);
create index if not exists net_marks_net on public.net_marks (net, created_at) where kind = 'plea';
alter table public.net_marks enable row level security;
revoke all on public.net_marks from public, anon, authenticated;
grant select, insert, update, delete on public.net_marks to service_role;

create or replace function public.rp_settle(pid bigint) returns void
language plpgsql set search_path = '' as $$
declare f public.pleas; lost int; g boolean;
begin
  select * into f from public.pleas where id = pid;
  if f.status <> 'pending' then return; end if;
  if f.yes >= public.rp_need() then
    select count(*) into lost from public.pleas where player_id = f.player_id and state = f.state and status = 'deported';
    g := lost >= 3 and not exists (select 1 from public.stamps where player_id = f.player_id and state = f.state);
    update public.pleas set status = 'approved', gold = g, decided_at = now() where id = pid;
    insert into public.stamps (player_id, state, gold) values (f.player_id, f.state, g) on conflict do nothing;
  elsif f.no >= public.rp_need() then
    update public.pleas set status = 'deported', decided_at = now() where id = pid;
  end if;
end $$;

-- Submit: at most 15 pleas a day from one connection.
drop function if exists public.rp_submit(uuid, text, text, text, real);
create or replace function public.rp_submit(p uuid, p_state text, p_question text, p_body text, p_score real, p_net text default null) returns public.pleas
language plpgsql set search_path = '' as $$
declare r public.pleas;
begin
  perform public.rp_player(p);
  if exists (select 1 from public.pleas where player_id = p and state = p_state and status = 'pending') then raise exception 'already_open'; end if;
  if p_net is not null then
    perform pg_advisory_xact_lock(hashtext(p_net));
    if (select count(*) from public.net_marks where net = p_net and kind = 'plea'
        and created_at >= (public.rp_today()::timestamp at time zone 'Asia/Kolkata')) >= 15 then raise exception 'net_daily'; end if;
  end if;
  update public.players set tokens = tokens - 1 where id = p and tokens > 0;
  if not found then raise exception 'no_tokens'; end if;
  insert into public.pleas (player_id, state, question, body, score) values (p, p_state, p_question, p_body, p_score) returning * into r;
  if p_net is not null then insert into public.net_marks (plea_id, kind, net) values (r.id, 'plea', p_net); end if;
  return r;
exception when unique_violation then raise exception 'already_open';
end $$;

-- Files to judge. Leaves out the ones this connection isn't allowed to judge.
drop function if exists public.rp_files(uuid, int);
create or replace function public.rp_files(p uuid, n int default 10, p_net text default null) returns table (id bigint, state text, question text, body text, from_state text)
language sql stable set search_path = '' as $$
  select f.id, f.state, f.question, f.body, a.home_state
  from public.pleas f join public.players a on a.id = f.player_id
  where f.status = 'pending' and f.player_id <> p
    and not exists (select 1 from public.votes v where v.plea_id = f.id and v.voter_id = p)
    and not exists (select 1 from public.reports r where r.plea_id = f.id and r.player_id = p)
    and (p_net is null or (
      not exists (select 1 from public.net_marks m where m.plea_id = f.id and m.kind = 'plea' and m.net = p_net)
      and (select count(*) from public.net_marks m where m.plea_id = f.id and m.kind = 'vote' and m.net = p_net) < 2))
  order by (f.state = (select home_state from public.players where players.id = p)) desc nulls last, f.created_at
  limit least(greatest(n, 1), 20)
$$;

-- Vote: never on a plea sent from the same connection, and at most 2 per plea from one connection.
drop function if exists public.rp_vote(uuid, bigint, boolean, int);
create or replace function public.rp_vote(p uuid, pid bigint, p_yes boolean, p_stamp int, p_net text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare f public.pleas; me public.players; bonus boolean := false;
begin
  me := public.rp_player(p);
  if me.home_state is null then raise exception 'no_home_state'; end if;
  select * into f from public.pleas where id = pid for update;
  if not found or f.status <> 'pending' then raise exception 'closed'; end if;
  if f.player_id = p then raise exception 'own_plea'; end if;
  if p_net is not null then
    if exists (select 1 from public.net_marks where plea_id = pid and kind = 'plea' and net = p_net) then raise exception 'same_net'; end if;
    if (select count(*) from public.net_marks where plea_id = pid and kind = 'vote' and net = p_net) >= 2 then raise exception 'net_votes'; end if;
  end if;
  begin
    insert into public.votes (plea_id, voter_id, yes, stamp) values (pid, p, p_yes, p_stamp);
  exception when unique_violation then raise exception 'already_voted';
  end;
  if p_net is not null then insert into public.net_marks (plea_id, kind, net) values (pid, 'vote', p_net); end if;
  update public.pleas set yes = yes + p_yes::int, no = no + (not p_yes)::int where id = pid returning * into f;
  perform public.rp_settle(pid);
  update public.players set yes_given = yes_given + p_yes::int, no_given = no_given + (not p_yes)::int,
    tokens = tokens + (case when duty + 1 >= 5 then 1 else 0 end), duty = (duty + 1) % 5
    where id = p returning * into me;
  bonus := me.duty = 0;
  return jsonb_build_object('yes', f.yes, 'no', f.no, 'duty', me.duty, 'tokens', me.tokens, 'bonus', bonus);
end $$;

-- Report: three reports take a plea down, but several from one connection count once.
drop function if exists public.rp_report(uuid, bigint);
create or replace function public.rp_report(p uuid, pid bigint, p_net text default null) returns void
language plpgsql set search_path = '' as $$
declare fresh int; repeated boolean := false;
begin
  perform public.rp_player(p);
  perform 1 from public.pleas where id = pid and player_id <> p for update;
  if not found then raise exception 'not_found'; end if;
  insert into public.reports (plea_id, player_id) values (pid, p) on conflict do nothing;
  get diagnostics fresh = row_count;
  if fresh = 1 and p_net is not null then insert into public.net_marks (plea_id, kind, net) values (pid, 'report', p_net); end if;
  if (select count(*) from public.reports where plea_id = pid)
     - (select count(*) - count(distinct net) from public.net_marks where plea_id = pid and kind = 'report') >= 3 then
    update public.pleas set status = 'removed', decided_at = now() where id = pid and status = 'pending';
  end if;
end $$;

-- Mummy now cancels just over half of the rejections needed (3 of 5).
create or replace function public.rp_card(p uuid, pid bigint, card text) returns public.pleas
language plpgsql set search_path = '' as $$
declare f public.pleas; me public.players; v bigint; back int := (public.rp_need() + 1) / 2;
begin
  me := public.rp_player(p);
  select * into me from public.players where id = p for update;
  select * into f from public.pleas where id = pid and player_id = p for update;
  if not found then raise exception 'not_found'; end if;
  if card = 'sifarish' then
    if f.status <> 'pending' then raise exception 'closed'; end if;
    if not me.sifarish then raise exception 'card_used'; end if;
    update public.players set sifarish = false where id = p;
    insert into public.votes (plea_id, kind, yes, stamp) values (pid, 'card', true, 0);
    update public.pleas set yes = yes + 1 where id = pid;
    perform public.rp_settle(pid);
  elsif card = 'chai' then
    if f.status <> 'pending' then raise exception 'closed'; end if;
    if not me.chai then raise exception 'card_used'; end if;
    select id into v from public.votes where plea_id = pid and not yes and not voided order by id desc limit 1;
    if v is null then raise exception 'no_rejections'; end if;
    update public.players set chai = false where id = p;
    update public.votes set voided = true where id = v;
    update public.pleas set no = no - 1 where id = pid;
  elsif card = 'mummy' then
    if f.status <> 'deported' or f.retried or f.decided_at < now() - interval '24 hours' then raise exception 'closed'; end if;
    if not me.mummy then raise exception 'card_used'; end if;
    if exists (select 1 from public.pleas where player_id = p and state = f.state and status = 'pending') then raise exception 'already_open'; end if;
    -- A plea deported under the old 10-vote rule comes back below today's number too.
    back := greatest(back, f.no - (public.rp_need() - back));
    update public.players set mummy = false where id = p;
    update public.votes set voided = true where id in
      (select id from public.votes where plea_id = pid and not yes and not voided order by id desc limit back);
    update public.pleas set status = 'pending', no = no - back, yes = least(yes, public.rp_need() - 1), retried = true, decided_at = null where id = pid;
  else raise exception 'bad_card';
  end if;
  select * into f from public.pleas where id = pid;
  return f;
end $$;

create or replace function public.rp_bots(older interval default '3 hours', max_pleas int default 50) returns int
language plpgsql set search_path = '' as $$
declare f record; y int; n int; b boolean; done int := 0; need int := public.rp_need();
begin
  for f in select id, yes, no, score from public.pleas where status = 'pending' and created_at < now() - older
           order by created_at limit max_pleas for update skip locked loop
    y := f.yes; n := f.no;
    while y < need and n < need loop
      b := random() < f.score;
      insert into public.votes (plea_id, kind, yes, stamp) values (f.id, 'bot', b, floor(random() * 5)::int);
      if b then y := y + 1; else n := n + 1; end if;
    end loop;
    update public.pleas set yes = y, no = n, bots = bots + (y - f.yes) + (n - f.no) where id = f.id;
    perform public.rp_settle(f.id);
    done := done + 1;
  end loop;
  return done;
end $$;

create or replace function public.rp_file(p uuid, pid bigint) returns jsonb
language sql stable set search_path = '' as $$
  select (to_jsonb(f) - 'player_id' - 'score') || jsonb_build_object('need', public.rp_need(), 'votes', coalesce((
    select jsonb_agg(jsonb_build_object('id', v.id, 'kind', v.kind, 'yes', v.yes, 'stamp', v.stamp, 'voided', v.voided, 'from', a.home_state) order by v.id)
    from public.votes v left join public.players a on a.id = v.voter_id where v.plea_id = f.id), '[]'))
  from public.pleas f where f.id = pid and f.player_id = p
$$;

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
      from filed f where least(f.yes, f.no) >= greatest(2, public.rp_need() - 2)
  )
  select jsonb_build_object(
    'need', public.rp_need(),
    'states', coalesce((select jsonb_object_agg(state, jsonb_build_object('yes', y, 'no', n)) from
      (select state, sum(yes) y, sum(no) n from public.pleas where decided_at > now() - interval '7 days' and status in ('approved','deported') group by state) s), '{}'),
    'news', coalesce((select jsonb_agg(jsonb_build_object('state', state, 'from', home_state, 'status', status, 'yes', yes, 'no', no) order by at desc) from (select * from decided order by at desc limit 12) d), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'state', state, 'from', home_state, 'yes', yes, 'no', no, 'bots', bots, 'body', body, 'at', at) order by at desc) from
      (select * from events where at is not null order by at desc limit 24) e), '[]'),
    'rivalry', coalesce((select jsonb_object_agg(side, c) from
      (select side, count(*) c from public.rivalry_votes where day = public.rp_today() group by side) r), '{}'),
    'waiting', (select count(*) from public.pleas where status = 'pending'))
$$;

-- Connection hashes are forgotten after 2 days.
create or replace function public.rp_cleanup() returns void language sql set search_path = '' as $$
  delete from public.votes v using public.pleas f where f.id = v.plea_id and f.decided_at < now() - interval '3 days';
  delete from public.rivalry_votes where day < public.rp_today() - 7;
  delete from public.net_marks where created_at < now() - interval '2 days';
$$;

-- Pleas that already have enough votes under the new number get their verdict now.
do $$ declare f bigint; begin
  for f in select id from public.pleas where status = 'pending' and greatest(yes, no) >= public.rp_need() loop perform public.rp_settle(f); end loop;
end $$;

-- Only the server may call these.
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'rp\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

commit;
