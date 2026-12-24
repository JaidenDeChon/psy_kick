import type { SupabaseClient } from '@supabase/supabase-js'
import { MFA_REQUIRED } from '~/server/utils/mfa'

export function useApi() {
  // Capture nuxtApp at setup time (Vue context); the client is created lazily.
  const nuxtApp = useNuxtApp()
  // Set when the server says this session still owes its authenticator code;
  // layouts/default.vue then opens the code dialog (MfaChallengeDialog).
  const mfaRequired = useState<boolean>('mfaRequired', () => false)

  async function apiFetch<T = unknown>(url: string, options: Parameters<typeof $fetch>[1] = {}): Promise<T> {
    const getSupabase = nuxtApp.$getSupabase as (() => Promise<SupabaseClient>) | undefined

    // First call here triggers lazy client creation + anonymous sign-in.
    let token: string | undefined
    if (getSupabase) {
      try {
        const supabase = await getSupabase()
        token = (await supabase.auth.getSession()).data.session?.access_token
      } catch (err) {
        console.error('[psy_kick] Supabase init failed:', err)
      }
    }

    try {
      return await ($fetch as any)(url, {
        ...options,
        headers: {
          ...(options.headers as Record<string, string> | undefined),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      }) as T
    }
    catch (err) {
      const e = err as { statusCode?: number; data?: { data?: { code?: string } } }
      if (e?.statusCode === 401 && e?.data?.data?.code === MFA_REQUIRED) mfaRequired.value = true
      throw err
    }
  }

  return { apiFetch }
}
