import { useState } from 'react'
import { Button } from '../../components/Button'
import { PlusIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { Panel } from '../../components/Panel'
import { useTableParams } from '../../components/useTableParams'
import { DEAL_DEFAULTS, DealsTable } from './DealsTable'

export function DealsScreen() {
  const params = useTableParams(DEAL_DEFAULTS, 'stage', 'late')
  const [addRequest, setAddRequest] = useState(0)
  const [highlightId, setHighlightId] = useState<number | null>(null)

  return (
    <>
      <PageHeader
        title="Deals"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setAddRequest((n) => n + 1)}>
            Add deal
          </Button>
        }
      />
      <Panel>
        <DealsTable
          params={params}
          addRequest={addRequest}
          highlightId={highlightId}
          onSaved={(saved) => {
            setHighlightId(saved.id)
            window.setTimeout(() => setHighlightId(null), 2600)
          }}
        />
      </Panel>
    </>
  )
}
