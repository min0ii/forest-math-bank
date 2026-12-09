'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Header from '@/components/Header'
import { api, ApiError, uploadPhoto } from '@/lib/client'
import { useViewer } from '@/lib/useViewer'
import { filesToPages, type PageImage } from '@/lib/pages'
import {
  EDU_GRADES, EDU_MONTHS, EXAMS, KINDS, KIND_LABEL, SINGLE_EXAM, isKind, sectionsFor, type AnswerFormat, type Kind,
} from '@/lib/constants'

const CIRCLED = '①②③④⑤'
const YEARS = Array.from({ length: 2028 - 1994 + 1 }, (_, i) => 2028 - i)
const field = 'rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent'

type Found = { answerFormat: AnswerFormat; answers: string[]; solutions: unknown[] }
// 고른 문항이 이미 있는지: 'loading' | 있음(Found) | 'new'(아직 없음) | 오류 문구
type Lookup = { key: string; state: 'new' | Found | { error: string } }

function Chip({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${on ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}>
      {children}
    </button>
  )
}

function Upload() {
  const { viewer, signOut } = useViewer('teacher')
  const router = useRouter()
  const params = useSearchParams()

  // ── 1. 어느 문항 ──
  const k0 = params.get('k')
  const [kind, setKind] = useState<Kind>(isKind(k0) ? k0 : 'kice')
  const [year, setYear] = useState(params.get('y') ?? '')
  // 시험: 평가원은 6월·9월·수능·예비, 교육청은 학년 + 월, 사관학교·경찰대는 하나뿐('1차')
  const e0 = params.get('e') ?? ''
  const [kiceExam, setKiceExam] = useState(kind === 'kice' ? e0 : '')
  const [grade, setGrade] = useState(kind === 'edu' ? e0.split(' ')[0] ?? '' : '')
  const [month, setMonth] = useState(kind === 'edu' ? e0.split(' ')[1] ?? '' : '')
  const exam = kind === 'kice' ? kiceExam : kind === 'edu' ? (grade && month ? `${grade} ${month}` : '') : SINGLE_EXAM
  const [pickedSection, setSection] = useState(params.get('s') ?? '')
  const [number, setNumber] = useState(params.get('n') ?? '')
  const sections = year && exam ? sectionsFor(kind, Number(year), exam) : []
  // 구역이 하나뿐이면 그것, 고른 구역이 이 시험에 없으면 비움
  const section = sections.length === 1 ? sections[0]
    : (sections as readonly string[]).includes(pickedSection) ? pickedSection : ''
  function pickKind(k: Kind) {
    setKind(k)
    setKiceExam(''); setGrade(''); setMonth(''); setSection('')
  }

  const n = Number(number)
  const key = viewer && year && exam && section && Number.isInteger(n) && n >= 1 && n <= 50
    ? JSON.stringify([kind, year, exam, section, n]) : null
  const [lookup, setLookup] = useState<Lookup | null>(null)
  useEffect(() => {
    if (!key) return
    let alive = true
    const [k, y, e, s, num] = JSON.parse(key) as [Kind, string, string, string, number]
    const q = new URLSearchParams({ kind: k, year: y, exam: e, section: s, number: String(num) })
    api<{ problem: Found }>(`/api/problem?${q}`)
      .then(r => { if (alive) setLookup({ key, state: r.problem }) })
      .catch((err: ApiError) => { if (alive) setLookup({ key, state: err.status === 404 ? 'new' : { error: err.message } }) })
    return () => { alive = false }
  }, [key])
  const found = key && lookup?.key === key ? lookup.state : null

  // 처음 올리는 문항일 때만: 정답
  const [format, setFormat] = useState<AnswerFormat>('multiple_choice')
  const [mc, setMc] = useState<string[]>([])
  const [short, setShort] = useState('')

  // ── 2. 해설 사진 ──
  const [pages, setPages] = useState<PageImage[]>([])
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState('')
  const pagesRef = useRef(pages)
  useEffect(() => { pagesRef.current = pages }, [pages])
  useEffect(() => () => pagesRef.current.forEach(p => URL.revokeObjectURL(p.url)), [])

  async function addFiles(list: FileList | null) {
    if (!list || list.length === 0) return
    setError('')
    setPreparing(true)
    try {
      const more = await filesToPages([...list])
      setPages(ps => [...ps, ...more])
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPreparing(false)
    }
  }
  function move(i: number, d: -1 | 1) {
    setPages(ps => {
      const xs = [...ps]
      ;[xs[i], xs[i + d]] = [xs[i + d], xs[i]]
      return xs
    })
  }
  function remove(i: number) {
    setPages(ps => {
      URL.revokeObjectURL(ps[i].url)
      return ps.filter((_, j) => j !== i)
    })
  }

  // ── 3. 저장 ──
  const [progress, setProgress] = useState<string | null>(null)
  const isNew = found === 'new'
  const answers = format === 'multiple_choice' ? mc : short.split(',').map(s => s.trim()).filter(Boolean)
  const ready = !!key && found !== null && !(typeof found === 'object' && 'error' in found)
    && pages.length > 0 && (!isNew || answers.length > 0)

  async function save() {
    if (!ready || progress) return
    setError('')
    try {
      const paths: string[] = []
      for (let i = 0; i < pages.length; i++) {
        setProgress(`사진 올리는 중 ${i + 1}/${pages.length}`)
        paths.push(await uploadPhoto(pages[i].blob))
      }
      setProgress('저장하는 중...')
      await api('/api/solutions', {
        method: 'POST',
        body: JSON.stringify({
          kind, year: Number(year), exam, section, number: n, paths,
          ...(isNew ? { answerFormat: format, answers } : {}),
        }),
      })
      router.push(`/?${new URLSearchParams({ k: kind, y: year, e: exam, s: section, n: String(n) })}`)
    } catch (e) {
      setError((e as ApiError).message)
      setProgress(null)
    }
  }

  return (
    <>
      <Header viewer={viewer} onSignOut={signOut} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 space-y-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800">해설 올리기</h1>
          <p className="mt-1 text-sm text-slate-400">손으로 푼 해설을 사진이나 PDF로 올려요. 저장하면 학생들도 바로 볼 수 있어요.</p>
        </div>

        {/* 1. 어느 문항 */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="font-bold text-slate-800">1. 어느 문항인가요?</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-12 text-sm font-medium text-slate-500">종류</span>
            {KINDS.map(k => <Chip key={k} on={kind === k} onClick={() => pickKind(k)}>{KIND_LABEL[k]}</Chip>)}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="w-12 text-sm font-medium text-slate-500">학년도</span>
            <select value={year} onChange={e => setYear(e.target.value)} className={field}>
              <option value="">선택</option>
              {YEARS.map(y => <option key={y} value={y}>{y}학년도</option>)}
            </select>
            {year && kind !== 'kice' && (
              <span className="text-xs text-slate-400">
                {kind === 'edu' ? '시험지에 적힌 학년도 (= 시험 본 해)' : '시험지에 적힌 학년도 (시험은 그 전 해에 봐요)'}
              </span>
            )}
          </div>
          {year && kind === 'kice' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-12 text-sm font-medium text-slate-500">시험</span>
              {EXAMS.map(x => <Chip key={x} on={kiceExam === x} onClick={() => setKiceExam(x)}>{x}</Chip>)}
            </div>
          )}
          {year && kind === 'edu' && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-12 text-sm font-medium text-slate-500">학년</span>
                {EDU_GRADES.map(x => <Chip key={x} on={grade === x} onClick={() => setGrade(x)}>{x}</Chip>)}
              </div>
              {grade && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-12 text-sm font-medium text-slate-500">월</span>
                  {EDU_MONTHS.map(x => <Chip key={x} on={month === x} onClick={() => setMonth(x)}>{x}</Chip>)}
                </div>
              )}
            </>
          )}
          {year && exam && sections.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-12 text-sm font-medium text-slate-500">구역</span>
              {sections.map(x => <Chip key={x} on={section === x} onClick={() => setSection(x)}>{x}</Chip>)}
            </div>
          )}
          {section && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-12 text-sm font-medium text-slate-500">번호</span>
              <input value={number} onChange={e => setNumber(e.target.value.replace(/\D/g, '').slice(0, 2))}
                inputMode="numeric" placeholder="예: 15" className={`${field} w-24`} />
              <span className="text-sm text-slate-500">번</span>
            </div>
          )}

          {key && !found && <p className="text-sm text-slate-400">문항 확인 중...</p>}
          {found && typeof found === 'object' && 'error' in found && (
            <p className="text-red-500 text-sm bg-red-50 px-4 py-3 rounded-xl">{found.error}</p>
          )}
          {found && typeof found === 'object' && !('error' in found) && (
            <p className="text-sm bg-emerald-50 text-emerald-800 px-4 py-3 rounded-xl">
              등록된 문항이에요 · 정답 {found.answerFormat === 'multiple_choice' ? found.answers.map(a => CIRCLED[Number(a) - 1]).join(' ') : found.answers.join(', ')}
              {' '}· 지금 해설 {found.solutions.length}개 → 이번 해설은 {found.solutions.length + 1}번째로 붙어요
            </p>
          )}
          {isNew && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
              <p className="text-sm text-amber-800">처음 올리는 문항이에요. <b>정답</b>도 함께 알려 주세요.</p>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-1 rounded-xl bg-white p-1 text-sm">
                  {(['multiple_choice', 'short_answer'] as const).map(f => (
                    <button key={f} type="button" onClick={() => setFormat(f)}
                      className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${format === f ? 'bg-emerald-700 text-white' : 'text-slate-500 hover:text-slate-700'}`}>
                      {f === 'multiple_choice' ? '객관식' : '주관식'}
                    </button>
                  ))}
                </div>
                {format === 'multiple_choice' ? (
                  <div className="flex gap-1.5">
                    {['1', '2', '3', '4', '5'].map(x => (
                      <button key={x} type="button" onClick={() => setMc(mc.includes(x) ? mc.filter(v => v !== x) : [...mc, x].sort())}
                        className={`h-10 w-10 rounded-full text-lg transition-colors ${mc.includes(x) ? 'brand-gradient text-white shadow-sm' : 'bg-white text-emerald-700 hover:bg-emerald-100'}`}>
                        {CIRCLED[Number(x) - 1]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input value={short} onChange={e => setShort(e.target.value)} placeholder="정답 (여러 개면 쉼표로)" className={`${field} w-48`} />
                )}
              </div>
            </div>
          )}
        </section>

        {/* 2. 해설 사진 */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div>
            <h2 className="font-bold text-slate-800">2. 해설 사진</h2>
            <p className="mt-0.5 text-xs text-slate-400">여러 장이면 위에서부터 순서대로 보여요. 화살표로 순서를 바꿀 수 있어요.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="brand-gradient cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-white">
              📷 사진 찍기
              <input type="file" accept="image/*" capture="environment" className="hidden"
                onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
            </label>
            <label className="cursor-pointer rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100">
              📁 파일 고르기 (사진·PDF)
              <input type="file" accept="image/*,application/pdf" multiple className="hidden"
                onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
            </label>
          </div>
          {preparing && <p className="text-sm text-slate-400">사진 준비 중...</p>}
          {pages.length > 0 && (
            <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {pages.map((p, i) => (
                <li key={p.id} className="relative rounded-xl border border-slate-200 bg-slate-50 p-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={`${i + 1}번째 사진`} className="w-full rounded-lg bg-white" />
                  <span className="absolute left-3 top-3 rounded-full bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white">{i + 1}</span>
                  <div className="mt-1.5 flex items-center gap-1">
                    <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label="앞으로"
                      className="h-8 w-8 rounded-lg bg-white text-slate-600 disabled:opacity-30">←</button>
                    <button type="button" disabled={i === pages.length - 1} onClick={() => move(i, 1)} aria-label="뒤로"
                      className="h-8 w-8 rounded-lg bg-white text-slate-600 disabled:opacity-30">→</button>
                    <span className="min-w-0 flex-1 truncate px-1 text-[11px] text-slate-400">{p.from}</span>
                    <button type="button" onClick={() => remove(i)} aria-label="빼기"
                      className="h-8 w-8 rounded-lg bg-white text-red-500 hover:bg-red-50">✕</button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {error && <p className="text-red-500 text-sm bg-red-50 px-4 py-3 rounded-xl whitespace-pre-line break-words">{error}</p>}

        <button type="button" onClick={save} disabled={!ready || !!progress || preparing}
          className="brand-gradient w-full rounded-xl py-3.5 font-semibold text-white transition-opacity disabled:opacity-40">
          {progress ?? '해설 저장'}
        </button>
      </main>
    </>
  )
}

export default function UploadPage() {
  return <Suspense><Upload /></Suspense>
}
