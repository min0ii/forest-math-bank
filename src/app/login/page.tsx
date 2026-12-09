'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { api, ApiError, formatPhone, linkademy, phoneToEmail, signOutHere } from '@/lib/client'
import { LogoIcon } from '@/components/Logo'

const inputClass = 'w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent'

function LoginForm() {
  const router = useRouter()
  const reason = useSearchParams().get('reason')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(reason ?? '')
  const [loading, setLoading] = useState(false)

  // Linkademy에 이미 로그인되어 있으면(같은 쿠키) 바로 들어간다
  useEffect(() => {
    if (reason) return
    api('/api/me').then(() => router.replace('/')).catch(() => {})
  }, [reason, router])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const { error: authError } = await linkademy.auth.signInWithPassword({
      email: phoneToEmail(phone), password,
    })
    if (authError) {
      setError('전화번호 또는 비밀번호가 올바르지 않아요.')
      setLoading(false)
      return
    }
    try {
      await api('/api/me')
      router.replace('/')
    } catch (err) {
      await signOutHere()
      setError((err as ApiError).message)
      setLoading(false)
    }
  }

  return (
    <div className="login-bg flex-1 min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">

        {/* 브랜드 영역 */}
        <div className="text-center mb-10">
          <div className="flex items-center justify-center mb-4"><LogoIcon /></div>
          <h1 className="text-4xl font-black tracking-tight">
            <span style={{ color: '#047857' }}>Forest</span><span className="text-slate-800"> Math</span>
          </h1>
          <p className="text-slate-400 text-sm mt-2 tracking-widest font-medium">평가원 기출 해설</p>
        </div>

        {/* 로그인 폼 */}
        <div className="bg-white rounded-2xl shadow-sm border border-emerald-100 p-6">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">전화번호</label>
              <input
                type="tel" inputMode="numeric" autoComplete="username" required
                value={phone} onChange={e => setPhone(formatPhone(e.target.value))}
                placeholder="010-0000-0000" className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">비밀번호</label>
              <input
                type="password" autoComplete="current-password" required
                value={password} onChange={e => setPassword(e.target.value)}
                placeholder="비밀번호 입력" className={inputClass}
              />
            </div>

            {error && (
              <p className="text-red-500 text-sm bg-red-50 px-4 py-3 rounded-xl whitespace-pre-line break-words">{error}</p>
            )}

            <button
              type="submit" disabled={loading}
              className="brand-gradient w-full py-3 text-white font-semibold rounded-xl transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? '로그인 중...' : '로그인'}
            </button>
          </form>
        </div>

        <p className="text-center text-sm text-slate-500 mt-3">Linkademy 계정으로 로그인해요</p>
        <p className="text-center text-sm text-slate-400 mt-1">비밀번호를 잊었다면 Linkademy에서 찾을 수 있어요</p>

      </div>
    </div>
  )
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>
}
