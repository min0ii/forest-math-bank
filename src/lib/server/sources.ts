import type { SupabaseClient } from '@supabase/supabase-js'
import type { Kind } from '@/lib/constants'

// 시험(시험지 1회분) id 찾기. create면 없을 때 새로 등록한다.
export async function sourceId(db: SupabaseClient, kind: Kind, year: number, exam: string, create = false): Promise<string | null> {
  const { data } = await db.from('sources').select('id')
    .eq('kind', kind).eq('school_year', year).eq('exam', exam).maybeSingle()
  if (data) return data.id as string
  if (!create) return null
  const ins = await db.from('sources').insert({ kind, school_year: year, exam }).select('id').single()
  if (ins.error) {
    // 동시에 같은 시험을 등록한 경우: 다시 찾는다
    if (ins.error.code === '23505') return sourceId(db, kind, year, exam)
    throw new Error('시험을 등록하지 못했어요.')
  }
  return ins.data.id as string
}
