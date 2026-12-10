import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../../api/client'
import type { components } from '../../api/schema'
import { authKeys } from './keys'

export type AuthConfig = components['schemas']['AuthConfig']
export type Me = components['schemas']['Me']

/** A20: how this browser signs in. It never changes while the page is open. */
export function useAuthConfig() {
  return useQuery({
    queryKey: authKeys.config,
    queryFn: ({ signal }) => apiFetch<AuthConfig>('/auth/config', { signal }),
    staleTime: Infinity,
  })
}

/** A22: the signed-in person, for the user menu. */
export function useMe(enabled: boolean) {
  return useQuery({
    queryKey: authKeys.me,
    queryFn: ({ signal }) => apiFetch<Me>('/me', { signal }),
    enabled,
    staleTime: Infinity,
  })
}
