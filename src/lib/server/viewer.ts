import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

// 로그인한 사람을 Linkademy에 확인한다.
// Linkademy의 비밀 키는 쓰지 않는다. 사용자 본인의 토큰으로 본인 정보만 읽는다
// (Linkademy RLS: profiles "본인 프로필 접근", students "학생 본인 조회").
export type Viewer = { id: string; name: string; role: 'teacher' | 'student' }

type Result = { viewer: Viewer } | { error: NextResponse }

const fail = (status: number, message: string): Result =>
  ({ error: NextResponse.json({ error: message }, { status }) })

export async function getViewer(req: Request, allowed: Viewer['role'][] = ['teacher', 'student']): Promise<Result> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return fail(401, '로그인이 필요해요.')

  const la = createClient(
    process.env.NEXT_PUBLIC_LINKADEMY_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_LINKADEMY_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  )

  const { data: { user }, error } = await la.auth.getUser(token)
  if (error || !user) return fail(401, '로그인이 만료됐어요. 다시 로그인해 주세요.')

  const { data: profile } = await la.from('profiles').select('role, name').eq('id', user.id).maybeSingle()
  if (!profile) return fail(403, '계정 정보를 찾을 수 없어요.')

  let viewer: Viewer | null = null
  if (profile.role === 'teacher') {
    viewer = { id: user.id, name: profile.name, role: 'teacher' }
  } else if (profile.role === 'student') {
    // 재원 중인 학생만 (퇴원하면 students.status = 'inactive')
    const { data: rows } = await la.from('students').select('id')
      .eq('user_id', user.id).eq('status', 'active').limit(1)
    if (rows && rows.length > 0) viewer = { id: user.id, name: profile.name, role: 'student' }
  }

  if (!viewer) return fail(403, '이 사이트는 재원 중인 학생과 선생님만 쓸 수 있어요.')
  if (!allowed.includes(viewer.role)) return fail(403, '선생님만 쓸 수 있는 기능이에요.')
  return { viewer }
}
