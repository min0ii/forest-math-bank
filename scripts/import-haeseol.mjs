// 해설지 넣기: imports/*.json(쪽 묶음 계획) + 쪽 사진 폴더 → 문제 DB
//
// 사용법 (forest-math-bank 폴더에서):
//   node --env-file=.env.local scripts/import-haeseol.mjs <계획.json> <쪽 사진 폴더(p001.png …)> [--dry]
//
// - 사진은 solution-images 보관함의 <storage_prefix>pNNN.png 로 올린다 (같은 이름이면 덮어씀).
// - 자동 문항: 시험 → 문항 → 해설(풀이 묶음마다 1개, 원본 파일·쪽 기록) 순으로 넣는다.
//   이미 같은 문항이 있으면 정답이 같은지 확인하고, 다르면 건너뛰고 알려 준다.
//   같은 파일·같은 첫 쪽의 해설이 이미 있으면 다시 넣지 않는다 (여러 번 돌려도 안전).
// - 대기함: pending_pages 에 넣는다 (같은 파일·같은 첫 쪽이 이미 있으면 건너뜀).
// - 계획이 바뀌어 대기함에 있던 쪽이 이제 자동 문항의 해설이 되면, 그 대기함 항목은 '완료'로 바꾼다.
// - 아직 대기 중인 항목은 계획의 추측 값·이유로 새로 고친다.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const [planPath, imgDir, flag] = process.argv.slice(2)
const dry = flag === '--dry'
if (!planPath || !imgDir) { console.error('사용법: import-haeseol.mjs <계획.json> <사진 폴더> [--dry]'); process.exit(1) }

const plan = JSON.parse(readFileSync(planPath, 'utf8'))
const db = createClient(process.env.BANK_SUPABASE_URL, process.env.BANK_SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const BUCKET = 'solution-images'
const file = plan.source_file
const pathOf = p => `${plan.storage_prefix}p${String(p).padStart(3, '0')}.png`
const fail = (msg, e) => { throw new Error(`${msg}: ${e?.message ?? e}`) }

// ── 1. 사진 올리기 ──
const pages = new Set([
  ...plan.problems.flatMap(p => p.solutions.flat()),
  ...plan.pending.flatMap(p => p.pages),
])
console.log(`사진 ${pages.size}장 올리기${dry ? ' (연습)' : ''}`)
if (!dry) {
  const { data: have, error: le } = await db.storage.from(BUCKET).list(plan.storage_prefix.replace(/\/$/, ''), { limit: 1000 })
  if (le) fail('보관함 목록 확인 실패', le)
  const exists = new Set((have ?? []).map(f => plan.storage_prefix + f.name))
  let n = 0
  for (const p of [...pages].sort((a, b) => a - b)) {
    if (exists.has(pathOf(p))) continue
    const body = readFileSync(join(imgDir, `p${String(p).padStart(3, '0')}.png`))
    const { error } = await db.storage.from(BUCKET).upload(pathOf(p), body, { contentType: 'image/png', upsert: true })
    if (error) fail(`${p}쪽 사진 올리기 실패`, error)
    if (++n % 20 === 0) console.log(`  ${n}/${pages.size}`)
  }
}

// ── 2. 자동 문항 ──
const sourceIds = new Map()
async function sourceId(year, exam, kind = 'kice') {
  const k = `${kind}|${year}|${exam}`
  if (sourceIds.has(k)) return sourceIds.get(k)
  let { data, error } = await db.from('sources').select('id').eq('kind', kind).eq('school_year', year).eq('exam', exam).maybeSingle()
  if (error) fail('시험 찾기 실패', error)
  if (!data) {
    ({ data, error } = await db.from('sources').insert({ kind, school_year: year, exam }).select('id').single())
    if (error) fail(`시험 등록 실패 (${year} ${exam})`, error)
  }
  sourceIds.set(k, data.id)
  return data.id
}

const solvedAt = new Map() // 해설 첫 쪽 → 문항 id
const stats = { pendingDone: 0, newProblems: 0, sameProblems: 0, conflicts: [], newSolutions: 0, skippedSolutions: 0, pending: 0, pendingSkipped: 0 }
for (const pr of plan.problems) {
  const label = `${pr.year} ${pr.exam} ${pr.section} ${pr.number}번`
  if (dry) { stats.newProblems++; stats.newSolutions += pr.solutions.length; continue }
  const sid = await sourceId(pr.year, pr.exam, pr.kind)
  let { data: prob, error } = await db.from('problems').select('id, answers, answer_format')
    .eq('source_id', sid).eq('section', pr.section).eq('number', pr.number).maybeSingle()
  if (error) fail(`${label} 찾기 실패`, error)
  if (prob) {
    const same = prob.answer_format === pr.answer_format && [...prob.answers].sort().join() === [...pr.answers].sort().join()
    if (!same) { stats.conflicts.push(`${label}: 등록된 정답 ${prob.answers} / 해설지 ${pr.answers}`); continue }
    stats.sameProblems++
  } else {
    ({ data: prob, error } = await db.from('problems').insert({
      source_id: sid, section: pr.section, number: pr.number,
      answer_format: pr.answer_format, answers: pr.answers,
    }).select('id').single())
    if (error) fail(`${label} 등록 실패`, error)
    stats.newProblems++
  }
  const { data: sols, error: se } = await db.from('problem_solutions').select('order_num, source_file, source_pages').eq('problem_id', prob.id)
  if (se) fail(`${label} 해설 확인 실패`, se)
  let order = Math.max(0, ...sols.map(s => s.order_num))
  for (const sp of pr.solutions) {
    solvedAt.set(sp[0], prob.id)
    if (sols.some(s => s.source_file === file && s.source_pages?.[0] === sp[0])) { stats.skippedSolutions++; continue }
    const { error: ie } = await db.from('problem_solutions').insert({
      problem_id: prob.id, order_num: ++order, image_paths: sp.map(pathOf), source_file: file, source_pages: sp,
    })
    if (ie) fail(`${label} 해설 넣기 실패`, ie)
    stats.newSolutions++
  }
}

// ── 3. 확인 대기함 ──
const { data: existing, error: pe } = await db.from('pending_pages').select('id, status, source_pages').eq('source_file', file)
if (pe) fail('대기함 확인 실패', pe)
for (const e of existing) {
  const pid = solvedAt.get(e.source_pages[0])
  if (e.status !== 'pending' || !pid) continue
  const { error } = await db.from('pending_pages').update({
    status: 'done', problem_id: pid, resolved_at: new Date().toISOString(), memo: '기준 변경으로 자동 입력 (같은 머리·같은 답 → 해설 여러 개)',
  }).eq('id', e.id).eq('status', 'pending')
  if (error) fail(`대기함 정리 실패 (${e.source_pages}쪽)`, error)
  stats.pendingDone++
}
const pendingFields = pd => ({
  raw_header: pd.raw_header, raw_answer: pd.raw_answer,
  guess_kind: pd.guess.kind ?? 'kice', guess_school_year: pd.guess.year, guess_exam: pd.guess.exam, guess_section: pd.guess.section, guess_number: pd.guess.number,
  reasons: pd.reasons,
})
stats.pendingUpdated = 0
for (const pd of plan.pending) {
  const old = existing.find(e => e.source_pages[0] === pd.pages[0])
  if (old) {
    if (old.status === 'pending' && !dry) {
      const { error } = await db.from('pending_pages').update(pendingFields(pd)).eq('id', old.id).eq('status', 'pending')
      if (error) fail(`대기함 고치기 실패 (${pd.pages}쪽)`, error)
      stats.pendingUpdated++
    } else stats.pendingSkipped++
    continue
  }
  if (dry) { stats.pending++; continue }
  const { error } = await db.from('pending_pages').insert({
    source_file: file, source_pages: pd.pages, image_paths: pd.pages.map(pathOf), ...pendingFields(pd),
  })
  if (error) fail(`대기함 넣기 실패 (${pd.pages}쪽)`, error)
  stats.pending++
}

console.log(stats)
