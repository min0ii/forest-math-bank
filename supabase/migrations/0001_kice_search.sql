-- =====================================================================
-- 포레스트 매스 문제 DB — 1단계: 평가원 기출 검색
-- "○학년도 6월·9월·수능 ○번" → 문제 그림 · 정답 · 해설 그림
--
-- 1단계에 꼭 필요한 것만 만든다. 문항 유형, 단원, 난이도, AI 변형·검수,
-- 출력물 등은 해당 단계에서 확정한 뒤 다음 번호의 SQL 파일로 추가한다.
-- (목표 설계 전체: docs/설계.md, docs/drafts/)
--
-- 선택지가 바뀔 수 있는 칸은 enum 대신 "글자 + 허용 목록(check)"으로 둔다.
-- 허용 목록은 나중에 쉽게 늘리거나 바꿀 수 있다.
--
-- 로그인은 Linkademy 계정으로 확인한다. 이 DB는 검색 사이트 서버
-- (service_role 키)만 읽고 쓴다. created_by는 Linkademy 계정 id다.
-- =====================================================================

create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. 시험 (시험지 1회분 = 1행). 1단계는 평가원 시험만.
--    예: 2026학년도 수능 → school_year = 2026, exam = '수능'
-- ---------------------------------------------------------------------
create table sources (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'kice' check (kind in ('kice')),   -- 나중에 교육청 등 추가
  school_year int  not null check (school_year between 1994 and 2100), -- 학년도
  exam        text not null check (exam in ('6월', '9월', '수능')),
  memo        text,
  created_at  timestamptz not null default now(),
  unique (kind, school_year, exam)
);

-- ---------------------------------------------------------------------
-- 2. 문항 (문항 1개 = 1행)
--    section(구역): 같은 시험 안에서 번호가 겹치는 묶음
--      2022학년도~      : 공통 / 미적분 / 확률과 통계 / 기하
--      2017~2021학년도  : 가형 / 나형
--      2014~2016학년도  : A형 / B형
--      2005~2013학년도  : 가형 / 나형
--      ~2004학년도      : 인문 / 자연
-- ---------------------------------------------------------------------
create table problems (
  id              uuid primary key default gen_random_uuid(),
  no              bigint generated always as identity unique,  -- 사람이 부르는 번호 (문항 #1234)
  source_id       uuid not null references sources(id) on delete restrict,
  section         text not null check (section in (
                    '공통', '미적분', '확률과 통계', '기하',
                    '가형', '나형', 'A형', 'B형', '인문', '자연')),
  number          int  not null check (number between 1 and 50),   -- 원래 문항 번호
  answer_format   text not null check (answer_format in ('multiple_choice', 'short_answer')),
  score           numeric(3, 1) check (score > 0),                  -- 배점
  question_images text[] not null default '{}',  -- 문제 그림 (Storage: problem-images/…, 여러 장이면 순서대로)
  answers         text[] not null,               -- 채점용 정답: 객관식 '1'~'5', 주관식 허용 답안 목록 (Linkademy와 같은 규칙)
  memo            text,
  created_by      uuid,                          -- Linkademy 계정 id
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (source_id, section, number),           -- 같은 시험·구역·번호는 한 번만
  check (cardinality(answers) >= 1),
  check (answer_format <> 'multiple_choice' or answers <@ array['1', '2', '3', '4', '5'])
);

create trigger problems_updated_at before update on problems
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- 3. 해설 (문항 1개에 여러 개 가능: 선생님 손풀이, PDF 해설 …)
-- ---------------------------------------------------------------------
create table problem_solutions (
  id          uuid primary key default gen_random_uuid(),
  problem_id  uuid not null references problems(id) on delete cascade,
  order_num   int  not null default 1 check (order_num > 0),  -- 보여 주는 순서 (1번이 대표)
  title       text,             -- 예: '선생님 손풀이', 'PDF 해설'
  image_paths text[] not null,  -- 해설 그림 (Storage: solution-images/…, 여러 장이면 순서대로)
  created_by  uuid,             -- Linkademy 계정 id
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (problem_id, order_num),
  check (cardinality(image_paths) >= 1)
);

create trigger problem_solutions_updated_at before update on problem_solutions
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- 4. 보안: 검색 사이트 서버만 연다
--    서버(service_role)는 RLS를 거치지 않는다. 그 밖의 접속은 두 겹으로 막는다:
--    ① RLS를 켜고 허용 규칙을 두지 않음  ② 표 권한 자체를 회수
-- ---------------------------------------------------------------------
alter table sources           enable row level security;
alter table problems          enable row level security;
alter table problem_solutions enable row level security;

revoke all on sources, problems, problem_solutions from anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. 파일 저장소 (비공개, 허용 규칙 없음 → 서버만 접근)
--    화면에는 서버가 만든 짧은 유효기간의 서명 주소로 보여 준다.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values
  ('problem-images',  'problem-images',  false),  -- 문제 그림
  ('solution-images', 'solution-images', false)   -- 해설 그림 (손풀이 사진·스캔·PDF에서 잘라낸 것)
on conflict (id) do nothing;
