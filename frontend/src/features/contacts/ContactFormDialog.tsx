import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { useOrganizationLookup } from '../../api/lookups'
import { duplicateOf, fieldErrorsOf, messageOf } from '../../api/errors'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { TextField } from '../../components/form/Field'
import { SearchSelect } from '../../components/form/SearchSelect'
import { useToast } from '../../components/Toast'
import { routes } from '../../lib/routes'
import { type Contact, useSaveContact } from './api'
import { type ContactFormValues, contactSchema } from './schema'
import { CONTACT_STATUSES, statusLabel } from './status'

export type ContactFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editing this one. Leave out to add. */
  contact?: Contact | null
  /** Add with this organization already chosen (O1: Add contact from an organization page). */
  presetOrganization?: { id: number; name: string } | null
  onSaved?: (saved: Contact) => void
}

function valuesOf(
  contact: Contact | null,
  preset: ContactFormDialogProps['presetOrganization'],
): ContactFormValues {
  return {
    name: contact?.name ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    job_title: contact?.job_title ?? '',
    status: (contact?.status as ContactFormValues['status'] | undefined) ?? 'lead',
    organization_id: contact ? contact.organization_id : (preset?.id ?? null),
  }
}

/** F-GEN1: one dialog for Add and Edit, mounted only while open so it starts fresh every time. */
export function ContactFormDialog(props: ContactFormDialogProps) {
  return props.open ? <ContactForm {...props} /> : null
}

function ContactForm({
  open,
  onOpenChange,
  contact,
  presetOrganization,
  onSaved,
}: ContactFormDialogProps) {
  const editing = contact ?? null
  const toast = useToast()
  const save = useSaveContact(editing?.id ?? null)
  const [duplicate, setDuplicate] = useState<{ existingId: number; message: string } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [orgText, setOrgText] = useState('')
  const [orgLabel, setOrgLabel] = useState(editing?.organization?.name ?? presetOrganization?.name)
  const organizations = useOrganizationLookup(orgText)

  const form = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: valuesOf(editing, presetOrganization),
    mode: 'onBlur',
    shouldFocusError: true,
  })
  const { register, handleSubmit, setError, formState, control } = form

  const onSubmit = handleSubmit(async (values) => {
    setDuplicate(null)
    setFormError(null)
    try {
      const saved = await save.mutateAsync({
        name: values.name.trim(),
        email: values.email.trim() || null,
        phone: values.phone.trim() || null,
        job_title: values.job_title.trim() || null,
        status: values.status,
        organization_id: values.organization_id,
      })
      toast.success(editing ? `Saved ${saved.name}.` : `Added ${saved.name}.`)
      onOpenChange(false)
      onSaved?.(saved)
    } catch (error) {
      const existing = duplicateOf(error)
      if (existing) {
        setDuplicate(existing)
        setError('email', { type: 'server', message: existing.message }, { shouldFocus: true })
        return
      }
      const fields = fieldErrorsOf(error)
      const names = Object.keys(fields) as (keyof ContactFormValues)[]
      if (names.length > 0) {
        names.forEach((field, index) =>
          setError(field, { type: 'server', message: fields[field] }, { shouldFocus: index === 0 }),
        )
        return
      }
      setFormError(messageOf(error))
    }
  })

  const emailError = duplicate ? (
    <DuplicateMessage
      message={duplicate.message}
      existingId={duplicate.existingId}
      onFollow={() => onOpenChange(false)}
    />
  ) : (
    formState.errors.email?.message
  )

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Edit contact' : 'Add contact'}
      onSubmit={onSubmit}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Add contact'}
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
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Email"
            type="email"
            autoComplete="off"
            error={emailError}
            {...register('email', { onChange: () => duplicate && setDuplicate(null) })}
          />
          <TextField
            label="Phone"
            type="tel"
            autoComplete="off"
            error={formState.errors.phone?.message}
            {...register('phone')}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Job title"
            autoComplete="off"
            error={formState.errors.job_title?.message}
            {...register('job_title')}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-status" className="text-[0.88rem] font-semibold">
              Status{' '}
              <span aria-hidden="true" className="text-raspberry-deep">
                *
              </span>
            </label>
            <select
              id="contact-status"
              aria-required
              className="w-full rounded-control bg-page px-3.5 py-2.5 text-[0.95rem] focus:bg-white focus:shadow-[0_0_0_2px_var(--color-cerulean)] focus:outline-none"
              {...register('status')}
            >
              {CONTACT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {statusLabel[status]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Controller
          control={control}
          name="organization_id"
          render={({ field, fieldState }) => (
            <SearchSelect
              label="Organization"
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
              }}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />
        {formError ? (
          <p role="alert" className="text-[0.9rem] text-raspberry-deep">
            {formError}
          </p>
        ) : null}
      </div>
    </Dialog>
  )
}

/** F-GEN2: the duplicate message names the existing contact and links to it. */
function DuplicateMessage({
  message,
  existingId,
  onFollow,
}: {
  message: string
  existingId: number
  onFollow: () => void
}) {
  const split = message.lastIndexOf(': ')
  if (split === -1) return <>{message}</>
  const lead = message.slice(0, split + 2)
  const name = message.slice(split + 2).replace(/\.$/, '')
  return (
    <>
      {lead}
      <Link to={routes.contact(existingId)} onClick={onFollow} className="font-semibold underline">
        {name}
      </Link>
      .
    </>
  )
}
