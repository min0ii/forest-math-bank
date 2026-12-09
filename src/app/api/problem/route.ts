import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/server/viewer'
import { bank, signedUrls, safe } from '@/lib/server/bank'
import { BUCKET_PROBLEM, BUCKET_SOLUTION, isKind } from '@/lib/constants'
import { sourceId } from '@/lib/server/sources'

// GET /api/problem?kind=kice&year=2024&exam=6월&section=공통&number=15 (kind 없으면 평가원)
// → 정답 · 문제 그림 · 해설 그림 (순서대로)
export const GET = safe(async (req: Request) => {
  const r = await getViewer(req)
  if ('error' in r) return r.error

  const q = new URL(req.url).searchParams
  const kind = q.get('kind') ?? 'kice'
  if (!isKind(kind)) return NextResponse.json({ error: '시험 종류를 확인해 주세요.' }, { status: 400 })
  const year = Number(q.get('year'))
  const exam = q.get('exam') ?? ''
  const section = q.get('section') ?? ''
  const number = Number(q.get('number'))
  if (!year || !exam || !section || !number) {
    return NextResponse.json({ error: '학년도·시험·구역·번호를 모두 골라 주세요.' }, { status: 400 })
  }

  const db = bank()
  const sid = await sourceId(db, kind, year, exam)
  if (!sid) return NextResponse.json({ error: '등록되지 않은 시험이에요.' }, { status: 404 })

  const { data: problem } = await db.from('problems')
    .select('id, answer_format, score, answers, question_images')
    .eq('source_id', sid).eq('section', section).eq('number', number).maybeSingle()
  if (!problem) return NextResponse.json({ error: '아직 등록되지 않은 문항이에요.' }, { status: 404 })

  const { data: sols } = await db.from('problem_solutions')
    .select('id, title, image_paths, created_by, source_file').eq('problem_id', problem.id).order('order_num')

  try {
    const questionImages = await signedUrls(BUCKET_PROBLEM, problem.question_images ?? [])
    const solutions = await Promise.all((sols ?? []).map(async s => ({
      id: s.id, title: s.title, images: await signedUrls(BUCKET_SOLUTION, s.image_paths),
      // 지울 수 있음: 내가 웹에서 올린 해설, 또는 관리자면 모든 해설
      canDelete: r.viewer.isAdmin || (!s.source_file && s.created_by === r.viewer.id),
    })))
    return NextResponse.json({
      problem: {
        kind, year, exam, section, number,
        answerFormat: problem.answer_format, score: problem.score, answers: problem.answers,
        questionImages, solutions,
      },
    })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
})
