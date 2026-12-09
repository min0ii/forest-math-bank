'use client'

import { createBrowserClient, createChunks, stringToBase64URL } from '@supabase/ssr'

const LA_URL = process.env.NEXT_PUBLIC_LINKADEMY_SUPABASE_URL!
const LA_KEY = process.env.NEXT_PUBLIC_LINKADEMY_SUPABASE_ANON_KEY!

// ── 로그인 정보 보관 (2026-12-09): Linkademy와 같은 쿠키를 함께 쓴다 ──
// linkademy.space 아래 주소에서는 '.linkademy.space' 전체가 읽는 쿠키에 둔다
// → Linkademy에 로그인되어 있으면 여기도 자동 로그인, 로그아웃도 함께 된다.
// Linkademy(math-academy/src/lib/supabase.ts)와 같은 규칙이어야 한다. 바꿀 때는 둘 다 바꿀 것.
const STORAGE_KEY = `sb-${new URL(LA_URL).hostname.split('.')[0]}-auth-token`
const OLD_KEY = 'forest-math-bank-auth' // 예전에 이 사이트에서만 쓰던 저장 이름 (localStorage)
const inBrowser = typeof window !== 'undefined'
const sharedDomain = inBrowser && /(^|\.)linkademy\.space$/.test(window.location.hostname)
const cookieOptions = sharedDomain ? { domain: '.linkademy.space', secure: true } : undefined

// 예전 방식으로 이 사이트에만 남은 로그인을 쿠키로 한 번 옮긴다 (클라이언트를 만들기 전에, 동기로)
function moveOldLogin() {
  try {
    const old = window.localStorage.getItem(OLD_KEY)
    if (!old) return
    const hasCookie = document.cookie.split(/;\s*/).some(c => c.startsWith(`${STORAGE_KEY}=`) || c.startsWith(`${STORAGE_KEY}.0=`))
    if (!hasCookie) {
      const attrs = [
        'Path=/', `Max-Age=${400 * 24 * 60 * 60}`, 'SameSite=Lax',
        ...(sharedDomain ? ['Domain=.linkademy.space', 'Secure'] : []),
      ].join('; ')
      for (const { name, value } of createChunks(STORAGE_KEY, `base64-${stringToBase64URL(old)}`)) {
        document.cookie = `${name}=${value}; ${attrs}`
      }
    }
    window.localStorage.removeItem(OLD_KEY)
  } catch {
    // 옮기지 못해도 다시 로그인하면 된다
  }
}
if (inBrowser) moveOldLogin()

// 브라우저용: Linkademy 계정 로그인에만 쓴다 (문제 DB에는 직접 접근하지 않음)
export const linkademy = createBrowserClient(LA_URL, LA_KEY, { cookieOptions })

// 이 사이트에서 로그아웃 = Linkademy도 이 기기에서 함께 로그아웃 (다른 기기는 그대로)
export const signOutHere = () => linkademy.auth.signOut({ scope: 'local' })

// Linkademy와 같은 규칙: 전화번호 → 내부 이메일
export function phoneToEmail(phone: string) {
  return `${phone.replace(/\D/g, '')}@academy.local`
}

export function formatPhone(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 7) return `${d.slice(0, 3)}-${d.slice(3)}`
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

// 서버 API 호출: 로그인 토큰을 붙이고, 오류 문구를 그대로 올려 준다
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const { data: { session } } = await linkademy.auth.getSession()
  if (!session) throw new ApiError('로그인이 필요해요.', 401)
  const res = await fetch(path, {
    ...init,
    headers: { ...init?.headers, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(body.error ?? '오류가 났어요. 잠시 뒤 다시 시도해 주세요.', res.status)
  return body as T
}

// 사진 한 장 올리기 (본문 = JPG 그대로)
export async function uploadPhoto(blob: Blob): Promise<string> {
  const { data: { session } } = await linkademy.auth.getSession()
  if (!session) throw new ApiError('로그인이 필요해요.', 401)
  const res = await fetch('/api/upload', {
    method: 'POST', body: blob,
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'image/jpeg' },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(body.error ?? '사진을 올리지 못했어요.', res.status)
  return body.path as string
}

export type Viewer = { id: string; name: string; role: 'teacher' | 'student' }
