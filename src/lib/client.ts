'use client'

import { createClient } from '@supabase/supabase-js'

// 브라우저용: Linkademy 계정 로그인에만 쓴다 (문제 DB에는 직접 접근하지 않음)
export const linkademy = createClient(
  process.env.NEXT_PUBLIC_LINKADEMY_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_LINKADEMY_SUPABASE_ANON_KEY!,
  { auth: { storageKey: 'forest-math-bank-auth' } },
)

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

export type Viewer = { id: string; name: string; role: 'teacher' | 'student' }
