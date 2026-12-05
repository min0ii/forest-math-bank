// Linkademy와 같은 보라 로딩 원
export default function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12">
      <div className="w-8 h-8 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
      {label && <p className="text-sm text-slate-400">{label}</p>}
    </div>
  )
}
