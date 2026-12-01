-- ─────────────────────────────────────────────────────────────
-- 세법총론 기말 스터디 – Supabase 스키마
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 Run 하세요.
-- ─────────────────────────────────────────────────────────────

-- 1) 프로필 (학생/선생님)
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null,
  student_no  text not null default '',
  role        text not null default 'student' check (role in ('student', 'teacher')),
  created_at  timestamptz not null default now()
);

-- 2) 풀이 기록
create table if not exists public.attempts (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  qid         text not null,
  chapter     text not null,
  kind        text not null check (kind in ('mcq', 'short', 'calc')),
  correct     boolean not null,
  answer      text,
  created_at  timestamptz not null default now()
);
create index if not exists attempts_user_idx on public.attempts (user_id, created_at);
create index if not exists attempts_qid_idx on public.attempts (qid);

-- 3) 선생님 여부 확인 함수 (RLS 재귀 방지용 security definer)
create or replace function public.is_teacher()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher');
$$;

-- 4) 가입 시 프로필 자동 생성 (회원가입 폼의 이름/학번 사용)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, student_no)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'name', ''), new.email),
    coalesce(new.raw_user_meta_data->>'student_no', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5) 행 수준 보안(RLS)
alter table public.profiles enable row level security;
alter table public.attempts enable row level security;

-- profiles: 본인 또는 선생님만 조회
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_teacher());

-- profiles: 본인 프로필을 학생 역할로만 생성 가능 (트리거 실패 대비)
drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self" on public.profiles
  for insert to authenticated
  with check (id = auth.uid() and role = 'student');
-- ※ update 정책은 만들지 않습니다 → 학생이 스스로 role 을 teacher 로 바꿀 수 없음

-- attempts: 본인 기록만 추가
drop policy if exists "attempts_insert_self" on public.attempts;
create policy "attempts_insert_self" on public.attempts
  for insert to authenticated
  with check (user_id = auth.uid());

-- attempts: 본인 또는 선생님만 조회
drop policy if exists "attempts_select" on public.attempts;
create policy "attempts_select" on public.attempts
  for select to authenticated
  using (user_id = auth.uid() or public.is_teacher());

-- 5-1) 테이블 접근 권한 (새 프로젝트는 자동 부여되지 않음)
--      로그인한 사용자(authenticated)에게만 조회·추가 권한. 실제 범위는 위 RLS 정책이 제한.
grant usage on schema public to authenticated;
grant select, insert on public.profiles to authenticated;
grant select, insert on public.attempts to authenticated;
grant execute on function public.is_teacher() to authenticated;

-- 6) 실시간(선생님 화면 자동 갱신)
do $$
begin
  alter publication supabase_realtime add table public.attempts;
exception when duplicate_object then null;
end $$;

-- ─────────────────────────────────────────────────────────────
-- 7) 선생님 계정 지정 (선생님이 사이트에서 회원가입한 뒤 실행)
--    아래 이메일을 선생님 이메일로 바꿔서 실행하세요.
-- update public.profiles set role = 'teacher'
--   where id = (select id from auth.users where email = 'teacher@example.com');
-- ─────────────────────────────────────────────────────────────
