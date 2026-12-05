-- =====================================================================
-- 포레스트 매스 문제 DB — 0003: 옛 시험 구역을 '이과 / 문과'로 통일
--   선생님이 말하는 방식("16 수능 이과 30번")대로 기록한다. (2026-12-05 결정)
--   원래 시험지 표기는 학년도로 정해지므로 언제든 되살릴 수 있다.
--
--     학년도              이과    문과
--     ~2004               자연    인문
--     2005~2013           가형    나형
--     2014~2016 (14 예비) B형     A형
--     2017~2021           가형    나형
--     2022~               공통 + 미적분 / 확률과 통계 / 기하 (그대로)
--
--   같은 문제가 이과·문과에 모두 나왔으면 이과 번호 하나로만 기록한다.
-- =====================================================================

-- 1. 옛 규칙을 풀고
alter table problems drop constraint problems_section_check;

-- 2. 이미 들어간 값을 바꾸고 (문항, 대기함의 추측 값)
update problems set section = case section
  when '가형' then '이과' when 'B형' then '이과' when '자연' then '이과'
  when '나형' then '문과' when 'A형' then '문과' when '인문' then '문과'
  else section end
where section in ('가형', '나형', 'A형', 'B형', '인문', '자연');

update pending_pages set guess_section = case guess_section
  when '가형' then '이과' when 'B형' then '이과' when '자연' then '이과'
  when '나형' then '문과' when 'A형' then '문과' when '인문' then '문과'
  else guess_section end
where guess_section in ('가형', '나형', 'A형', 'B형', '인문', '자연');

-- 3. 새 규칙
alter table problems add constraint problems_section_check
  check (section in ('공통', '미적분', '확률과 통계', '기하', '이과', '문과'));
