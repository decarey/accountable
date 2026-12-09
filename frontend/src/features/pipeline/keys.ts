import { queryRoots } from '../../api/queryRoots'

export const pipelineKeys = {
  board: [...queryRoots.pipeline, 'board'] as const,
}
