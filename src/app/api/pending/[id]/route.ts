import { NextResponse, type NextRequest } from 'next/server'
import { getViewer } from '@/lib/server/viewer'
import { bank, safe } from '@/lib/server/bank'
import { EXAMS, SECTIONS, type AnswerFormat } from '@/lib/constants'

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status })

type ResolveBody = {
  action: 'resolve'
  year: number; exam: string; section: string; number: number
  answerFormat: AnswerFormat; answers: string[]; score?: number | null
}
type DiscardBody = { action: 'discard'; memo?: string }

// 선생님 전용: 대기함 1건 처리
//  resolve → 문항(없으면 새로)에 이 쪽 사진을 해설로 붙이고 '완료'
//  discard → 쓰지 않음('버림'), 사유 메모
export const POST = safe(async (req: NextRequest, ctx: RouteContext<'/api/pending/[id]'>) => {
  const r = await getViewer(req, ['teacher'])
  if ('error' in r) return r.error
  const { id } = await ctx.params
  const body = (await req.json()) as ResolveBody | DiscardBody
  const db = bank()

  const { data: page } = await db.from('pending_pages')
    .select('id, status, source_file, source_pages, image_paths').eq('id', id).maybeSingle()
  if (!page) return bad('대기함 항목을 찾을 수 없어요.', 404)
  if (page.status !== 'pending') return bad('이미 처리된 항목이에요.', 409)

  const now = new Date().toISOString()

  if (body.action === 'discard') {
    const { error } = await db.from('pending_pages').update({
      status: 'discarded', resolved_by: r.viewer.id, resolved_at: now, memo: body.memo?.trim() || null,
    }).eq('id', id).eq('status', 'pending')
    if (error) return bad('처리하지 못했어요.', 500)
    return NextResponse.json({ ok: true })
  }

  if (body.action !== 'resolve') return bad('알 수 없는 요청이에요.')

  // ── 입력 확인 ──
  const year = Number(body.year), number = Number(body.number)
  const answers = (body.answers ?? []).map(a => String(a).trim()).filter(Boolean)
  if (!Number.isInteger(year) || year < 1994 || year > 2100) return bad('학년도를 확인해 주세요.')
  if (!(EXAMS as readonly string[]).includes(body.exam)) return bad('시험 종류를 골라 주세요.')
  if (!(SECTIONS as readonly string[]).includes(body.section)) return bad('구역을 골라 주세요.')
  if (!Number.isInteger(number) || number < 1 || number > 50) return bad('문항 번호를 확인해 주세요.')
  if (body.answerFormat !== 'multiple_choice' && body.answerFormat !== 'short_answer') return bad('객관식/주관식을 골라 주세요.')
  if (answers.length === 0) return bad('정답을 입력해 주세요.')
  if (body.answerFormat === 'multiple_choice' && answers.some(a => !['1', '2', '3', '4', '5'].includes(a))) {
    return bad('객관식 정답은 1~5 중에서 골라 주세요.')
  }

  // ── 시험: 없으면 등록 ──
  let { data: source } = await db.from('sources').select('id')
    .eq('kind', 'kice').eq('school_year', year).eq('exam', body.exam).maybeSingle()
  if (!source) {
    const ins = await db.from('sources').insert({ kind: 'kice', school_year: year, exam: body.exam }).select('id').single()
    if (ins.error) return bad('시험을 등록하지 못했어요.', 500)
    source = ins.data
  }

  // ── 문항: 있으면 정답이 같은지 확인, 없으면 새로 ──
  const { data: existing } = await db.from('problems').select('id, answers, answer_format')
    .eq('source_id', source.id).eq('section', body.section).eq('number', number).maybeSingle()
  let problemId: string
  if (existing) {
    const same = existing.answer_format === body.answerFormat
      && [...existing.answers].sort().join(',') === [...answers].sort().join(',')
    if (!same) {
      return bad(`이미 등록된 문항이고 정답이 달라요 (등록된 정답: ${existing.answers.join(', ')}). 번호나 정답을 다시 확인해 주세요.`, 409)
    }
    problemId = existing.id
  } else {
    const ins = await db.from('problems').insert({
      source_id: source.id, section: body.section, number,
      answer_format: body.answerFormat, answers, score: body.score ?? null, created_by: r.viewer.id,
    }).select('id').single()
    if (ins.error) return bad('문항을 등록하지 못했어요.', 500)
    problemId = ins.data.id
  }

  // ── 해설: 이 문항의 마지막 순서 다음으로 붙이기 ──
  const { data: last } = await db.from('problem_solutions').select('order_num')
    .eq('problem_id', problemId).order('order_num', { ascending: false }).limit(1).maybeSingle()
  const sol = await db.from('problem_solutions').insert({
    problem_id: problemId, order_num: (last?.order_num ?? 0) + 1,
    image_paths: page.image_paths, source_file: page.source_file, source_pages: page.source_pages,
    created_by: r.viewer.id,
  })
  if (sol.error) {
    const dup = sol.error.code === '23505'
    return bad(dup ? '이 쪽은 이미 이 문항의 해설로 들어가 있어요.' : '해설을 붙이지 못했어요.', dup ? 409 : 500)
  }

  const { error } = await db.from('pending_pages').update({
    status: 'done', problem_id: problemId, resolved_by: r.viewer.id, resolved_at: now,
  }).eq('id', id).eq('status', 'pending')
  if (error) return bad('해설은 붙였지만 대기함 상태를 바꾸지 못했어요. 새로 고침 후 확인해 주세요.', 500)

  return NextResponse.json({ ok: true, problemId })
})
