'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, ApiError, linkademy, type Viewer } from './client'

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
        if (e.status === 403) await linkademy.auth.signOut()
        router.replace(e.status === 403 ? `/login?reason=${encodeURIComponent(e.message)}` : '/login')
      })
    return () => { alive = false }
  }, [role, router])

  async function signOut() {
    await linkademy.auth.signOut()
    router.replace('/login')
  }

  return { viewer, signOut }
}
