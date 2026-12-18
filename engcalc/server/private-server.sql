-- JScalc private study server (Supabase / Postgres).
-- One server, entered with an access code chosen by its owner. The code is stored only as a bcrypt hash.
-- Tables are closed to the browser (RLS on, no policies, no grants); the site reaches them only through
-- the jsc_* functions below, and every one of them checks the code first.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.jsc_server (
  id int primary key default 1 check (id = 1),
  code_hash text,
  max_members int not null default 2,
  fails int not null default 0,
  fail_at timestamptz,
  created timestamptz not null default now()
);
create table if not exists public.jsc_members (
  uid text primary key,
  name text not null default '',
  avatar jsonb,
  joined timestamptz not null default now(),
  seen timestamptz not null default now()
);
create table if not exists public.jsc_docs (
  col text not null,
  id text not null,
  doc jsonb,                       -- null = deleted
  at timestamptz not null default clock_timestamp(),
  primary key (col, id)
);
create index if not exists jsc_docs_at on public.jsc_docs (at);
create table if not exists public.jsc_files (
  id text primary key,
  data text not null,              -- base64
  type text,
  size int,
  at timestamptz not null default now()
);
alter table public.jsc_server enable row level security;
alter table public.jsc_members enable row level security;
alter table public.jsc_docs enable row level security;
alter table public.jsc_files enable row level security;
revoke all on public.jsc_server, public.jsc_members, public.jsc_docs, public.jsc_files from anon, authenticated, public;

-- the code check: wrong codes are counted; after 20 wrong codes in 10 minutes every try waits and fails for 10 minutes
create or replace function public.jsc_check(p_code text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare s public.jsc_server;
begin
  select * into s from public.jsc_server where id = 1 for update;
  if s.code_hash is null then return 'noserver'; end if;
  if s.fails >= 20 and s.fail_at > now() - interval '10 minutes' then perform pg_sleep(1); return 'locked'; end if;
  if p_code is not null and crypt(p_code, s.code_hash) = s.code_hash then
    update public.jsc_server set fails = 0 where id = 1; return 'ok';
  end if;
  update public.jsc_server set fails = case when fail_at > now() - interval '10 minutes' then fails + 1 else 1 end, fail_at = now() where id = 1;
  perform pg_sleep(0.5);
  return 'badcode';
end $$;

create or replace function public.jsc_member(p_code text, p_uid text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare r text := public.jsc_check(p_code);
begin
  if r <> 'ok' then return r; end if;
  if not exists (select 1 from public.jsc_members where uid = p_uid) then return 'notmember'; end if;
  update public.jsc_members set seen = now() where uid = p_uid;
  return 'ok';
end $$;

create or replace function public.jsc_members_json() returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('uid', uid, 'name', name, 'avatar', avatar, 'seen', seen) order by joined), '[]'::jsonb) from public.jsc_members
$$;

create or replace function public.jsc_status() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('set', coalesce((select code_hash is not null from public.jsc_server where id = 1), false),
    'members', (select count(*) from public.jsc_members), 'max', coalesce((select max_members from public.jsc_server where id = 1), 2))
$$;

-- the first person to open the server chooses its code
create or replace function public.jsc_setup(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(coalesce(p_code, '')) < 8 then return jsonb_build_object('ok', false, 'err', 'short'); end if;
  if exists (select 1 from public.jsc_server where id = 1 and code_hash is not null) then return jsonb_build_object('ok', false, 'err', 'set'); end if;
  insert into public.jsc_server (id, code_hash) values (1, crypt(p_code, gen_salt('bf', 10)))
    on conflict (id) do update set code_hash = excluded.code_hash, fails = 0;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.jsc_join(p_code text, p_uid text, p_name text, p_avatar jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text := public.jsc_check(p_code); mx int;
begin
  if r <> 'ok' then return jsonb_build_object('ok', false, 'err', r); end if;
  if length(coalesce(p_uid, '')) not between 4 and 40 then return jsonb_build_object('ok', false, 'err', 'uid'); end if;
  select max_members into mx from public.jsc_server where id = 1;
  if not exists (select 1 from public.jsc_members where uid = p_uid) and (select count(*) from public.jsc_members) >= mx then
    return jsonb_build_object('ok', false, 'err', 'full', 'members', public.jsc_members_json());
  end if;
  insert into public.jsc_members (uid, name, avatar) values (p_uid, left(coalesce(p_name, ''), 32), p_avatar)
    on conflict (uid) do update set name = excluded.name, avatar = excluded.avatar, seen = now();
  return jsonb_build_object('ok', true, 'members', public.jsc_members_json());
end $$;

-- a member frees a seat (for example the old browser of someone who cleared their data)
create or replace function public.jsc_kick(p_code text, p_uid text, p_target text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text := public.jsc_check(p_code);
begin
  if r <> 'ok' then return jsonb_build_object('ok', false, 'err', r); end if;
  delete from public.jsc_members where uid = p_target;
  return jsonb_build_object('ok', true, 'members', public.jsc_members_json());
end $$;

create or replace function public.jsc_pull(p_code text, p_uid text, p_since timestamptz) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text := public.jsc_member(p_code, p_uid);
begin
  if r <> 'ok' then return jsonb_build_object('ok', false, 'err', r); end if;
  return jsonb_build_object('ok', true, 'now', clock_timestamp(), 'members', public.jsc_members_json(),
    'docs', coalesce((select jsonb_agg(jsonb_build_object('col', col, 'id', id, 'doc', doc)) from public.jsc_docs where p_since is null or at > p_since), '[]'::jsonb));
end $$;

create or replace function public.jsc_put(p_code text, p_uid text, p_col text, p_id text, p_doc jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text := public.jsc_member(p_code, p_uid);
begin
  if r <> 'ok' then return jsonb_build_object('ok', false, 'err', r); end if;
  if length(p_col) > 80 or length(p_id) > 80 or pg_column_size(p_doc) > 200000 then return jsonb_build_object('ok', false, 'err', 'big'); end if;
  insert into public.jsc_docs (col, id, doc, at) values (p_col, p_id, p_doc, clock_timestamp())
    on conflict (col, id) do update set doc = excluded.doc, at = excluded.at;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.jsc_replace(p_code text, p_uid text, p_col text, p_docs jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text := public.jsc_member(p_code, p_uid); d jsonb;
begin
  if r <> 'ok' then return jsonb_build_object('ok', false, 'err', r); end if;
  update public.jsc_docs set doc = null, at = clock_timestamp() where col = p_col and doc is not null
    and id not in (select x->>'id' from jsonb_array_elements(coalesce(p_docs, '[]'::jsonb)) x);
  for d in select * from jsonb_array_elements(coalesce(p_docs, '[]'::jsonb)) loop
    insert into public.jsc_docs (col, id, doc, at) values (p_col, d->>'id', d, clock_timestamp())
      on conflict (col, id) do update set doc = excluded.doc, at = excluded.at;
  end loop;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.jsc_fput(p_code text, p_uid text, p_id text, p_data text, p_type text, p_size int) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text := public.jsc_member(p_code, p_uid);
begin
  if r <> 'ok' then return jsonb_build_object('ok', false, 'err', r); end if;
  if length(p_data) > 8000000 then return jsonb_build_object('ok', false, 'err', 'big'); end if;
  insert into public.jsc_files (id, data, type, size) values (p_id, p_data, p_type, p_size)
    on conflict (id) do update set data = excluded.data, type = excluded.type, size = excluded.size, at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.jsc_fget(p_code text, p_uid text, p_id text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text := public.jsc_member(p_code, p_uid); f public.jsc_files;
begin
  if r <> 'ok' then return jsonb_build_object('ok', false, 'err', r); end if;
  select * into f from public.jsc_files where id = p_id;
  if f.id is null then return jsonb_build_object('ok', false, 'err', 'nofile'); end if;
  return jsonb_build_object('ok', true, 'data', f.data, 'type', f.type);
end $$;

create or replace function public.jsc_fdel(p_code text, p_uid text, p_id text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text := public.jsc_member(p_code, p_uid);
begin
  if r <> 'ok' then return jsonb_build_object('ok', false, 'err', r); end if;
  delete from public.jsc_files where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- change the code (members stay); everyone else then needs the new code
create or replace function public.jsc_recode(p_code text, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text := public.jsc_check(p_code);
begin
  if r <> 'ok' then return jsonb_build_object('ok', false, 'err', r); end if;
  if length(coalesce(p_new, '')) < 8 then return jsonb_build_object('ok', false, 'err', 'short'); end if;
  update public.jsc_server set code_hash = crypt(p_new, gen_salt('bf', 10)) where id = 1;
  return jsonb_build_object('ok', true);
end $$;

-- only the public entry points are callable from the site
revoke all on function public.jsc_check(text), public.jsc_member(text, text), public.jsc_members_json() from public, anon, authenticated;
revoke all on function public.jsc_status(), public.jsc_setup(text), public.jsc_join(text, text, text, jsonb), public.jsc_kick(text, text, text),
  public.jsc_pull(text, text, timestamptz), public.jsc_put(text, text, text, text, jsonb), public.jsc_replace(text, text, text, jsonb),
  public.jsc_fput(text, text, text, text, text, int), public.jsc_fget(text, text, text), public.jsc_fdel(text, text, text), public.jsc_recode(text, text) from public;
grant execute on function public.jsc_status(), public.jsc_setup(text), public.jsc_join(text, text, text, jsonb), public.jsc_kick(text, text, text),
  public.jsc_pull(text, text, timestamptz), public.jsc_put(text, text, text, text, jsonb), public.jsc_replace(text, text, text, jsonb),
  public.jsc_fput(text, text, text, text, text, int), public.jsc_fget(text, text, text), public.jsc_fdel(text, text, text), public.jsc_recode(text, text) to anon, authenticated;
