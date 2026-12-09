import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/server/viewer'
import { bank, safe } from '@/lib/server/bank'

// 검색 화면의 선택지: 등록된 문항 목록 (시험 종류·학년도·시험·구역·번호)
export const GET = safe(async (req: Request) => {
  const r = await getViewer(req)
  if ('error' in r) return r.error

  const { data, error } = await bank()
    .from('problems')
    .select('section, number, sources!inner(school_year, exam, kind)')
    .range(0, 9999)
  if (error) return NextResponse.json({ error: '목록을 불러오지 못했어요.' }, { status: 500 })

  type Row = { section: string; number: number; sources: { kind: string; school_year: number; exam: string } }
  const items = (data as unknown as Row[]).map(p => ({
    kind: p.sources.kind, year: p.sources.school_year, exam: p.sources.exam, section: p.section, number: p.number,
  }))
  return NextResponse.json({ items })
})
