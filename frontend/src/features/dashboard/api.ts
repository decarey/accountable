import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../../api/client'
import type { components } from '../../api/schema'
import { dashboardKeys } from './keys'

export type Dashboard = components['schemas']['DashboardRead']
export type Settings = components['schemas']['SettingsRead']

/** A14: everything the dashboard shows, in one request. */
export function useDashboard() {
  return useQuery({
    queryKey: dashboardKeys.summary,
    queryFn: ({ signal }) => apiFetch<Dashboard>('/dashboard', { signal }),
  })
}

export function useSettings() {
  return useQuery({
    queryKey: dashboardKeys.settings,
    queryFn: ({ signal }) => apiFetch<Settings>('/settings', { signal }),
  })
}

/** D1: the dismissal is stored in the database, so it holds after a restart. */
export function useDismissWelcome() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () =>
      apiFetch<Settings>('/settings', { method: 'PATCH', body: { welcome_dismissed: true } }),
    onSuccess: (settings) => client.setQueryData(dashboardKeys.settings, settings),
  })
}
