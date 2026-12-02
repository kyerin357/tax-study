-- ─────────────────────────────────────────────────────────────
-- 세법총론 기말 스터디룸 – Supabase 스키마 (폰·PC 진도 연동)
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다.
--
-- 계정마다 한 줄(row)에 풀이 기록 전체(JSON)를 저장합니다.
-- 예전 버전에서 만든 profiles / attempts 테이블은 그대로 두어도 상관없습니다.
-- ─────────────────────────────────────────────────────────────

create table if not exists public.study_state (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

alter table public.study_state enable row level security;

-- 로그인한 사용자에게 테이블 사용 권한 부여 (어떤 줄을 쓸 수 있는지는 아래 정책이 제한)
-- 로그인하지 않은 방문자(anon)에게는 주지 않음
grant select, insert, update, delete on public.study_state to authenticated;

-- 본인 기록만 읽기·쓰기 가능
drop policy if exists "study_state_select_own" on public.study_state;
create policy "study_state_select_own" on public.study_state
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "study_state_insert_own" on public.study_state;
create policy "study_state_insert_own" on public.study_state
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "study_state_update_own" on public.study_state;
create policy "study_state_update_own" on public.study_state
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "study_state_delete_own" on public.study_state;
create policy "study_state_delete_own" on public.study_state
  for delete to authenticated using (user_id = auth.uid());
