import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { fieldErrorsOf, messageOf } from '../../api/errors'
import { useContactLookup, useOrganizationLookup } from '../../api/lookups'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { TextField } from '../../components/form/Field'
import { SearchSelect } from '../../components/form/SearchSelect'
import { useToast } from '../../components/Toast'
import { MAX_YEAR, MIN_YEAR, todayIso } from '../../lib/dates'
import { centsToInput, dollarsToCents } from '../../lib/money'
import { OrganizationFormDialog } from '../organizations'
import { type Deal, type DealInput, useSaveDeal } from './api'
import { type DealFormInput, type DealFormValues, dealSchema } from './schema'
import { isOpen, isStage, STAGE_PROBABILITY, STAGES, type Stage } from './stage'

export type DealFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editing this one. Leave out to add. */
  deal?: Deal | null
  /** Add with this organization already chosen (Add deal on an organization page). */
  presetOrganization?: { id: number; name: string } | null
  /** Add with this contact already chosen (Add deal on a contact page). */
  presetContact?: { id: number; name: string } | null
  /** Add into this stage, which cannot then be changed (Add deal at the foot of a board column). */
  fixedStage?: Stage
  onSaved?: (saved: Deal) => void
}

function valuesOf(deal: Deal | null, props: DealFormDialogProps): DealFormInput {
  const stage = deal?.stage ?? props.fixedStage ?? 'New'
  return {
    name: deal?.name ?? '',
    organization_id: deal ? deal.organization_id : (props.presetOrganization?.id ?? null),
    contact_id: deal ? (deal.contact?.id ?? null) : (props.presetContact?.id ?? null),
    stage: isStage(stage) ? stage : 'New',
    value: deal ? centsToInput(deal.value_cents) : '',
    probability: String(
      deal ? deal.probability : STAGE_PROBABILITY[isStage(stage) ? stage : 'New'],
    ),
    close_date: deal?.close_date ?? '',
  }
}

/** F-GEN1: one dialog for Add and Edit, mounted only while open so it starts fresh every time. */
export function DealFormDialog(props: DealFormDialogProps) {
  return props.open ? <DealForm {...props} /> : null
}

function DealForm(props: DealFormDialogProps) {
  const { open, onOpenChange, deal, presetOrganization, presetContact, fixedStage, onSaved } = props
  const editing = deal ?? null
  const toast = useToast()
  const save = useSaveDeal(editing?.id ?? null)
  const [formError, setFormError] = useState<string | null>(null)
  const [probabilityTouched, setProbabilityTouched] = useState(false)
  const [orgText, setOrgText] = useState('')
  const [contactText, setContactText] = useState('')
  const [orgLabel, setOrgLabel] = useState(editing?.organization?.name ?? presetOrganization?.name)
  const [contactLabel, setContactLabel] = useState(editing?.contact?.name ?? presetContact?.name)
  const [addingOrganization, setAddingOrganization] = useState(false)

  const form = useForm<DealFormInput, unknown, DealFormValues>({
    resolver: zodResolver(dealSchema),
    defaultValues: valuesOf(editing, props),
    mode: 'onBlur',
    shouldFocusError: true,
  })
  const { register, handleSubmit, setError, setValue, formState, control } = form
  const organizationId = useWatch({ control, name: 'organization_id' })
  const stage = useWatch({ control, name: 'stage' })
  const closeDate = useWatch({ control, name: 'close_date' })

  const organizations = useOrganizationLookup(orgText)
  const contacts = useContactLookup(contactText, organizationId)

  // F-DEAL7: a soft warning only. Saving is never blocked by it.
  const closeDatePassed = isOpen(stage) && closeDate !== '' && closeDate < todayIso()

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    const probabilityText = values.probability.trim()
    const probability = probabilityText === '' ? null : Number(probabilityText)
    const dirty = formState.dirtyFields
    const body: Partial<DealInput> = {
      name: values.name.trim(),
      organization_id: values.organization_id,
      stage: values.stage,
      value_cents: dollarsToCents(values.value) ?? 0,
      close_date: values.close_date || null,
    }
    if (!editing) {
      body.contact_id = values.contact_id
      body.probability = probability // empty means the stage's usual one (R6)
    } else {
      // AMB-15: a contact the person did not touch is left out, so one that was archived stays.
      if (dirty.contact_id || dirty.organization_id) body.contact_id = values.contact_id
      // AMB-10: with a stage change, send a probability only if it was edited by hand.
      const stageChanged = values.stage !== editing.stage
      if (probability !== null && (stageChanged ? probabilityTouched : dirty.probability)) {
        body.probability = probability
      }
    }
    try {
      const saved = await save.mutateAsync(body)
      toast.success(editing ? `Saved ${saved.name}.` : `Added ${saved.name}.`)
      onOpenChange(false)
      onSaved?.(saved)
    } catch (error) {
      const fields = fieldErrorsOf(error)
      const keys = Object.keys(fields)
      if (keys.length > 0) {
        keys.forEach((key, index) => {
          // The server names fields as the API does; the form shows the value as dollars.
          const field = (key === 'value_cents' ? 'value' : key) as keyof DealFormInput
          setError(field, { type: 'server', message: fields[key] }, { shouldFocus: index === 0 })
        })
        return
      }
      setFormError(messageOf(error))
    }
  })

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={editing ? 'Edit deal' : 'Add deal'}
        onSubmit={onSubmit}
        footer={
          <>
            <Button onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Add deal'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <TextField
            label="Name"
            required
            autoComplete="off"
            error={formState.errors.name?.message}
            {...register('name')}
          />
          <Controller
            control={control}
            name="organization_id"
            render={({ field, fieldState }) => (
              <SearchSelect
                label="Organization"
                required
                value={field.value}
                selectedLabel={orgLabel}
                onSearch={setOrgText}
                options={(organizations.data?.items ?? []).map((org) => ({
                  id: org.id,
                  label: org.name,
                  detail: org.industry ?? undefined,
                }))}
                loading={organizations.isFetching}
                emptyText="No organizations match."
                placeholder="Search organizations"
                onChange={(id, option) => {
                  field.onChange(id)
                  setOrgLabel(option?.label)
                  // A19: the contact must belong to the organization, so a new one starts empty.
                  if (id !== field.value) {
                    setValue('contact_id', null, { shouldDirty: true })
                    setContactLabel(undefined)
                  }
                }}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
                onCreate={{
                  label: 'Add new organization…',
                  run: () => setAddingOrganization(true),
                }}
              />
            )}
          />
          <Controller
            control={control}
            name="contact_id"
            render={({ field }) => (
              <SearchSelect
                label="Contact"
                value={field.value}
                selectedLabel={contactLabel}
                onSearch={setContactText}
                options={(contacts.data?.items ?? []).map((contact) => ({
                  id: contact.id,
                  label: contact.name,
                  detail: contact.job_title ?? undefined,
                }))}
                loading={contacts.isFetching}
                disabled={organizationId === null}
                hint={organizationId === null ? 'Choose an organization first.' : undefined}
                emptyText="This organization has no contacts."
                placeholder="Search contacts"
                onChange={(id, option) => {
                  field.onChange(id)
                  setContactLabel(option?.label)
                }}
                onBlur={field.onBlur}
              />
            )}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="deal-stage" className="text-[0.88rem] font-semibold">
                Stage{' '}
                <span aria-hidden="true" className="text-raspberry-deep">
                  *
                </span>
              </label>
              <select
                id="deal-stage"
                aria-required
                disabled={fixedStage !== undefined}
                className="w-full rounded-control bg-page px-3.5 py-2.5 text-[0.95rem] focus:bg-white focus:shadow-[0_0_0_2px_var(--color-cerulean)] focus:outline-none disabled:opacity-60"
                {...register('stage', {
                  onChange: (event: { target: { value: string } }) => {
                    // F-DEAL6: the probability follows the stage unless it was edited by hand.
                    const next = event.target.value
                    if (!probabilityTouched && isStage(next)) {
                      setValue('probability', String(STAGE_PROBABILITY[next]))
                    }
                  },
                })}
              >
                {STAGES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
            <TextField
              label="Probability (%)"
              inputMode="numeric"
              autoComplete="off"
              error={formState.errors.probability?.message}
              {...register('probability', { onChange: () => setProbabilityTouched(true) })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Value (USD)"
              required
              inputMode="decimal"
              autoComplete="off"
              placeholder="12,500"
              error={formState.errors.value?.message}
              {...register('value')}
            />
            <TextField
              label="Close date"
              type="date"
              min={`${MIN_YEAR}-01-01`}
              max={`${MAX_YEAR}-12-31`}
              hint={closeDatePassed ? 'This date has already passed.' : undefined}
              hintTone="warning"
              error={formState.errors.close_date?.message}
              {...register('close_date')}
            />
          </div>
          {formError ? (
            <p role="alert" className="text-[0.9rem] text-raspberry-deep">
              {formError}
            </p>
          ) : null}
        </div>
      </Dialog>
      <OrganizationFormDialog
        open={addingOrganization}
        onOpenChange={setAddingOrganization}
        onSaved={(created) => {
          // F-DEAL2: the organization that was just added becomes this deal's organization.
          setValue('organization_id', created.id, { shouldDirty: true, shouldValidate: true })
          setOrgLabel(created.name)
          setValue('contact_id', null, { shouldDirty: true })
          setContactLabel(undefined)
        }}
      />
    </>
  )
}
