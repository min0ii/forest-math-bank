import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/server/viewer'
import { bank, signedUrls, safe } from '@/lib/server/bank'
import { BUCKET_SOLUTION } from '@/lib/constants'

// 선생님 전용: 확인 대기함 목록 (대기 중인 것만, 오래된 순)
export const GET = safe(async (req: Request) => {
  const r = await getViewer(req, ['teacher'])
  if ('error' in r) return r.error

  const { data, error } = await bank().from('pending_pages')
    .select('id, source_file, source_pages, image_paths, raw_header, raw_answer, guess_kind, guess_school_year, guess_exam, guess_section, guess_number, reasons, created_at')
    .eq('status', 'pending')
    .order('created_at')
    .order('source_file')
  if (error) return NextResponse.json({ error: '대기함을 불러오지 못했어요.' }, { status: 500 })

  try {
    const items = await Promise.all((data ?? []).map(async p => ({
      ...p, images: await signedUrls(BUCKET_SOLUTION, p.image_paths),
    })))
    return NextResponse.json({ items })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
})
