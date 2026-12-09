import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/server/viewer'
import { bank, safe } from '@/lib/server/bank'
import { BUCKET_SOLUTION, TEACHER_UPLOAD_DIR } from '@/lib/constants'

const MAX_BYTES = 4 * 1024 * 1024 // 브라우저에서 1600px JPG로 줄여 보내므로 보통 1MB 아래

// 선생님 전용: 해설 사진 한 장 올리기 (본문 = JPG 그대로)
// → 보관 위치를 돌려준다. 해설로 붙이는 건 /api/solutions 에서 한다.
export const POST = safe(async (req: Request) => {
  const r = await getViewer(req, ['teacher'])
  if ('error' in r) return r.error

  const body = new Uint8Array(await req.arrayBuffer())
  if (body.length === 0) return NextResponse.json({ error: '사진이 비어 있어요.' }, { status: 400 })
  if (body.length > MAX_BYTES) return NextResponse.json({ error: '사진이 너무 커요 (4MB까지).' }, { status: 413 })
  if (!(body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff)) {
    return NextResponse.json({ error: 'JPG 사진만 올릴 수 있어요.' }, { status: 400 })
  }

  const path = `${TEACHER_UPLOAD_DIR}/${r.viewer.id}/${crypto.randomUUID()}.jpg`
  const { error } = await bank().storage.from(BUCKET_SOLUTION).upload(path, body, { contentType: 'image/jpeg' })
  if (error) return NextResponse.json({ error: `사진을 올리지 못했어요: ${error.message}` }, { status: 500 })
  return NextResponse.json({ path })
})
