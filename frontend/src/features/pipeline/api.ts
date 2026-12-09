import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'
import { apiFetch } from '../../api/client'
import { invalidateAfter } from '../../api/invalidation'
import { type Board, applyMove } from './board'
import type { Stage } from '../deals'
import { pipelineKeys } from './keys'

export function usePipeline() {
  return useQuery({
    queryKey: pipelineKeys.board,
    queryFn: ({ signal }) => apiFetch<Board>('/pipeline', { signal }),
  })
}

export type Move = { dealId: number; stage: Stage; beforeId: number | null }

/**
 * P3: a drop changes the board in the cache at once, then saves. If the save fails the board goes
 * back to how it was and the caller is told. The server's board replaces ours when it arrives, so
 * the figures are always the server's.
 */
export function useMoveDeal() {
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: ({ dealId, stage, beforeId }: Move) =>
      apiFetch<Board>(`/deals/${dealId}/move`, {
        method: 'POST',
        body: { stage, before_id: beforeId },
      }),
  })
  const inFlight = useRef(0)

  return useCallback(
    async (move: Move): Promise<void> => {
      const key = pipelineKeys.board
      // Not awaited: the cache must change in the same breath as the drop, or the card flickers.
      void client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<Board>(key)
      if (previous)
        client.setQueryData(key, applyMove(previous, move.dealId, move.stage, move.beforeId))
      inFlight.current += 1
      try {
        const board = await save.mutateAsync(move)
        // With another move still on its way, wait for the last answer so the board does not flicker.
        if (inFlight.current === 1) client.setQueryData(key, board)
        // The board is already fresh. Everything else that shows this deal is not.
        void invalidateAfter(client, 'deal.saved', [pipelineKeys.board])
      } catch (error) {
        if (previous) client.setQueryData(key, previous)
        void client.invalidateQueries({ queryKey: key })
        throw error
      } finally {
        inFlight.current -= 1
      }
    },
    [client, save],
  )
}
