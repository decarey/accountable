import { useState } from 'react'
import { Button } from '../../components/Button'
import { PlusIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { Panel } from '../../components/Panel'
import { useTableParams } from '../../components/useTableParams'
import { CONTACT_DEFAULTS, ContactsTable } from './ContactsTable'

export function ContactsScreen() {
  const params = useTableParams(CONTACT_DEFAULTS, 'status')
  const [addRequest, setAddRequest] = useState(0)
  const [highlightId, setHighlightId] = useState<number | null>(null)

  return (
    <>
      <PageHeader
        title="Contacts"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setAddRequest((n) => n + 1)}>
            Add contact
          </Button>
        }
      />
      <Panel>
        <ContactsTable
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
