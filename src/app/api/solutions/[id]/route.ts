import { NextResponse, type NextRequest } from 'next/server'
import { getViewer } from '@/lib/server/viewer'
import { bank, safe } from '@/lib/server/bank'
import { BUCKET_SOLUTION, TEACHER_UPLOAD_DIR } from '@/lib/constants'

// 선생님 전용: 내가 올린 손풀이 해설 지우기 (다른 선생님 것·해설지에서 넣은 것은 못 지움)
// 관리자(Linkademy profiles.is_admin)는 모든 해설을 지울 수 있다
export const DELETE = safe(async (req: NextRequest, ctx: RouteContext<'/api/solutions/[id]'>) => {
  const r = await getViewer(req, ['teacher'])
  if ('error' in r) return r.error
  const { id } = await ctx.params
  const db = bank()

  const { data: sol } = await db.from('problem_solutions').select('id, created_by, image_paths, source_file').eq('id', id).maybeSingle()
  if (!sol) return NextResponse.json({ error: '해설을 찾을 수 없어요.' }, { status: 404 })
  if (!r.viewer.isAdmin && (sol.created_by !== r.viewer.id || sol.source_file)) {
    return NextResponse.json({ error: '내가 올린 해설만 지울 수 있어요.' }, { status: 403 })
  }

  const { error } = await db.from('problem_solutions').delete().eq('id', id)
  if (error) return NextResponse.json({ error: '지우지 못했어요.' }, { status: 500 })

  // 사진도 정리 (웹에서 올린 사진만 = 올린 선생님 폴더의 것. 해설지에서 넣은 사진은 남겨 둔다)
  const uploaded = sol.source_file ? [] : (sol.image_paths as string[]).filter(p => p.startsWith(`${TEACHER_UPLOAD_DIR}/${sol.created_by}/`))
  if (uploaded.length) await db.storage.from(BUCKET_SOLUTION).remove(uploaded)
  return NextResponse.json({ ok: true })
})
