'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, ApiError, signOutHere, type Viewer } from './client'

// 화면 진입 시 로그인·권한 확인. 안 되면 로그인 화면으로.
export function useViewer(role?: Viewer['role']) {
  const router = useRouter()
  const [viewer, setViewer] = useState<Viewer | null>(null)

  useEffect(() => {
    let alive = true
    api<{ viewer: Viewer }>('/api/me')
      .then(({ viewer }) => {
        if (!alive) return
        if (role && viewer.role !== role) router.replace('/')
        else setViewer(viewer)
      })
      .catch(async (e: ApiError) => {
        if (!alive) return
        // 403(쓸 수 없는 계정)이어도 로그아웃하지 않는다: 로그인이 Linkademy와 공유라서
        // 여기서 로그아웃하면 Linkademy까지 로그아웃된다. 안내만 보여 준다.
        router.replace(e.status === 403 ? `/login?reason=${encodeURIComponent(e.message)}` : '/login')
      })
    return () => { alive = false }
  }, [role, router])

  async function signOut() {
    await signOutHere()
    router.replace('/login')
  }

  return { viewer, signOut }
}
