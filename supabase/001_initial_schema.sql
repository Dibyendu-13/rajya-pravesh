-- Rajya Pravesh: multiplayer database.
-- Run once in Supabase > SQL Editor, in the rajya-pravesh project (empty database).
-- Security model: browsers get no access to these tables at all. The Next.js server checks who the
-- player is, then calls the functions below with the secret key. All game rules are enforced here.

begin;

-- ---------- tables ----------
create table public.players (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text check (char_length(nickname) between 2 and 20),
  home_state text check (home_state ~ '^[a-z]{2}$'),
  tokens int not null default 3 check (tokens >= 0),
  duty int not null default 0,
  day date not null default (now() at time zone 'Asia/Kolkata')::date,
  sifarish boolean not null default true,
  chai boolean not null default true,
  mummy boolean not null default true,
  yes_given int not null default 0,
  no_given int not null default 0,
  created_at timestamptz not null default now()
);

create table public.pleas (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players(id) on delete cascade,
  state text not null check (state ~ '^[a-z]{2}$'),
  question text not null check (char_length(question) <= 200),
  body text not null check (char_length(body) between 1 and 100),
  score real not null check (score between 0.05 and 0.95),  -- only used by bot judges
  status text not null default 'pending' check (status in ('pending','approved','deported','removed')),
  yes int not null default 0,
  no int not null default 0,
  bots int not null default 0,
  gold boolean not null default false,
  retried boolean not null default false,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index pleas_one_open on public.pleas (player_id, state) where status = 'pending';
create index pleas_queue on public.pleas (state, created_at) where status = 'pending';
create index pleas_mine on public.pleas (player_id, created_at desc);
create index pleas_decided on public.pleas (decided_at desc) where status in ('approved','deported');

create table public.votes (
  id bigint generated always as identity primary key,
  plea_id bigint not null references public.pleas(id) on delete cascade,
  voter_id uuid references public.players(id) on delete set null,  -- null: bot or card
  kind text not null default 'player' check (kind in ('player','bot','card')),
  yes boolean not null,
  stamp smallint not null check (stamp between 0 and 9),
  voided boolean not null default false,
  created_at timestamptz not null default now(),
  unique (plea_id, voter_id)                                       -- one vote per player per plea
);

create table public.stamps (
  player_id uuid not null references public.players(id) on delete cascade,
  state text not null,
  gold boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (player_id, state)
);

create table public.reports (
  plea_id bigint not null references public.pleas(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (plea_id, player_id)
);

create table public.rivalry_votes (
  day date not null,
  player_id uuid not null references public.players(id) on delete cascade,
  side text not null check (side ~ '^[a-z]{2}$'),
  primary key (day, player_id)
);

-- ---------- helpers ----------
create function public.rp_today() returns date language sql stable set search_path = ''
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- Creates the player on first visit and gives the daily tokens and cards.
create function public.rp_player(p uuid) returns public.players
language plpgsql set search_path = '' as $$
declare r public.players;
begin
  insert into public.players (id) values (p) on conflict (id) do nothing;
  update public.players set day = public.rp_today(), tokens = greatest(tokens, 3), sifarish = true, chai = true, mummy = true
    where id = p and day < public.rp_today();
  select * into r from public.players where id = p;
  return r;
end $$;

-- Closes a plea once either side reaches 10. The caller already holds the row lock.
create function public.rp_settle(pid bigint) returns void
language plpgsql set search_path = '' as $$
declare f public.pleas; lost int; g boolean;
begin
  select * into f from public.pleas where id = pid;
  if f.status <> 'pending' then return; end if;
  if f.yes >= 10 then
    select count(*) into lost from public.pleas where player_id = f.player_id and state = f.state and status = 'deported';
    g := lost >= 3 and not exists (select 1 from public.stamps where player_id = f.player_id and state = f.state);
    update public.pleas set status = 'approved', gold = g, decided_at = now() where id = pid;
    insert into public.stamps (player_id, state, gold) values (f.player_id, f.state, g) on conflict do nothing;
  elsif f.no >= 10 then
    update public.pleas set status = 'deported', decided_at = now() where id = pid;
  end if;
end $$;

-- ---------- game actions ----------
create function public.rp_set_profile(p uuid, p_home text, p_nick text) returns public.players
language plpgsql set search_path = '' as $$
declare r public.players;
begin
  perform public.rp_player(p);
  update public.players set home_state = coalesce(p_home, home_state), nickname = coalesce(p_nick, nickname) where id = p returning * into r;
  return r;
end $$;

create function public.rp_submit(p uuid, p_state text, p_question text, p_body text, p_score real) returns public.pleas
language plpgsql set search_path = '' as $$
declare r public.pleas;
begin
  perform public.rp_player(p);
  if exists (select 1 from public.pleas where player_id = p and state = p_state and status = 'pending') then
    raise exception 'already_open';
  end if;
  update public.players set tokens = tokens - 1 where id = p and tokens > 0;
  if not found then raise exception 'no_tokens'; end if;
  insert into public.pleas (player_id, state, question, body, score) values (p, p_state, p_question, p_body, p_score) returning * into r;
  return r;
exception when unique_violation then raise exception 'already_open';
end $$;

-- Files to judge: home state first, then the oldest from anywhere.
create function public.rp_files(p uuid, n int default 10) returns table (id bigint, state text, question text, body text, from_state text)
language sql stable set search_path = '' as $$
  select f.id, f.state, f.question, f.body, a.home_state
  from public.pleas f join public.players a on a.id = f.player_id
  where f.status = 'pending' and f.player_id <> p
    and not exists (select 1 from public.votes v where v.plea_id = f.id and v.voter_id = p)
    and not exists (select 1 from public.reports r where r.plea_id = f.id and r.player_id = p)
  order by (f.state = (select home_state from public.players where players.id = p)) desc nulls last, f.created_at
  limit least(greatest(n, 1), 20)
$$;

create function public.rp_vote(p uuid, pid bigint, p_yes boolean, p_stamp int) returns jsonb
language plpgsql set search_path = '' as $$
declare f public.pleas; me public.players; bonus boolean := false;
begin
  me := public.rp_player(p);
  if me.home_state is null then raise exception 'no_home_state'; end if;
  select * into f from public.pleas where id = pid for update;
  if not found or f.status <> 'pending' then raise exception 'closed'; end if;
  if f.player_id = p then raise exception 'own_plea'; end if;
  begin
    insert into public.votes (plea_id, voter_id, yes, stamp) values (pid, p, p_yes, p_stamp);
  exception when unique_violation then raise exception 'already_voted';
  end;
  update public.pleas set yes = yes + p_yes::int, no = no + (not p_yes)::int where id = pid returning * into f;
  perform public.rp_settle(pid);
  update public.players set yes_given = yes_given + p_yes::int, no_given = no_given + (not p_yes)::int,
    tokens = tokens + (case when duty + 1 >= 5 then 1 else 0 end), duty = (duty + 1) % 5
    where id = p returning * into me;
  bonus := me.duty = 0;
  return jsonb_build_object('yes', f.yes, 'no', f.no, 'duty', me.duty, 'tokens', me.tokens, 'bonus', bonus);
end $$;

-- Jugaad cards, once a day each: sifarish (+1 yes), chai (cancel latest no), mummy (retrial after deportation).
create function public.rp_card(p uuid, pid bigint, card text) returns public.pleas
language plpgsql set search_path = '' as $$
declare f public.pleas; me public.players; v bigint;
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
    update public.players set mummy = false where id = p;
    update public.votes set voided = true where id in
      (select id from public.votes where plea_id = pid and not yes and not voided order by id desc limit 5);
    update public.pleas set status = 'pending', no = no - 5, retried = true, decided_at = null where id = pid;
  else raise exception 'bad_card';
  end if;
  select * into f from public.pleas where id = pid;
  return f;
end $$;

-- Three different players reporting a plea takes it down.
create function public.rp_report(p uuid, pid bigint) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.rp_player(p);
  if not exists (select 1 from public.pleas where id = pid and player_id <> p) then raise exception 'not_found'; end if;
  insert into public.reports (plea_id, player_id) values (pid, p) on conflict do nothing;
  if (select count(*) from public.reports where plea_id = pid) >= 3 then
    update public.pleas set status = 'removed', decided_at = now() where id = pid and status = 'pending';
  end if;
end $$;

create function public.rp_side(p uuid, p_side text) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.rp_player(p);
  insert into public.rivalry_votes (day, player_id, side) values (public.rp_today(), p, p_side) on conflict do nothing;
end $$;

-- ---------- shared screens (the server caches these) ----------
create function public.rp_world() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'states', coalesce((select jsonb_object_agg(state, jsonb_build_object('yes', y, 'no', n)) from
      (select state, sum(yes) y, sum(no) n from public.pleas where decided_at > now() - interval '7 days' and status in ('approved','deported') group by state) s), '{}'),
    'news', coalesce((select jsonb_agg(jsonb_build_object('state', state, 'from', home_state, 'status', status, 'yes', yes, 'no', no) order by decided_at desc) from
      (select f.state, a.home_state, f.status, f.yes, f.no, f.decided_at from public.pleas f join public.players a on a.id = f.player_id
       where f.status in ('approved','deported') order by f.decided_at desc limit 12) w), '[]'),
    'rivalry', coalesce((select jsonb_object_agg(side, c) from
      (select side, count(*) c from public.rivalry_votes where day = public.rp_today() group by side) r), '{}'),
    'waiting', (select count(*) from public.pleas where status = 'pending'))
$$;

-- ---------- scheduled jobs ----------
-- Bot judges finish pleas that have waited too long. Bot votes are always marked as bots.
create function public.rp_bots(older interval default '3 hours', max_pleas int default 50) returns int
language plpgsql set search_path = '' as $$
declare f record; y int; n int; b boolean; done int := 0;
begin
  for f in select id, yes, no, score from public.pleas where status = 'pending' and created_at < now() - older
           order by created_at limit max_pleas for update skip locked loop
    y := f.yes; n := f.no;
    while y < 10 and n < 10 loop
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

-- Keeps the free 500 MB database small: totals stay, individual votes go after 3 days.
create function public.rp_cleanup() returns void language sql set search_path = '' as $$
  delete from public.votes v using public.pleas f where f.id = v.plea_id and f.decided_at < now() - interval '3 days';
  delete from public.rivalry_votes where day < public.rp_today() - 7;
$$;

-- ---------- lock everything to the server ----------
alter table public.players enable row level security;
alter table public.pleas enable row level security;
alter table public.votes enable row level security;
alter table public.stamps enable row level security;
alter table public.reports enable row level security;
alter table public.rivalry_votes enable row level security;

revoke all on public.players, public.pleas, public.votes, public.stamps, public.reports, public.rivalry_votes from public, anon, authenticated;
grant select, insert, update, delete on public.players, public.pleas, public.votes, public.stamps, public.reports, public.rivalry_votes to service_role;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'rp\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

commit;
