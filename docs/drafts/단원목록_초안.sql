-- ⚠️ 참고용 초안입니다. 실행하지 마세요.
-- 각 단계에서 확정한 부분만 골라 supabase/migrations/ 에 새 번호로 추가합니다.

-- =====================================================================
-- 2022 개정 교육과정 과목·대단원 (초안 — 선생님 확인 필요)
-- 소단원(minor)은 선생님 수업 단원에 맞춰 나중에 추가한다.
-- =====================================================================

insert into curriculum_units (level, code, name, order_num) values
  ('subject', 'CM1',  '공통수학1',   1),
  ('subject', 'CM2',  '공통수학2',   2),
  ('subject', 'ALG',  '대수',        3),
  ('subject', 'CAL1', '미적분Ⅰ',    4),
  ('subject', 'PS',   '확률과 통계', 5),
  ('subject', 'CAL2', '미적분Ⅱ',    6),
  ('subject', 'GEO',  '기하',        7);

insert into curriculum_units (level, parent_id, code, name, order_num)
select 'major', p.id, m.code, m.name, m.order_num
from (values
  ('CM1',  'CM1-01',  '다항식',               1),
  ('CM1',  'CM1-02',  '방정식과 부등식',      2),
  ('CM1',  'CM1-03',  '경우의 수',            3),
  ('CM1',  'CM1-04',  '행렬',                 4),
  ('CM2',  'CM2-01',  '도형의 방정식',        1),
  ('CM2',  'CM2-02',  '집합과 명제',          2),
  ('CM2',  'CM2-03',  '함수와 그래프',        3),
  ('ALG',  'ALG-01',  '지수함수와 로그함수',  1),
  ('ALG',  'ALG-02',  '삼각함수',             2),
  ('ALG',  'ALG-03',  '수열',                 3),
  ('CAL1', 'CAL1-01', '함수의 극한과 연속',   1),
  ('CAL1', 'CAL1-02', '미분',                 2),
  ('CAL1', 'CAL1-03', '적분',                 3),
  ('PS',   'PS-01',   '경우의 수',            1),
  ('PS',   'PS-02',   '확률',                 2),
  ('PS',   'PS-03',   '통계',                 3),
  ('CAL2', 'CAL2-01', '수열의 극한',          1),
  ('CAL2', 'CAL2-02', '미분법',               2),
  ('CAL2', 'CAL2-03', '적분법',               3),
  ('GEO',  'GEO-01',  '이차곡선',             1),
  ('GEO',  'GEO-02',  '공간도형과 공간좌표',  2),
  ('GEO',  'GEO-03',  '벡터',                 3)
) as m(parent_code, code, name, order_num)
join curriculum_units p on p.code = m.parent_code;
