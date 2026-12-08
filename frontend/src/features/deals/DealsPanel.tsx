import { useState } from 'react'
import { Button } from '../../components/Button'
import { PlusIcon } from '../../components/icons'
import { Panel } from '../../components/Panel'
import { useLocalTableParams } from '../../components/useTableParams'
import { DEAL_DEFAULTS, DealsTable } from './DealsTable'

/**
 * O1 and C1: a record's deals, with Add deal pre-filled. On an organization page the scope is the
 * organization; on a contact page it is the contact, and its organization is the deal's.
 */
export function DealsPanel({
  organization,
  contact,
}: {
  organization?: { id: number; name: string }
  contact?: { id: number; name: string; organization?: { id: number; name: string } | null }
}) {
  const params = useLocalTableParams(DEAL_DEFAULTS) // AMB-29: local, not in the URL
  const [addRequest, setAddRequest] = useState(0)
  const [highlightId, setHighlightId] = useState<number | null>(null)
  const heading = contact ? 'Deals this contact leads' : 'Deals'

  return (
    <Panel aria-labelledby="deals-heading">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="deals-heading" className="text-[1.05rem] font-semibold">
          {heading}
        </h2>
        <Button icon={PlusIcon} onClick={() => setAddRequest((n) => n + 1)}>
          Add deal
        </Button>
      </div>
      <DealsTable
        params={params}
        scope={{
          organization: organization ?? contact?.organization ?? undefined,
          contact: contact ? { id: contact.id, name: contact.name } : undefined,
        }}
        addRequest={addRequest}
        highlightId={highlightId}
        onSaved={(saved) => {
          setHighlightId(saved.id)
          window.setTimeout(() => setHighlightId(null), 2600)
        }}
      />
    </Panel>
  )
}
