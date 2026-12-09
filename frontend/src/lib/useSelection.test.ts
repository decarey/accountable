import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useSelection } from './useSelection'

const first = (list: { ids: string[] }) => list.ids[0] ?? ''

describe('useSelection', () => {
  it('[GS1] starts on the first row, and nothing before there is a list', () => {
    const { result, rerender } = renderHook(({ list }) => useSelection(list, first), {
      initialProps: { list: undefined as { ids: string[] } | undefined },
    })
    expect(result.current[0]).toBe('')
    rerender({ list: { ids: ['a', 'b'] } })
    expect(result.current[0]).toBe('a')
  })

  it('[GS1] keeps a row picked with the arrow keys, until a new list arrives', () => {
    const one = { ids: ['a', 'b', 'c'] }
    const { result, rerender } = renderHook(({ list }) => useSelection(list, first), {
      initialProps: { list: one },
    })
    act(() => result.current[1]('c'))
    expect(result.current[0]).toBe('c')
    rerender({ list: one })
    expect(result.current[0]).toBe('c')
    rerender({ list: { ids: ['x', 'y'] } })
    expect(result.current[0]).toBe('x')
  })
})
