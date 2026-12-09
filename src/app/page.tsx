'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import Header from '@/components/Header'
import Spinner from '@/components/Spinner'
import { api, ApiError } from '@/lib/client'
import { useViewer } from '@/lib/useViewer'
import { KINDS, KIND_LABEL, SECTIONS, examOrder, examTitle, isKind, type Kind } from '@/lib/constants'

type Item = { kind: Kind; year: number; exam: string; section: string; number: number }
type Problem = {
  kind: Kind; year: number; exam: string; section: string; number: number
  answerFormat: 'multiple_choice' | 'short_answer'; score: number | null; answers: string[]
  questionImages: string[]
  solutions: { id: string; title: string | null; images: string[]; canDelete: boolean }[]
}

// 객관식 정답은 원문자 글자(①) 대신 얇은 동그라미 안에 숫자로 그린다 (글꼴마다 원문자가 굵거나 높이가 달라서)
function Answer({ p }: { p: Problem }) {
  if (p.answerFormat !== 'multiple_choice') {
    return <p className="text-xl font-semibold leading-none">{p.answers.join(', ')}</p>
  }
  return (
    <div className="flex items-center gap-1.5">
      {p.answers.map(a => (
        <span key={a} className="inline-flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-white text-[15px] font-semibold leading-none">
          {a}
        </span>
      ))}
    </div>
  )
}

const uniq = <T,>(xs: T[]) => [...new Set(xs)]
const byOrder = (order: readonly string[]) => (a: string, b: string) => order.indexOf(a) - order.indexOf(b)

function Chip({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
        on ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}
    >
      {children}
    </button>
  )
}

function Search() {
  const { viewer, signOut } = useViewer()
  const router = useRouter()
  const params = useSearchParams()
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ key: string; problem?: Problem; error?: string } | null>(null)

  // 선택 상태는 주소(?k=kice&y=2024&e=6월&s=공통&n=15)에 둔다 → 그대로 공유·새로 고침 가능
  const kParam = params.get('k')
  const kind: Kind = isKind(kParam) ? kParam : 'kice'
  const year = Number(params.get('y')) || null
  const exam = params.get('e')
  const section = params.get('s')
  const number = Number(params.get('n')) || null

  function select(next: { k?: Kind; y?: number | null; e?: string | null; s?: string | null; n?: number | null }) {
    const q = new URLSearchParams()
    const v = { k: kind, y: year, e: exam, s: section, n: number, ...next }
    for (const [k, val] of Object.entries(v)) if (val != null) q.set(k, String(val))
    router.replace(`/?${q.toString()}`, { scroll: false })
  }

  useEffect(() => {
    if (!viewer) return
    api<{ items: Item[] }>('/api/catalog')
      .then(r => setItems(r.items))
      .catch((e: ApiError) => setError(e.message))
  }, [viewer])

  const kinds = useMemo(() => KINDS.filter(k => (items ?? []).some(i => i.kind === k)), [items])
  const ofKind = useMemo(() => (items ?? []).filter(i => i.kind === kind), [items, kind])
  const years = useMemo(() => uniq(ofKind.map(i => i.year)).sort((a, b) => b - a), [ofKind])
  const exams = useMemo(
    () => uniq(ofKind.filter(i => i.year === year).map(i => i.exam)).sort((a, b) => examOrder(kind, a) - examOrder(kind, b)),
    [ofKind, kind, year])
  const sections = useMemo(
    () => uniq(ofKind.filter(i => i.year === year && i.exam === exam).map(i => i.section)).sort(byOrder(SECTIONS)),
    [ofKind, year, exam])
  const numbers = useMemo(
    () => uniq(ofKind.filter(i => i.year === year && i.exam === exam && i.section === section).map(i => i.number)).sort((a, b) => a - b),
    [ofKind, year, exam, section])

  // 하나뿐인 선택지는 자동으로 고른다 (사관학교·경찰대의 시험, 구역이 하나인 시험)
  useEffect(() => {
    if (year && !exam && exams.length === 1 && kind !== 'kice' && kind !== 'edu') select({ e: exams[0] })
    else if (exam && !section && sections.length === 1) select({ s: sections[0] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, year, exam, exams, section, sections])

  // 고른 문항의 해설 불러오기 (결과는 어느 문항 것인지 key로 구분)
  const key = viewer && year && exam && section && number ? JSON.stringify([kind, year, exam, section, number]) : null
  useEffect(() => {
    if (!key) return
    let alive = true
    const [k, y, e, s, n] = JSON.parse(key) as [Kind, number, string, string, number]
    const q = new URLSearchParams({ kind: k, year: String(y), exam: e, section: s, number: String(n) })
    api<{ problem: Problem }>(`/api/problem?${q}`)
      .then(r => { if (alive) setResult({ key, problem: r.problem }) })
      .catch((err: ApiError) => { if (alive) setResult({ key, error: err.message }) })
    return () => { alive = false }
  }, [key])
  const current = key && result?.key === key ? result : null
  const problem = current?.problem ?? null
  const loading = !!key && !current

  // 해설 지우기 (내가 올린 손풀이, 관리자는 모든 해설)
  async function removeSolution(id: string) {
    if (!current?.problem || !window.confirm('이 해설을 지울까요? 지우면 되돌릴 수 없어요.')) return
    try {
      await api(`/api/solutions/${id}`, { method: 'DELETE' })
      setResult({ ...current, problem: { ...current.problem, solutions: current.problem.solutions.filter(s => s.id !== id) } })
    } catch (e) {
      window.alert((e as ApiError).message)
    }
  }

  return (
    <>
      <Header viewer={viewer} onSignOut={signOut} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        {!items && !error && <Spinner label="불러오는 중..." />}
        {items && items.length === 0 && (
          <p className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-400">아직 등록된 해설이 없어요.</p>
        )}

        {items && items.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 animate-fade-in">
            <div>
              <h1 className="font-bold text-slate-800">기출 해설 찾기</h1>
              <p className="text-xs text-slate-400 mt-0.5">학년도 → 시험 → 번호 순서로 골라 주세요</p>
            </div>
            {kinds.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-12 text-sm font-medium text-slate-500">종류</span>
                {kinds.map(k => <Chip key={k} on={kind === k} onClick={() => select({ k, y: null, e: null, s: null, n: null })}>{KIND_LABEL[k]}</Chip>)}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-12 text-sm font-medium text-slate-500">학년도</span>
              <select
                value={year ?? ''} onChange={e => select({ y: Number(e.target.value) || null, e: null, s: null, n: null })}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              >
                <option value="">선택</option>
                {years.map(y => <option key={y} value={y}>{y}학년도</option>)}
              </select>
            </div>
            {year && (kind === 'kice' || kind === 'edu') && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-12 text-sm font-medium text-slate-500">시험</span>
                {exams.map(e => <Chip key={e} on={exam === e} onClick={() => select({ e, s: null, n: null })}>{e}</Chip>)}
              </div>
            )}
            {exam && sections.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-12 text-sm font-medium text-slate-500">구역</span>
                {sections.map(s => <Chip key={s} on={section === s} onClick={() => select({ s, n: null })}>{s}</Chip>)}
              </div>
            )}
            {section && (
              <div className="flex gap-2">
                <span className="w-12 shrink-0 pt-2.5 text-sm font-medium text-slate-500">번호</span>
                <div className="flex flex-wrap gap-1.5">
                  {numbers.map(n => (
                    <button
                      key={n} onClick={() => select({ n })}
                      className={`h-10 w-10 rounded-xl text-sm font-semibold transition-colors ${
                        number === n ? 'brand-gradient text-white shadow-sm' : 'bg-slate-50 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {(error || current?.error) && (
          <p className="mt-4 text-red-500 text-sm bg-red-50 px-4 py-3 rounded-xl whitespace-pre-line break-words">{error || current?.error}</p>
        )}
        {loading && <Spinner label="해설을 불러오는 중..." />}

        {problem && !loading && (
          <div className="mt-4"><article className="space-y-4 animate-fade-in-up">
            <div className="brand-gradient rounded-2xl p-5 text-white shadow-sm">
              <p className="text-xs font-medium text-emerald-200 tracking-wide">{problem.kind === 'edu' ? '교육청 모의고사' : `${KIND_LABEL[problem.kind]} 기출`}</p>
              <h2 className="mt-1 text-lg font-bold">
                {examTitle(problem.kind, problem.year, problem.exam)} {problem.section !== '공통' && `${problem.section} `}{problem.number}번
              </h2>
              <div className="mt-3 flex items-center gap-2.5">
                <p className="text-sm text-emerald-100">정답</p>
                <Answer p={problem} />
                {problem.score && <p className="ml-auto text-sm text-emerald-200">{problem.score}점</p>}
              </div>
            </div>

            {problem.questionImages.length > 0 && (
              <section className="bg-white rounded-2xl border border-slate-200 p-3">
                <h3 className="px-2 pt-1 pb-2.5 text-sm font-bold text-emerald-700">문제</h3>
                {problem.questionImages.map((src, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={src} alt={`문제 ${i + 1}`} className="w-full rounded-xl" />
                ))}
              </section>
            )}

            {problem.solutions.length === 0 && (
              <p className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-400">아직 해설이 없어요.</p>
            )}
            {problem.solutions.map((s, si) => (
              <section key={s.id} className="bg-white rounded-2xl border border-slate-200 p-3">
                <div className="flex items-center px-2 pt-1 pb-2.5">
                  <h3 className="text-sm font-bold text-emerald-700">
                    {s.title || (problem.solutions.length > 1 ? `해설 ${si + 1}` : '해설')}
                  </h3>
                  {s.canDelete && (
                    <button onClick={() => removeSolution(s.id)} className="ml-auto text-xs text-slate-400 hover:text-red-500 transition-colors">
                      지우기
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {s.images.map((src, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={src} alt={`해설 ${si + 1}-${i + 1}`} className="w-full rounded-xl border border-slate-100" />
                  ))}
                </div>
              </section>
            ))}

            {viewer?.role === 'teacher' && (
              <Link href={`/teacher/upload?${new URLSearchParams({ k: problem.kind, y: String(problem.year), e: problem.exam, s: problem.section, n: String(problem.number) })}`}
                className="block rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/50 py-4 text-center text-sm font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors">
                ＋ 이 문항에 내 손풀이 해설 올리기
              </Link>
            )}
          </article></div>
        )}
      </main>
    </>
  )
}

export default function Page() {
  return <Suspense><Search /></Suspense>
}
