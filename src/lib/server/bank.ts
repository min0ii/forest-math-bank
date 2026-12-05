import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// 포레스트 매스 문제 DB. 서버(API)에서만 쓴다 — service_role 키는 브라우저로 절대 보내지 않는다.
let client: SupabaseClient | null = null

export function bank(): SupabaseClient {
  if (client) return client
  const url = process.env.BANK_SUPABASE_URL
  const key = process.env.BANK_SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('문제 DB 설정이 비어 있어요. .env.local 의 BANK_SUPABASE_SERVICE_ROLE_KEY 를 확인해 주세요.')
  }
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return client
}

// 비공개 그림을 화면에 보여 주기 위한 짧은 유효기간(1시간) 주소
export async function signedUrls(bucket: string, paths: string[]): Promise<string[]> {
  if (paths.length === 0) return []
  const { data, error } = await bank().storage.from(bucket).createSignedUrls(paths, 60 * 60)
  if (error || !data) throw new Error(`그림 주소를 만들지 못했어요: ${error?.message ?? ''}`)
  return data.map(d => d.signedUrl ?? '')
}

// API 처리 중 예상 못 한 오류(설정 누락 등)도 화면에 이유가 보이도록 JSON으로 돌려준다
export function safe<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args)
    } catch (e) {
      console.error(e)
      return Response.json({ error: (e as Error).message || '서버 오류가 났어요.' }, { status: 500 })
    }
  }
}
