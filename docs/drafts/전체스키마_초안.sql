-- ⚠️ 참고용 초안입니다. 실행하지 마세요.
-- 각 단계에서 확정한 부분만 골라 supabase/migrations/ 에 새 번호로 추가합니다.

-- =====================================================================
-- 포레스트 매스 문제 DB — 초기 스키마 (초안)
-- Linkademy와 완전히 별개인 Supabase 프로젝트에서 실행한다.
-- 원칙: 문항 1개 = problems 1행 / 수식 원본은 한글 수식 스크립트
-- 로그인: Linkademy 계정으로 확인한다. 이 DB에는 사용자 계정이 없고,
--         검색 사이트 서버(service_role 키)만 읽고 쓸 수 있다.
--         created_by 등의 사용자 id는 Linkademy 계정 id다.
-- 자세한 설명: docs/설계.md
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. 열거형
-- ---------------------------------------------------------------------
create type source_kind as enum (
  'kice',        -- 평가원 (6·9월 모의평가, 수능)
  'office',      -- 교육청 학력평가
  'own',         -- 자체교재 (뿌리·기둥·열매)
  'ai_variant'   -- AI 변형 문항
);

create type problem_role   as enum ('example', 'practice', 'real');        -- 예제·연습·실전 (가칭)
create type answer_format  as enum ('multiple_choice', 'short_answer');    -- 객관식·주관식
create type review_status  as enum ('unreviewed', 'passed', 'rejected');   -- 미검수·검수 완료·반려
create type solution_kind  as enum ('typed', 'image');                     -- 입력한 풀이·그림(사진·스캔·PDF에서 잘라낸 것)
create type solution_author as enum ('teacher', 'official', 'ai');         -- 선생님·공식 해설·AI
create type output_kind    as enum ('test', 'workbook', 'wrong_note');     -- 시험지형·교재형·오답노트형

-- ---------------------------------------------------------------------
-- 1. 공통 함수
-- ---------------------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. 현행 교육과정 단원 트리 (과목 → 대단원 → 소단원)
-- ---------------------------------------------------------------------
create table curriculum_units (
  id         uuid primary key default gen_random_uuid(),
  curriculum text not null default '2022',
  parent_id  uuid references curriculum_units(id) on delete restrict,
  level      text not null check (level in ('subject', 'major', 'minor')),
  code       text not null unique,          -- 예: ALG, ALG-02, ALG-02-01
  name       text not null,
  order_num  int  not null default 0,
  created_at timestamptz not null default now(),
  check ((level = 'subject') = (parent_id is null))
);
create index curriculum_units_parent_idx on curriculum_units(parent_id);

-- ---------------------------------------------------------------------
-- 3. 출처 (시험지 1회분 또는 교재 1권 = 1행)
--    예: "2026학년도 수능", "2025년 3월 고2 학력평가", "뿌리 대수"
-- ---------------------------------------------------------------------
create table sources (
  id              uuid primary key default gen_random_uuid(),
  kind            source_kind not null check (kind <> 'ai_variant'),
  title           text not null,
  held_year       int      check (held_year between 1990 and 2100),  -- 시행 연도 (학년도 아님)
  held_month      smallint check (held_month between 1 and 12),
  -- 평가원 시험의 학년도 (6·9월 모평과 수능은 시행 다음 해 학년도). 검색은 이 칸으로 한다.
  school_year     int generated always as
                    (case when kind = 'kice' then held_year + 1 end) stored,
  grade           smallint check (grade between 1 and 3),             -- 고1·고2·고3
  orig_curriculum text,     -- 시행 당시 교육과정: '2009', '2015', '2022' …
  book_series     text check (book_series in ('뿌리', '기둥', '열매')),
  memo            text,
  created_at      timestamptz not null default now(),
  check (kind = 'own' or (held_year is not null and held_month is not null and grade is not null)),
  check (kind = 'own' or book_series is null)
);
-- 같은 시험(종류·연도·월·학년)은 한 번만 등록
create unique index sources_exam_uniq on sources(kind, held_year, held_month, grade)
  where kind in ('kice', 'office');
create index sources_school_year_idx on sources(school_year, held_month) where kind = 'kice';

-- ---------------------------------------------------------------------
-- 4. 문항 (문항 1개 = 1행)
--    body / choices / answer_display 는 "조각(runs)" JSON 배열.
--    형식은 docs/설계.md 「본문 조각 형식」 참고.
-- ---------------------------------------------------------------------
create table problems (
  id                uuid primary key default gen_random_uuid(),
  no                bigint generated always as identity unique,   -- 사람이 부르는 번호 (문항 #1234)

  -- 출처
  source_kind       source_kind not null,
  source_id         uuid references sources(id) on delete restrict,
  source_section    text,      -- 같은 시험 안의 구분: '공통', '미적분', '가형', '나형' …
  source_number     int check (source_number > 0),   -- 원래 문항 번호
  origin_problem_id uuid references problems(id) on delete restrict,  -- 변형 문항의 원본

  -- 분류
  unit_id           uuid references curriculum_units(id) on delete restrict,  -- 현행 기준 단원
  role              problem_role,
  answer_format     answer_format not null,
  score             smallint check (score > 0),                  -- 배점
  difficulty        smallint check (difficulty between 1 and 5), -- 1(쉬움)~5(어려움)
  tags              text[] not null default '{}',

  -- 본문 (원본: 한글 수식 조각)
  body              jsonb not null default '[]' check (jsonb_typeof(body) = 'array'),
  choices           jsonb,      -- 객관식 보기: 조각 배열의 배열 (보통 5개)

  -- 웹 표시용 (한글 수식 → LaTeX 자동 변환 결과)
  body_latex        text,
  choices_latex     jsonb,
  latex_status      text not null default 'pending' check (latex_status in ('pending', 'ok', 'failed')),
  latex_error       text,

  -- 정답
  answers           text[] not null,  -- 채점용 문자열: 객관식 '1'~'5', 주관식 허용 답안 목록
  answer_display    jsonb,            -- 빠른정답 표시용 조각 (수식이 들어간 답)

  -- AI 변형·검수
  ai_meta           jsonb,            -- 생성 모델, 프롬프트 버전 등
  review_status     review_status not null default 'unreviewed',
  is_printable      boolean generated always as
                      (source_kind <> 'ai_variant' or review_status = 'passed') stored,

  memo              text,
  created_by        uuid,   -- Linkademy 계정 id
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  -- AI 변형은 원본이 반드시 있고 출처(시험지·교재)는 없다. 나머지는 출처가 반드시 있다.
  check (source_kind <> 'ai_variant' or (origin_problem_id is not null and source_id is null)),
  check (source_kind =  'ai_variant' or source_id is not null),
  -- 객관식은 보기 2~5개
  check (answer_format <> 'multiple_choice' or
         case when jsonb_typeof(choices) = 'array'
              then jsonb_array_length(choices) between 2 and 5
              else false end),
  -- 정답은 1개 이상, 객관식 정답은 보기 번호
  check (cardinality(answers) >= 1),
  check (answer_format <> 'multiple_choice' or answers <@ array['1', '2', '3', '4', '5'])
);

-- 같은 출처·구분 안에서 원래 문항 번호는 한 번만
create unique index problems_source_number_uniq
  on problems(source_id, coalesce(source_section, ''), source_number)
  where source_number is not null;

create index problems_unit_idx          on problems(unit_id);
create index problems_source_idx        on problems(source_id);
create index problems_source_kind_idx   on problems(source_kind);
create index problems_review_status_idx on problems(review_status);
create index problems_origin_idx        on problems(origin_problem_id);
create index problems_difficulty_idx    on problems(difficulty);
create index problems_tags_idx          on problems using gin(tags);

create trigger problems_updated_at before update on problems
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- 5. 해설 (문항 1개에 여러 개 가능)
-- ---------------------------------------------------------------------
create table problem_solutions (
  id              uuid primary key default gen_random_uuid(),
  problem_id      uuid not null references problems(id) on delete cascade,
  kind            solution_kind   not null,
  author          solution_author not null default 'teacher',
  body            jsonb check (body is null or jsonb_typeof(body) = 'array'),  -- 한글 수식 조각
  body_latex      text,
  image_paths     text[] not null default '{}',   -- Storage: solution-images/… (여러 장이면 순서대로)
  derived_from_id uuid references problem_solutions(id) on delete set null,  -- 그림 해설 → 변환한 풀이
  is_primary      boolean not null default false, -- 검색·출력에 대표로 보여 줄 해설
  is_style_ref    boolean not null default false, -- AI 해설 문체 학습 자료로 사용
  created_by      uuid,   -- Linkademy 계정 id
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (kind <> 'image' or cardinality(image_paths) >= 1),
  check (kind <> 'typed' or body is not null)
);
create index problem_solutions_problem_idx on problem_solutions(problem_id);
create unique index problem_solutions_one_primary
  on problem_solutions(problem_id) where is_primary;

create trigger problem_solutions_updated_at before update on problem_solutions
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- 6. AI 검수 기록 (검수 1회 = 1행, 마지막 결과가 문항 상태가 됨)
--    checks 예:
--    { "resolve":    {"pass": true,  "answer": "3", "detail": "…"},
--      "sympy":      {"pass": null,  "detail": "계산 검산 불가 문항"},
--      "well_posed": {"pass": true,  "detail": "…"},
--      "style":      {"pass": false, "detail": "…"} }
-- ---------------------------------------------------------------------
create table problem_reviews (
  id             uuid primary key default gen_random_uuid(),
  problem_id     uuid not null references problems(id) on delete cascade,
  reviewer_model text not null,
  checks         jsonb not null check (jsonb_typeof(checks) = 'object'),
  verdict        review_status not null check (verdict <> 'unreviewed'),
  summary        text,
  created_at     timestamptz not null default now()
);
create index problem_reviews_problem_idx on problem_reviews(problem_id, created_at desc);

create or replace function apply_review_verdict() returns trigger
language plpgsql as $$
begin
  update problems set review_status = new.verdict where id = new.problem_id;
  return new;
end;
$$;

create trigger problem_reviews_apply after insert on problem_reviews
  for each row execute function apply_review_verdict();

-- ---------------------------------------------------------------------
-- 7. 출력물 (만든 시험지·교재 기록)
-- ---------------------------------------------------------------------
create table outputs (
  id         uuid primary key default gen_random_uuid(),
  kind       output_kind not null,
  title      text not null,
  options    jsonb not null default '{}',  -- 테마색, 단 구성, 해설 포함 여부 등
  hwpx_path  text,                        -- Storage: outputs/…
  pdf_path   text,
  created_by uuid,   -- Linkademy 계정 id
  created_at timestamptz not null default now()
);

create table output_items (
  output_id  uuid not null references outputs(id) on delete cascade,
  position   int  not null check (position > 0),
  problem_id uuid not null references problems(id) on delete restrict,
  section    text,   -- 교재형의 구역: '예제', '연습' …
  primary key (output_id, position)
);
create index output_items_problem_idx on output_items(problem_id);

-- ---------------------------------------------------------------------
-- 8. 보안: 이 DB는 검색 사이트 서버만 연다
--    - 로그인·역할 확인(선생님/학생, 퇴원 여부)은 서버가 Linkademy에 묻는다.
--    - 서버는 service_role 키로 접속하므로 RLS를 거치지 않는다.
--    - 그 밖의 접속(anon·authenticated 키)은 두 겹으로 막는다:
--      ① RLS를 켜고 허용 규칙을 하나도 두지 않음  ② 표 권한 자체를 회수
-- ---------------------------------------------------------------------
alter table curriculum_units  enable row level security;
alter table sources           enable row level security;
alter table problems          enable row level security;
alter table problem_solutions enable row level security;
alter table problem_reviews   enable row level security;
alter table outputs           enable row level security;
alter table output_items      enable row level security;

revoke all on curriculum_units, sources, problems, problem_solutions,
              problem_reviews, outputs, output_items
  from anon, authenticated;

-- ---------------------------------------------------------------------
-- 9. 파일 저장소 (모두 비공개, 허용 규칙 없음 → 서버만 접근)
--    화면에는 서버가 만든 유효기간 짧은 서명 주소로 보여 준다.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values
  ('problem-figures', 'problem-figures', false),  -- 문제 그림
  ('solution-images', 'solution-images', false),  -- 해설 그림 (손풀이 사진·스캔·PDF에서 잘라낸 것)
  ('outputs',         'outputs',         false)   -- 만든 hwpx·pdf
on conflict (id) do nothing;
