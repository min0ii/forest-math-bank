-- =====================================================================
-- 포레스트 매스 문제 DB — 0002: 해설지 입력 준비
--   1) 시험 종류에 '예비' 추가 (예비시행·예시문항)
--   2) 해설에 원본 위치(파일·쪽) 기록
--   3) 확인 대기함: 의심 기준에 걸린 해설 쪽을 담아 두고
--      선생님이 앱에서 직접 입력·확정한다
-- 결정 배경: docs/해설지_분석.md 「입력 방식 결정」
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. 시험 종류: 6월 / 9월 / 수능 / 예비
--    예: 05-예, 14-예, 22-예, 28-예 (2005·2014·2022·2028학년도)
-- ---------------------------------------------------------------------
alter table sources drop constraint sources_exam_check;
alter table sources add  constraint sources_exam_check
  check (exam in ('6월', '9월', '수능', '예비'));

-- ---------------------------------------------------------------------
-- 2. 해설의 원본 위치
--    번호가 틀린 해설을 나중에 발견했을 때 원본 쪽을 바로 찾기 위함
-- ---------------------------------------------------------------------
alter table problem_solutions
  add column source_file  text,    -- 예: '대수 평가원 해설지(2021학년도~)_261203_153252.pdf'
  add column source_pages int[],   -- 예: {12,13} (이어지는 쪽 포함)
  add constraint problem_solutions_source_check
    check ((source_file is null) = (source_pages is null)
           and (source_pages is null or cardinality(source_pages) >= 1));

-- 같은 문항에 같은 원본 쪽이 두 번 들어가지 않게 (입력을 다시 돌려도 중복 방지)
-- 한 해설이 두 문항일 때(예: 21-수-10(가), 28(나))는 문항마다 1행씩 허용된다.
create unique index problem_solutions_source_uniq
  on problem_solutions (problem_id, source_file, (source_pages[1]))
  where source_file is not null;

-- ---------------------------------------------------------------------
-- 3. 확인 대기함 (해설 1개 = 1행, 이어지는 쪽 포함)
-- ---------------------------------------------------------------------
create table pending_pages (
  id                uuid primary key default gen_random_uuid(),
  source_file       text  not null,
  source_pages      int[] not null check (cardinality(source_pages) >= 1),
  image_paths       text[] not null check (cardinality(image_paths) >= 1),  -- Storage: solution-images/…

  -- AI가 읽은 그대로
  raw_header        text,   -- 예: '03-평', '21-수-10(가), 28(나)'
  raw_answer        text,   -- 예: '④', '457' (못 읽었으면 비움)

  -- AI의 짐작 (모르면 비움). 선생님 입력 화면에 미리 채워 둘 값
  guess_school_year int,
  guess_exam        text,
  guess_section     text,
  guess_number      int,

  reasons           text[] not null check (cardinality(reasons) >= 1),  -- 걸린 이유
  status            text not null default 'pending'
                      check (status in ('pending', 'done', 'discarded')),  -- 대기 / 완료 / 버림
  problem_id        uuid references problems(id) on delete restrict,       -- 완료 시 옮긴 문항
  resolved_by       uuid,                                                  -- Linkademy 계정 id
  resolved_at       timestamptz,
  memo              text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  check (status <> 'done' or problem_id is not null),         -- 완료면 옮긴 문항이 있어야 함
  check ((status = 'pending') = (resolved_at is null))        -- 처리했으면 처리 시각이 있어야 함
);

-- 같은 원본 쪽이 대기함에 두 번 들어가지 않게
create unique index pending_pages_source_uniq
  on pending_pages (source_file, (source_pages[1]));
create index pending_pages_status_idx on pending_pages (status, created_at);

create trigger pending_pages_updated_at before update on pending_pages
  for each row execute function set_updated_at();

-- 보안: 다른 표와 같이 서버만 접근
alter table pending_pages enable row level security;
revoke all on pending_pages from anon, authenticated;
