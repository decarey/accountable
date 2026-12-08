import { useState } from 'react'
import { Button } from '../../components/Button'
import { PlusIcon } from '../../components/icons'
import { Panel } from '../../components/Panel'
import { useLocalTableParams } from '../../components/useTableParams'
import { CONTACT_DEFAULTS, ContactsTable } from './ContactsTable'

/** O1: an organization's contacts, with Add contact pre-filled with that organization. */
export function ContactsPanel({ organization }: { organization: { id: number; name: string } }) {
  const params = useLocalTableParams(CONTACT_DEFAULTS) // AMB-29: local, not in the URL
  const [addRequest, setAddRequest] = useState(0)
  const [highlightId, setHighlightId] = useState<number | null>(null)

  return (
    <Panel aria-labelledby="contacts-heading">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="contacts-heading" className="text-[1.05rem] font-semibold">
          Contacts
        </h2>
        <Button icon={PlusIcon} onClick={() => setAddRequest((n) => n + 1)}>
          Add contact
        </Button>
      </div>
      <ContactsTable
        params={params}
        organization={organization}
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
