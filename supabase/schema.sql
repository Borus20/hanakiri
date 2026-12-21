-- World leaderboard for HANAKIRI, with server-side anti-cheat.
-- Run this whole file once in the Supabase SQL editor (Dashboard → SQL Editor → New query → Run).
-- It is safe to run again after an update. Every object has an hk_ prefix, so it can share a Supabase
-- project with other games without touching their tables.
--
-- How it works
--   The browser can't write to the scores table. It can only call three functions:
--     hk_start_run()       when a run starts: the server notes the time and the mode.
--     hk_checkpoint_run()  after every cleared night: the server checks that the night really lasted
--                          as long as its song, and that the points are physically possible.
--     hk_submit_score()    at the end: final checks, then the score goes on the board.
--   Nobody can edit or delete scores through the API. Only you can, here in the dashboard.
--
-- Modes
--   'e'        endless run (weekly board + all-time board)
--   'd<day>'   the daily run of that day (day 1 = 2026-01-01 UTC), five fixed nights, one board per day
--
-- Fair to great players
--   Limits are hard physical limits taken from the game rules (every note perfect, every arrow the right
--   way, every twin pair in one stroke, x5 combo, a blossom storm on every note, plum ink, three golden
--   koi every night), so no human score can ever exceed them. Suspicious runs are never deleted: they are
--   flagged and hidden until you review them.
--   To review:      select * from hk_scores where flagged order by score desc;
--   To approve one: update hk_scores set flagged = false where id = <id>;

-- ---------------------------------------------------------------- game constants (keep in sync)
-- src/game/data.ts
--   A night is one song: COUNT_IN 4 + 64 beats.  nightSeconds = 68 * 60 / bpm.
--   Endless night n: bpm = min(150, 72 + 6 (n - 1)).   Daily night i (1..5): bpm = 92 + 8 (i - 1).
--   Nothing in the game makes a night shorter.
--   Notes sit on an eighth-note grid and twins come in pairs => at most 64 * 2 * 2 = 256 cuts a night,
--   and at most 4 cuts a beat => 10 cuts a second at 150 bpm.
--   Best case per cut: 100 perfect x1.5 arrow + 50 twin bonus, x5 combo x2 storm x1.15 plum ink = 2300.
--   Golden koi: 500 x5 x2 x1.15 = 5750, at most 3 a night.
create or replace function public.hk_bpm(p_mode text, n int) returns numeric
language sql immutable as $$
  select case when p_mode like 'd%' then (92 + 8 * (greatest(n, 1) - 1))::numeric
              else least(150, 72 + 6 * (greatest(n, 1) - 1))::numeric end
$$;

create or replace function public.hk_night_seconds(p_mode text, n int) returns numeric
language sql immutable as $$ select 68 * 60 / hk_bpm(p_mode, n) $$;

create or replace function public.hk_max_per_cut() returns numeric
language sql immutable as $$ select 2300::numeric $$;

create or replace function public.hk_max_per_golden() returns numeric
language sql immutable as $$ select 5750::numeric $$;

-- Most a perfect player could earn in one night / in a given number of real seconds.
create or replace function public.hk_max_night() returns numeric
language sql immutable as $$ select 256 * hk_max_per_cut() + 3 * hk_max_per_golden() $$;

create or replace function public.hk_max_seconds(s numeric) returns numeric
language sql immutable as $$
  select (greatest(s, 0) * 10 + 8) * hk_max_per_cut()
       + (ceil(greatest(s, 0) / 25.6) + 1) * 3 * hk_max_per_golden()
$$;

-- Sums over a range of nights (a, b], used when a night report got lost on a flaky connection.
create or replace function public.hk_seconds_between(p_mode text, a int, b int) returns numeric
language sql immutable as $$
  select coalesce(sum(hk_night_seconds(p_mode, n)), 0) from generate_series(a + 1, b) n
$$;

create or replace function public.hk_max_between(a int, b int) returns numeric
language sql immutable as $$ select greatest(b - a, 0) * hk_max_night() $$;

-- Today's daily number, as the game counts it.
create or replace function public.hk_today() returns int
language sql stable as $$ select ((now() at time zone 'utc')::date - date '2026-01-01') + 1 $$;

-- ---------------------------------------------------------------- tables
create table if not exists public.hk_runs (
  id          uuid        primary key default gen_random_uuid(),
  client_id   text        not null check (char_length(client_id) between 8 and 64),
  mode        text        not null default 'e' check (mode ~ '^(e|d[0-9]{1,5})$'),
  ip_hash     text,
  started_at  timestamptz not null default now(),
  last_night  integer     not null default 0,
  last_score  integer     not null default 0,
  last_at     timestamptz not null default now(),
  submitted   boolean     not null default false,
  flags       text[]      not null default '{}'
);
create index if not exists hk_runs_client_idx on public.hk_runs (client_id, started_at desc);
create index if not exists hk_runs_ip_idx on public.hk_runs (ip_hash, started_at desc);

create table if not exists public.hk_scores (
  id          bigint generated always as identity primary key,
  mode        text        not null default 'e' check (mode ~ '^(e|d[0-9]{1,5})$'),
  name        text        not null check (char_length(name) between 1 and 16),
  score       integer     not null check (score >= 0),
  night       integer     not null check (night between 0 and 1000),
  client_id   text        not null check (char_length(client_id) between 8 and 64),
  created_at  timestamptz not null default now(),
  run_id      uuid        references public.hk_runs (id),
  duration_s  integer,
  flagged     boolean     not null default false,
  flags       text[]      not null default '{}',
  ip_hash     text,
  country     text        check (country ~ '^[A-Z]{2}$')
);
create unique index if not exists hk_scores_run_uidx on public.hk_scores (run_id);
create index if not exists hk_scores_mode_week_idx on public.hk_scores (mode, created_at desc, score desc);
create index if not exists hk_scores_mode_score_idx on public.hk_scores (mode, score desc);
create index if not exists hk_scores_country_idx on public.hk_scores (mode, country, score desc);

-- ---------------------------------------------------------------- access rules
alter table public.hk_runs enable row level security;   -- no policies: the browser can't touch runs at all
alter table public.hk_scores enable row level security;

drop policy if exists "hk scores are public" on public.hk_scores;
create policy "hk scores are public" on public.hk_scores for select using (not flagged);

revoke all on public.hk_runs from anon, authenticated;
revoke all on public.hk_scores from anon, authenticated;
grant select (id, mode, name, score, night, client_id, created_at, country) on public.hk_scores to anon, authenticated;
grant select on public.hk_scores to service_role; -- for the backup job

-- ---------------------------------------------------------------- helpers
create or replace function public.hk_ip_hash() returns text
language sql stable as $$
  select md5(coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), '')
             || 'hanakiri')
$$;

-- Country of the player, with no questions asked: the CDN in front of Supabase tells us the country of
-- the request's IP (only the two-letter code is kept, never the IP). If it doesn't, use the browser's
-- guess from its time zone.
create or replace function public.hk_country(p_hint text) returns text
language plpgsql stable as $$
declare
  v text := upper(coalesce(current_setting('request.headers', true)::json ->> 'cf-ipcountry', ''));
begin
  if v ~ '^[A-Z]{2}$' and v not in ('XX', 'T1') then return v; end if;
  v := upper(coalesce(p_hint, ''));
  if v ~ '^[A-Z]{2}$' then return v; end if;
  return null;
end $$;

-- ---------------------------------------------------------------- 1. start a run
create or replace function public.hk_start_run(p_client text, p_mode text default 'e') returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_ip text := hk_ip_hash();
  v_id uuid;
  v_day int;
begin
  if p_client is null or char_length(p_client) not between 8 and 64 then
    raise exception 'bad client';
  end if;
  if p_mode is null or p_mode !~ '^(e|d[0-9]{1,5})$' then raise exception 'bad mode'; end if;
  if p_mode like 'd%' then
    v_day := substr(p_mode, 2)::int;
    -- a daily can only be started on its own UTC day (one day of slack for clocks and midnight)
    if abs(v_day - hk_today()) > 1 then raise exception 'bad day'; end if;
  end if;
  -- Generous limits: a human starts at most a few runs a minute.
  if (select count(*) from hk_runs where client_id = p_client and started_at > now() - interval '1 hour') >= 60
     or (select count(*) from hk_runs where ip_hash = v_ip and started_at > now() - interval '1 hour') >= 200 then
    raise exception 'rate limited';
  end if;
  insert into hk_runs (client_id, mode, ip_hash) values (p_client, p_mode, v_ip) returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- 2. after every cleared night
create or replace function public.hk_checkpoint_run(p_run uuid, p_night int, p_score int) returns void
language plpgsql security definer set search_path = public as $$
declare
  r hk_runs%rowtype;
  v_elapsed numeric;
  v_flags text[] := '{}';
begin
  select * into r from hk_runs where id = p_run for update;
  if not found or r.submitted then raise exception 'bad run'; end if;
  -- Normally p_night = last_night + 1; a report lost on a bad connection just means more nights at once.
  if p_night <= r.last_night or p_night > 1000 then raise exception 'bad night'; end if;
  if r.mode like 'd%' and p_night > 5 then v_flags := array_append(v_flags, 'too_many_daily_nights'); end if;

  v_elapsed := extract(epoch from now() - r.last_at);
  -- A night can't be shorter than its song, minus 10% for network delays.
  if v_elapsed < hk_seconds_between(r.mode, r.last_night, p_night) * 0.9 then v_flags := array_append(v_flags, 'fast_night'); end if;
  if p_score < r.last_score then v_flags := array_append(v_flags, 'score_went_down'); end if;
  if p_score - r.last_score > least(hk_max_between(r.last_night, p_night), hk_max_seconds(v_elapsed)) then
    v_flags := array_append(v_flags, 'impossible_night');
  end if;

  update hk_runs
     set last_night = p_night, last_score = p_score, last_at = now(), flags = flags || v_flags
   where id = p_run;
end $$;

-- ---------------------------------------------------------------- 3. end of the run
-- p_stats: {"decisions": int, "rt": [signed timing offsets in ms], "untrusted": int, "webdriver": bool, "client": text}
-- Returns {"status": "ok" | "review", "country": "JP" | null}.
create or replace function public.hk_submit_score(p_run uuid, p_mode text, p_name text, p_score int, p_night int,
                                                  p_stats jsonb, p_country text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r hk_runs%rowtype;
  v_elapsed numeric;
  v_total numeric;
  v_flags text[];
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g'));
  v_decisions int := coalesce((p_stats ->> 'decisions')::int, 0);
  v_n int;
  v_sd numeric;
  v_country text := hk_country(p_country);
  v_mode text := coalesce(p_mode, 'e');
begin
  if v_mode !~ '^(e|d[0-9]{1,5})$' then raise exception 'bad mode'; end if;
  if char_length(v_name) not between 1 and 16 then v_name := 'anon'; end if;

  -- The database was asleep or unreachable when this run started, so its clock never ran.
  -- Keep the score anyway, hidden until the owner reviews it.
  if p_run is null then
    if (select count(*) from hk_scores where ip_hash = hk_ip_hash() and created_at > now() - interval '15 seconds') > 0 then
      raise exception 'rate limited';
    end if;
    insert into hk_scores (mode, name, score, night, client_id, flagged, flags, ip_hash, country)
    values (v_mode, v_name, greatest(p_score, 0), greatest(least(p_night, 1000), 0),
            left(coalesce(nullif(p_stats ->> 'client', ''), 'unknown-client'), 64), true, '{no_server_clock}',
            hk_ip_hash(), v_country);
    return jsonb_build_object('status', 'review', 'country', v_country);
  end if;

  select * into r from hk_runs where id = p_run for update;
  if not found or r.submitted then raise exception 'bad run'; end if;
  if p_night < r.last_night or p_night > 1000 then raise exception 'bad night'; end if;
  if (select count(*) from hk_scores where ip_hash = r.ip_hash and created_at > now() - interval '15 seconds') > 0 then
    raise exception 'rate limited';
  end if;

  v_flags := r.flags;
  if v_mode <> r.mode then v_flags := array_append(v_flags, 'mode_changed'); v_mode := r.mode; end if;
  if v_mode like 'd%' and p_night > 5 then v_flags := array_append(v_flags, 'too_many_daily_nights'); end if;
  v_elapsed := extract(epoch from now() - r.last_at);
  v_total := extract(epoch from now() - r.started_at);

  -- Points in the last (failed or final) night must fit in the time it actually lasted.
  if p_score < r.last_score then v_flags := array_append(v_flags, 'score_went_down'); end if;
  if p_score - r.last_score > least(hk_max_between(r.last_night, greatest(p_night, r.last_night + 1)), hk_max_seconds(v_elapsed)) then
    v_flags := array_append(v_flags, 'impossible_last_night');
  end if;
  -- Every point comes from a cut, and cuts can't come faster than the notes.
  if p_score > v_decisions * hk_max_per_golden() then v_flags := array_append(v_flags, 'more_points_than_cuts'); end if;
  if v_decisions > v_total * 10 + 20 then v_flags := array_append(v_flags, 'too_many_cuts'); end if;

  -- Bot signals. Even the best human players land cuts a little early or late; a script is metronome-exact.
  select count(*), stddev_samp(x)
    into v_n, v_sd
    from (select (jsonb_array_elements_text(coalesce(p_stats -> 'rt', '[]'::jsonb)))::numeric as x) t;
  if v_n >= 40 and v_sd < 6 then v_flags := array_append(v_flags, 'robotic_timing'); end if;
  if coalesce((p_stats ->> 'untrusted')::int, 0) > 0 then v_flags := array_append(v_flags, 'synthetic_input'); end if;
  if coalesce((p_stats ->> 'webdriver')::boolean, false) then v_flags := array_append(v_flags, 'automation'); end if;

  insert into hk_scores (mode, name, score, night, client_id, run_id, duration_s, flagged, flags, ip_hash, country)
  values (v_mode, v_name, greatest(p_score, 0), p_night, r.client_id, p_run, v_total::int,
          cardinality(v_flags) > 0, v_flags, r.ip_hash, v_country);
  update hk_runs set submitted = true, flags = v_flags where id = p_run;
  return jsonb_build_object('status', case when cardinality(v_flags) > 0 then 'review' else 'ok' end,
                            'country', v_country);
end $$;

revoke all on function public.hk_start_run(text, text) from public;
revoke all on function public.hk_checkpoint_run(uuid, int, int) from public;
revoke all on function public.hk_submit_score(uuid, text, text, int, int, jsonb, text) from public;
grant execute on function public.hk_start_run(text, text) to anon, authenticated;
grant execute on function public.hk_checkpoint_run(uuid, int, int) to anon, authenticated;
grant execute on function public.hk_submit_score(uuid, text, text, int, int, jsonb, text) to anon, authenticated;
