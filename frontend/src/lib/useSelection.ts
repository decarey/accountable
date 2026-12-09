import { useState } from 'react'

/**
 * Which row of a result list is selected. When a new list arrives the first row is selected again,
 * whatever was selected before; moving with the arrow keys picks a row of the list on screen.
 * Derived from the list itself, so there is no effect to run after it changes.
 */
export function useSelection<T extends object>(
  list: T | undefined,
  first: (list: T) => string,
): readonly [string, (value: string) => void] {
  const [picked, setPicked] = useState<{ list: T | undefined; value: string } | null>(null)
  const value = picked && picked.list === list ? picked.value : list ? first(list) : ''
  return [value, (next: string) => setPicked({ list, value: next })] as const
}
