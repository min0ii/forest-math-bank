-- =====================================================================
-- 포레스트 매스 문제 DB — 0004: 평가원 말고도 교육청·사관학교·경찰대 기출 (2026-12-09)
--
--   kind (시험 종류)   exam (시험)                         school_year
--   kice   평가원      '6월' '9월' '수능' '예비'           시험지에 적힌 학년도
--   edu    교육청      '고3 3월' '고2 11월' … (학년 + 월)  시험지에 적힌 학년도 (= 시행 연도)
--   military 사관학교  '1차'                               시험지에 적힌 학년도 (전년도 시행)
--   police 경찰대      '1차'                               시험지에 적힌 학년도 (전년도 시행)
--
--   구역(section)은 그대로: 공통 / 미적분 / 확률과 통계 / 기하 / 이과 / 문과
--   (교육청 고1·고2처럼 한 가지 시험지면 '공통')
-- =====================================================================

-- 1. 시험 종류
alter table sources drop constraint sources_kind_check;
alter table sources add constraint sources_kind_check
  check (kind in ('kice', 'edu', 'military', 'police'));

-- 2. 시험 이름은 종류마다 다르게
alter table sources drop constraint sources_exam_check;
alter table sources add constraint sources_exam_check check (
     (kind = 'kice'                    and exam in ('6월', '9월', '수능', '예비'))
  or (kind = 'edu'                     and exam ~ '^고[123] ([3-9]|1[01])월$')
  or (kind in ('military', 'police')   and exam = '1차')
);

-- 3. 확인 대기함: 해설지에서 짐작한 시험 종류 (교육청·사관학교·경찰대 해설지를 넣을 때 씀)
alter table pending_pages add column guess_kind text not null default 'kice'
  check (guess_kind in ('kice', 'edu', 'military', 'police'));
