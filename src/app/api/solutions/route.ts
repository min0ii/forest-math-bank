import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/server/viewer'
import { bank, safe } from '@/lib/server/bank'
import { EXAMS, TEACHER_UPLOAD_DIR, sectionsForYear, type AnswerFormat } from '@/lib/constants'

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status })

type Body = {
  year: number; exam: string; section: string; number: number
  paths: string[]                                  // /api/upload 가 돌려준 사진 위치 (보여 줄 순서대로)
  answerFormat?: AnswerFormat; answers?: string[]  // 아직 없는 문항일 때만 필요
}

// 선생님 전용: 손풀이 해설 1개(사진 여러 장)를 문항에 붙인다. 문항이 없으면 정답과 함께 새로 만든다.
export const POST = safe(async (req: Request) => {
  const r = await getViewer(req, ['teacher'])
  if ('error' in r) return r.error
  const body = (await req.json()) as Body
  const db = bank()

  // ── 입력 확인 ──
  const year = Number(body.year), number = Number(body.number)
  if (!Number.isInteger(year) || year < 1994 || year > 2100) return bad('학년도를 확인해 주세요.')
  if (!(EXAMS as readonly string[]).includes(body.exam)) return bad('시험을 골라 주세요.')
  if (!(sectionsForYear(year) as readonly string[]).includes(body.section)) {
    return bad(`${year}학년도는 구역을 ${sectionsForYear(year).join('·')} 중에서 골라 주세요.`)
  }
  if (!Number.isInteger(number) || number < 1 || number > 50) return bad('문항 번호를 확인해 주세요.')
  const mine = `${TEACHER_UPLOAD_DIR}/${r.viewer.id}/`
  const paths = body.paths ?? []
  if (paths.length === 0) return bad('해설 사진을 한 장 이상 올려 주세요.')
  if (paths.length > 30) return bad('해설 하나에 사진은 30장까지예요.')
  if (paths.some(p => typeof p !== 'string' || !p.startsWith(mine) || p.includes('..'))) return bad('사진 위치가 올바르지 않아요.')

  // ── 시험: 없으면 등록 ──
  let { data: source } = await db.from('sources').select('id')
    .eq('kind', 'kice').eq('school_year', year).eq('exam', body.exam).maybeSingle()
  if (!source) {
    const ins = await db.from('sources').insert({ kind: 'kice', school_year: year, exam: body.exam }).select('id').single()
    if (ins.error) return bad('시험을 등록하지 못했어요.', 500)
    source = ins.data
  }

  // ── 문항: 있으면 그대로, 없으면 정답과 함께 새로 ──
  const { data: existing } = await db.from('problems').select('id')
    .eq('source_id', source.id).eq('section', body.section).eq('number', number).maybeSingle()
  let problemId = existing?.id as string | undefined
  if (!problemId) {
    const answers = (body.answers ?? []).map(a => String(a).trim()).filter(Boolean)
    if (body.answerFormat !== 'multiple_choice' && body.answerFormat !== 'short_answer') return bad('처음 올리는 문항이에요. 객관식/주관식을 골라 주세요.')
    if (answers.length === 0) return bad('처음 올리는 문항이에요. 정답을 입력해 주세요.')
    if (body.answerFormat === 'multiple_choice' && answers.some(a => !['1', '2', '3', '4', '5'].includes(a))) {
      return bad('객관식 정답은 1~5 중에서 골라 주세요.')
    }
    const ins = await db.from('problems').insert({
      source_id: source.id, section: body.section, number,
      answer_format: body.answerFormat, answers, created_by: r.viewer.id,
    }).select('id').single()
    if (ins.error) return bad('문항을 등록하지 못했어요.', 500)
    problemId = ins.data.id as string
  }

  // ── 해설: 마지막 순서 다음으로 (두 분이 동시에 올리면 순서가 겹칠 수 있어 한 번 더 시도) ──
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: last } = await db.from('problem_solutions').select('order_num')
      .eq('problem_id', problemId).order('order_num', { ascending: false }).limit(1).maybeSingle()
    const { error } = await db.from('problem_solutions').insert({
      problem_id: problemId, order_num: (last?.order_num ?? 0) + 1,
      title: `${r.viewer.name} 선생님 손풀이`, image_paths: paths, created_by: r.viewer.id,
    })
    if (!error) return NextResponse.json({ ok: true })
    if (error.code !== '23505') return bad('해설을 저장하지 못했어요.', 500)
  }
  return bad('잠시 뒤 다시 저장해 주세요.', 409)
})
