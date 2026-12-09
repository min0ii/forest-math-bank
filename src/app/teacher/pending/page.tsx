'use client'

import { useCallback, useEffect, useState } from 'react'
import Header from '@/components/Header'
import Spinner from '@/components/Spinner'
import { api, ApiError } from '@/lib/client'
import { useViewer } from '@/lib/useViewer'
import { EDU_GRADES, EDU_MONTHS, EXAMS, KINDS, KIND_LABEL, SECTIONS, SINGLE_EXAM, type AnswerFormat, type Kind } from '@/lib/constants'

type Pending = {
  id: string; source_file: string; source_pages: number[]; images: string[]
  raw_header: string | null; raw_answer: string | null
  guess_kind: Kind | null; guess_school_year: number | null; guess_exam: string | null; guess_section: string | null; guess_number: number | null
  reasons: string[]
}

const CIRCLED = '①②③④⑤'
// 종류마다 고를 수 있는 시험
const EXAM_OPTIONS: Record<Kind, string[]> = {
  kice: [...EXAMS],
  edu: EDU_GRADES.flatMap(g => EDU_MONTHS.map(m => `${g} ${m}`)),
  military: [SINGLE_EXAM],
  police: [SINGLE_EXAM],
}

// AI가 읽은 답('④', '457')으로 객관식/주관식과 정답 칸을 미리 채운다
function guessAnswer(raw: string | null): { format: AnswerFormat; answers: string[] } {
  const t = (raw ?? '').trim()
  const circled = [...t].map(c => CIRCLED.indexOf(c)).filter(i => i >= 0).map(i => String(i + 1))
  if (circled.length) return { format: 'multiple_choice', answers: circled }
  return { format: 'short_answer', answers: t ? [t] : [] }
}

const field = 'rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent'

function PendingCard({ p, onDone }: { p: Pending; onDone: (id: string) => void }) {
  const g = guessAnswer(p.raw_answer)
  const [kind, setKind] = useState<Kind>(p.guess_kind ?? 'kice')
  const [year, setYear] = useState(p.guess_school_year?.toString() ?? '')
  const [exam, setExam] = useState(p.guess_exam ?? '')
  const [section, setSection] = useState(p.guess_section ?? '')
  const [number, setNumber] = useState(p.guess_number?.toString() ?? '')
  const [format, setFormat] = useState<AnswerFormat>(g.format)
  const [mc, setMc] = useState<string[]>(g.format === 'multiple_choice' ? g.answers : [])
  const [short, setShort] = useState(g.format === 'short_answer' ? g.answers.join(', ') : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [zoom, setZoom] = useState<string | null>(null)

  async function send(body: object) {
    setBusy(true)
    setError('')
    try {
      await api(`/api/pending/${p.id}`, { method: 'POST', body: JSON.stringify(body) })
      onDone(p.id)
    } catch (e) {
      setError((e as ApiError).message)
      setBusy(false)
    }
  }

  function resolve() {
    const answers = format === 'multiple_choice' ? mc : short.split(',').map(s => s.trim()).filter(Boolean)
    send({ action: 'resolve', kind, year: Number(year), exam: kind === 'military' || kind === 'police' ? SINGLE_EXAM : exam, section, number: Number(number), answerFormat: format, answers })
  }

  function discard() {
    const memo = window.prompt('쓰지 않는 이유를 적어 주세요 (예: 136쪽과 같은 해설, 옛 판)')
    if (memo === null) return
    send({ action: 'discard', memo })
  }

  return (
    <li className="bg-white rounded-2xl border border-slate-200 p-5 animate-fade-in">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-slate-800">{p.raw_header || '(머리 글씨 없음)'}</span>
        {p.raw_answer && <span className="text-slate-500">답: {p.raw_answer}</span>}
        {p.reasons.map(r => (
          <span key={r} className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-700">{r}</span>
        ))}
      </div>
      <p className="mt-1 text-xs text-slate-400">{p.source_file} · {p.source_pages.join(', ')}쪽</p>

      <div className="mt-3 flex gap-2 overflow-x-auto">
        {p.images.map((src, i) => (
          <button key={i} onClick={() => setZoom(src)} className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`${p.source_pages[i] ?? ''}쪽`} className="h-64 rounded-xl border border-slate-200" />
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <label className="text-sm font-medium text-slate-700">종류
          <select value={kind} onChange={e => { setKind(e.target.value as Kind); setExam('') }} className={`${field} mt-1.5 w-full`}>
            {KINDS.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">학년도
          <input value={year} onChange={e => setYear(e.target.value)} inputMode="numeric" placeholder="2024" className={`${field} mt-1.5 w-full`} />
        </label>
        <label className="text-sm font-medium text-slate-700">시험
          <select value={kind === 'military' || kind === 'police' ? SINGLE_EXAM : exam} onChange={e => setExam(e.target.value)}
            disabled={kind === 'military' || kind === 'police'} className={`${field} mt-1.5 w-full disabled:bg-slate-50`}>
            <option value="">선택</option>
            {EXAM_OPTIONS[kind].map(x => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">구역
          <select value={section} onChange={e => setSection(e.target.value)} className={`${field} mt-1.5 w-full`}>
            <option value="">선택</option>
            {SECTIONS.map(x => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">번호
          <input value={number} onChange={e => setNumber(e.target.value)} inputMode="numeric" placeholder="15" className={`${field} mt-1.5 w-full`} />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-sm">
          {(['multiple_choice', 'short_answer'] as const).map(f => (
            <button key={f} onClick={() => setFormat(f)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${format === f ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              {f === 'multiple_choice' ? '객관식' : '주관식'}
            </button>
          ))}
        </div>
        {format === 'multiple_choice' ? (
          <div className="flex gap-1.5">
            {['1', '2', '3', '4', '5'].map(n => (
              <button key={n}
                onClick={() => setMc(mc.includes(n) ? mc.filter(x => x !== n) : [...mc, n].sort())}
                className={`h-10 w-10 rounded-full text-lg transition-colors ${mc.includes(n) ? 'brand-gradient text-white shadow-sm' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}>
                {CIRCLED[Number(n) - 1]}
              </button>
            ))}
          </div>
        ) : (
          <input value={short} onChange={e => setShort(e.target.value)} placeholder="정답 (여러 개면 쉼표로)" className={`${field} w-48`} />
        )}
      </div>

      {error && <p className="mt-3 text-red-500 text-sm bg-red-50 px-4 py-3 rounded-xl whitespace-pre-line break-words">{error}</p>}

      <div className="mt-4 flex gap-2">
        <button onClick={resolve} disabled={busy}
          className="brand-gradient rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition-opacity disabled:opacity-50">
          이 문항 해설로 저장
        </button>
        <button onClick={discard} disabled={busy}
          className="rounded-xl px-5 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors disabled:opacity-50">
          쓰지 않음
        </button>
      </div>

      {zoom && (
        <button onClick={() => setZoom(null)} className="fixed inset-0 z-20 flex items-center justify-center bg-black/50 p-4 animate-fade-in">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="크게 보기" className="max-h-full max-w-full rounded-2xl bg-white" />
        </button>
      )}
    </li>
  )
}

export default function PendingPage() {
  const { viewer, signOut } = useViewer('teacher')
  const [items, setItems] = useState<Pending[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api<{ items: Pending[] }>('/api/pending')
      .then(r => setItems(r.items))
      .catch((e: ApiError) => setError(e.message))
  }, [])

  useEffect(() => { if (viewer) load() }, [viewer, load])

  return (
    <>
      <Header viewer={viewer} onSignOut={signOut} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="text-xl font-bold text-slate-800">확인 대기함</h1>
        <p className="mt-1 text-sm text-slate-400">
          자동으로 넣지 못한 해설이에요. 사진을 보고 학년도·시험·구역·번호·정답을 확인해 저장해 주세요.
        </p>
        {error && <p className="mt-4 text-red-500 text-sm bg-red-50 px-4 py-3 rounded-xl whitespace-pre-line break-words">{error}</p>}
        {!items && !error && <Spinner label="불러오는 중..." />}
        {items && (
          <>
            <p className="mt-4 text-sm font-medium text-slate-700">남은 항목 <span className="font-bold text-emerald-700">{items.length}</span>개</p>
            {items.length === 0 && (
              <p className="mt-3 bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-400">모두 처리했어요 🎉</p>
            )}
            <ul className="mt-3 space-y-4">
              {items.map(p => (
                <PendingCard key={p.id} p={p} onDone={id => setItems(xs => (xs ?? []).filter(x => x.id !== id))} />
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  )
}
