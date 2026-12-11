-- ============================================================================
-- EngMan v0.3 — Supabase şeması (giriş + bulut senkronizasyonu)
--
-- Supabase panelinde: SQL Editor → bu dosyanın tamamını yapıştır → Run.
-- Tekrar çalıştırmak güvenlidir (if not exists / or replace).
-- Eski projenin tablolarına (user_profiles, user_words, ...) dokunmaz.
--
-- Senkron mantığı:
--   * Uygulama önce tarayıcıya yazar, sonra arka planda buraya gönderir.
--   * Her satırda istemcinin "updated_at" (ms) değeri var. Daha eski bir
--     güncelleme gelirse tetikleyici onu yok sayar (son yazan değil,
--     EN YENİ olan kazanır) — iki cihaz aynı anda çalışsa da veri bozulmaz.
--   * "server_updated_at" sunucu saatidir; cihazlar "şu andan sonra ne
--     değişti?" sorusunu bununla sorar.
-- ============================================================================

-- ---------------------------------------------------------------- tablolar --

create table if not exists public.learner_profiles (
  user_id            uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name               text   not null,
  level              text   not null check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  interests          text[] not null default '{}',
  interest_ratio     double precision   not null default 0.7 check (interest_ratio between 0 and 1),
  daily_new_words    int    not null default 10 check (daily_new_words between 1 and 100),
  daily_review_limit int    not null default 60 check (daily_review_limit between 1 and 1000),
  created_at         bigint not null,
  updated_at         bigint not null,
  server_updated_at  timestamptz not null default now()
);

create table if not exists public.word_progress (
  user_id           uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  word_id           text   not null,
  mastery           double precision   not null check (mastery between 0 and 100),
  due               bigint not null,
  interval_days     double precision   not null,
  correct           int    not null default 0,
  wrong             int    not null default 0,
  streak            int    not null default 0,
  lapses            int    not null default 0,
  introduced_at     bigint not null,
  last_reviewed_at  bigint,
  known             boolean not null default false,
  suspended         boolean not null default false,
  updated_at        bigint not null,
  server_updated_at timestamptz not null default now(),
  primary key (user_id, word_id)
);
create index if not exists word_progress_sync_idx on public.word_progress (user_id, server_updated_at);

create table if not exists public.review_logs (
  id                uuid primary key,
  user_id           uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  word_id           text   not null,
  at                bigint not null,
  type              text   not null,
  outcome           text   not null check (outcome in ('correct', 'almost', 'wrong')),
  ms                int    not null,
  mastery_before    double precision   not null,
  mastery_after     double precision   not null,
  server_updated_at timestamptz not null default now()
);
create index if not exists review_logs_sync_idx on public.review_logs (user_id, server_updated_at);
create index if not exists review_logs_at_idx on public.review_logs (user_id, at desc);

create table if not exists public.daily_stats (
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day               date not null,
  answered          int  not null default 0,
  correct           int  not null default 0,
  new_words         int  not null default 0,
  xp                int  not null default 0,
  server_updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index if not exists daily_stats_sync_idx on public.daily_stats (user_id, server_updated_at);

-- ----------------------------------------------------------- tetikleyiciler --

-- Daha eski bir güncellemeyi yok say; kabul edilen her güncellemede sunucu saatini yenile.
create or replace function public.engman_newest_wins()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.updated_at < old.updated_at then
    return null; -- güncellemeyi atla
  end if;
  new.server_updated_at := now();
  return new;
end;
$$;

-- Günlük sayaçlar: iki cihazdan gelen değerlerin büyüğü tutulur (sayaç asla geri gitmez).
create or replace function public.engman_daily_merge()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.answered  := greatest(new.answered, old.answered);
  new.correct   := greatest(new.correct, old.correct);
  new.new_words := greatest(new.new_words, old.new_words);
  new.xp        := greatest(new.xp, old.xp);
  new.server_updated_at := now();
  return new;
end;
$$;

drop trigger if exists learner_profiles_newest_wins on public.learner_profiles;
create trigger learner_profiles_newest_wins
  before update on public.learner_profiles
  for each row execute function public.engman_newest_wins();

drop trigger if exists word_progress_newest_wins on public.word_progress;
create trigger word_progress_newest_wins
  before update on public.word_progress
  for each row execute function public.engman_newest_wins();

drop trigger if exists daily_stats_merge on public.daily_stats;
create trigger daily_stats_merge
  before update on public.daily_stats
  for each row execute function public.engman_daily_merge();

-- ------------------------------------------- satır bazlı güvenlik (RLS) --
-- Her kullanıcı yalnızca kendi satırlarını görür ve değiştirir.

alter table public.learner_profiles enable row level security;
alter table public.word_progress    enable row level security;
alter table public.review_logs      enable row level security;
alter table public.daily_stats      enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['learner_profiles', 'word_progress', 'review_logs', 'daily_stats'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)',
      t
    );
  end loop;
end;
$$;

grant select, insert, update, delete on
  public.learner_profiles, public.word_progress, public.review_logs, public.daily_stats
  to authenticated;
-- Giriş yapmamış (anon) istekler bu tablolara hiç erişemesin
revoke all on
  public.learner_profiles, public.word_progress, public.review_logs, public.daily_stats
  from anon;

-- -------------------------------------------------------------- uyanık tut --
-- Ücretsiz Supabase projeleri bir süre istek almazsa duraklatılır.
-- scripts/keepalive.mjs ve .github/workflows/keepalive.yml bunu düzenli çağırır.
-- Hiçbir kullanıcı verisini okumaz; yalnızca veritabanına küçük bir sorgu gider.
create or replace function public.engman_ping()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select now();
$$;

revoke all on function public.engman_ping() from public;
grant execute on function public.engman_ping() to anon, authenticated;
