'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { Viewer } from '@/lib/client'
import { LogoIcon } from './Logo'

// Linkademy 학생 화면과 같은 흰 상단바
export default function Header({ viewer, onSignOut }: { viewer: Viewer | null; onSignOut: () => void }) {
  const path = usePathname()
  const tab = (href: string, label: string) => {
    const on = path === href
    return (
      <Link href={href}
        className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors ${on ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}>
        {label}
      </Link>
    )
  }
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
      <div className="mx-auto max-w-3xl px-4 py-3 flex items-center gap-3">
        <Link href="/" className="flex items-center gap-2 hover:opacity-75 transition-opacity">
          <LogoIcon size={28} icon={15} rounded="rounded-lg" />
          <span className="text-sm font-bold text-slate-800">포레스트 매스 <span className="text-emerald-700">기출 해설</span></span>
        </Link>
        {viewer?.role === 'teacher' && (
          <nav className="hidden sm:flex items-center gap-1.5 ml-2">
            {tab('/', '검색')}
            {tab('/teacher/upload', '해설 올리기')}
            {tab('/teacher/pending', '확인 대기함')}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-3">
          {viewer && <span className="hidden sm:block text-sm text-slate-500">{viewer.name}{viewer.role === 'teacher' ? ' 선생님' : ''}</span>}
          {viewer && (
            <button onClick={onSignOut} className="flex items-center gap-1.5 text-slate-400 hover:text-slate-600 text-sm transition-colors">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span className="hidden sm:block">로그아웃</span>
            </button>
          )}
        </div>
      </div>
      {viewer?.role === 'teacher' && (
        <nav className="sm:hidden flex items-center gap-1.5 px-4 pb-3">
          {tab('/', '검색')}
          {tab('/teacher/upload', '해설 올리기')}
          {tab('/teacher/pending', '확인 대기함')}
        </nav>
      )}
    </header>
  )
}
