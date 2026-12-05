// Linkademy 로그인 화면과 같은 모양의 아이콘 (책 모양)
export function LogoIcon({ size = 56, icon = 28, rounded = 'rounded-2xl' }: { size?: number; icon?: number; rounded?: string }) {
  return (
    <div className={`brand-gradient ${rounded} flex items-center justify-center shadow-lg shrink-0`}
      style={{ width: size, height: size }}>
      <svg width={icon} height={icon} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
        <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
      </svg>
    </div>
  )
}
