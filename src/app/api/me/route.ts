import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/server/viewer'

// 로그인 직후·화면 진입 시 "이 사람이 써도 되는지" 확인
export async function GET(req: Request) {
  const r = await getViewer(req)
  if ('error' in r) return r.error
  return NextResponse.json({ viewer: r.viewer })
}
