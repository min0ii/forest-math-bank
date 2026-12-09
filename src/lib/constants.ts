// DB의 허용 목록과 같아야 한다 (supabase/migrations 0001~0003)
export const EXAMS = ['6월', '9월', '수능', '예비'] as const
export type Exam = (typeof EXAMS)[number]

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

// 학년도에 맞는 구역: 2022학년도~ 공통·선택과목, ~2021학년도 이과/문과
export function sectionsForYear(year: number): readonly Section[] {
  return year >= 2022 ? ['공통', '미적분', '확률과 통계', '기하'] : ['이과', '문과']
}

// 선생님이 웹에서 올린 해설 사진 위치 (solution-images 안): teacher-uploads/<선생님 Linkademy id>/<무작위>.jpg
export const TEACHER_UPLOAD_DIR = 'teacher-uploads'
