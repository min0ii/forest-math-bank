// DB의 허용 목록과 같아야 한다 (supabase/migrations 0001~0004)

// ── 시험 종류 (0004) ──
export const KINDS = ['kice', 'edu', 'military', 'police'] as const
export type Kind = (typeof KINDS)[number]
export const KIND_LABEL: Record<Kind, string> = { kice: '평가원', edu: '교육청', military: '사관학교', police: '경찰대' }
export const isKind = (k: unknown): k is Kind => (KINDS as readonly unknown[]).includes(k)

// ── 시험 (종류마다 다름) ──
//  평가원: 6월·9월·수능·예비 / 교육청: '고3 3월'처럼 학년 + 월 / 사관학교·경찰대: '1차' 하나
export const EXAMS = ['6월', '9월', '수능', '예비'] as const
export type Exam = (typeof EXAMS)[number]
export const EDU_GRADES = ['고3', '고2', '고1'] as const
export const EDU_MONTHS = ['3월', '4월', '5월', '6월', '7월', '9월', '10월', '11월'] as const
export const SINGLE_EXAM = '1차'

export function isValidExam(kind: Kind, exam: string): boolean {
  if (kind === 'kice') return (EXAMS as readonly string[]).includes(exam)
  if (kind === 'edu') return /^고[123] ([3-9]|1[01])월$/.test(exam)
  return exam === SINGLE_EXAM
}

// 시험 고르는 순서 (교육청: 고3 → 고1, 같은 학년은 월 순서)
export function examOrder(kind: Kind, exam: string): number {
  if (kind === 'kice') return (EXAMS as readonly string[]).indexOf(exam)
  const m = /^고([123]) (\d+)월$/.exec(exam)
  return m ? (3 - Number(m[1])) * 100 + Number(m[2]) : 0
}

// 화면에 보이는 시험 이름: '2024학년도 6월' / '2024학년도 교육청 고3 3월' / '2025학년도 사관학교'
export function examTitle(kind: Kind, year: number, exam: string): string {
  if (kind === 'kice') return `${year}학년도 ${exam}`
  if (kind === 'edu') return `${year}학년도 교육청 ${exam}`
  return `${year}학년도 ${KIND_LABEL[kind]}`
}

// 옛 시험(~2021학년도)은 시험지 표기(가형·나형·A형·B형·인문·자연) 대신 이과/문과로 기록한다 (0003)
//   이과 = 가형 · B형 · 자연, 문과 = 나형 · A형 · 인문
//   같은 문제가 이과·문과에 모두 나왔으면 이과 번호 하나로만 기록한다.
export const SECTIONS = [
  '공통', '미적분', '확률과 통계', '기하', '이과', '문과',
] as const
export type Section = (typeof SECTIONS)[number]

export type AnswerFormat = 'multiple_choice' | 'short_answer'

// Storage 버킷. DB의 image_paths 에는 버킷 안의 경로만 저장한다 (예: '2024/06/공통-15-1.png')
export const BUCKET_PROBLEM = 'problem-images'
export const BUCKET_SOLUTION = 'solution-images'

// 시험에 맞는 구역
//  평가원·사관학교: 2022학년도~ 공통·선택과목, ~2021학년도 이과/문과
//  교육청 고3: 2021학년도~(2022 수능 체제로 치른 해부터) 공통·선택과목, 그 전 이과/문과
//  교육청 고2: 2021학년도~ 공통 하나, 그 전엔 공통 또는 이과/문과 / 교육청 고1·경찰대: 공통 하나
const NEW: readonly Section[] = ['공통', '미적분', '확률과 통계', '기하']
const OLD: readonly Section[] = ['이과', '문과']
export function sectionsFor(kind: Kind, year: number, exam: string): readonly Section[] {
  if (kind === 'police') return ['공통']
  if (kind === 'edu') {
    if (exam.startsWith('고1')) return ['공통']
    if (exam.startsWith('고2')) return year >= 2021 ? ['공통'] : ['공통', '이과', '문과']
    return year >= 2021 ? NEW : OLD
  }
  return year >= 2022 ? NEW : OLD
}

// 선생님이 웹에서 올린 해설 사진 위치 (solution-images 안): teacher-uploads/<선생님 Linkademy id>/<무작위>.jpg
export const TEACHER_UPLOAD_DIR = 'teacher-uploads'
