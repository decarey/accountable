import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { duplicateOf, fieldErrorsOf, messageOf } from '../../api/errors'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { TextAreaField, TextField } from '../../components/form/Field'
import { useToast } from '../../components/Toast'
import { formatNumber } from '../../lib/format'
import { routes } from '../../lib/routes'
import { type Organization, useIndustries, useSaveOrganization } from './api'
import { NOTES_LIMIT, type OrganizationFormValues, organizationSchema } from './schema'

export type OrganizationFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editing this one. Leave out to add. */
  organization?: Organization | null
  onSaved?: (saved: Organization) => void
}

function valuesOf(organization?: Organization | null): OrganizationFormValues {
  return {
    name: organization?.name ?? '',
    website: organization?.website ?? '',
    industry: organization?.industry ?? '',
    notes: organization?.notes ?? '',
  }
}

/**
 * F-GEN1: one dialog for Add and Edit. Validates on blur and on submit; the first bad field gets
 * focus. The form is mounted only while the dialog is open, so it starts fresh every time.
 */
export function OrganizationFormDialog(props: OrganizationFormDialogProps) {
  return props.open ? <OrganizationForm {...props} /> : null
}

function OrganizationForm({
  open,
  onOpenChange,
  organization,
  onSaved,
}: OrganizationFormDialogProps) {
  const editing = organization ?? null
  const formId = useId()
  const toast = useToast()
  const save = useSaveOrganization(editing?.id ?? null)
  const industries = useIndustries(open)
  const [duplicate, setDuplicate] = useState<{ existingId: number; message: string } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const form = useForm<OrganizationFormValues>({
    resolver: zodResolver(organizationSchema),
    defaultValues: valuesOf(editing),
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
        website: values.website.trim() || null,
        industry: values.industry.trim() || null,
        notes: values.notes || null,
      })
      toast.success(editing ? `Saved ${saved.name}.` : `Added ${saved.name}.`)
      onOpenChange(false)
      onSaved?.(saved)
    } catch (error) {
      const existing = duplicateOf(error)
      if (existing) {
        setDuplicate(existing)
        setError('name', { type: 'server', message: existing.message }, { shouldFocus: true })
        return
      }
      const fields = fieldErrorsOf(error)
      const names = Object.keys(fields) as (keyof OrganizationFormValues)[]
      if (names.length > 0) {
        names.forEach((field, index) =>
          setError(field, { type: 'server', message: fields[field] }, { shouldFocus: index === 0 }),
        )
        return
      }
      setFormError(messageOf(error))
    }
  })

  const nameError = duplicate ? (
    <DuplicateMessage
      message={duplicate.message}
      existingId={duplicate.existingId}
      onFollow={() => onOpenChange(false)}
    />
  ) : (
    formState.errors.name?.message
  )

  const notesLength = (useWatch({ control, name: 'notes' }) ?? '').length

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Edit organization' : 'Add organization'}
      onSubmit={onSubmit}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Add organization'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField
          label="Name"
          required
          autoComplete="off"
          error={nameError}
          {...register('name', { onChange: () => duplicate && setDuplicate(null) })}
        />
        <TextField
          label="Website"
          placeholder="example.com"
          autoComplete="off"
          error={formState.errors.website?.message}
          {...register('website')}
        />
        <TextField
          label="Industry"
          autoComplete="off"
          list={`${formId}-industries`}
          error={formState.errors.industry?.message}
          {...register('industry')}
        />
        <datalist id={`${formId}-industries`}>
          {(industries.data ?? []).map((industry) => (
            <option key={industry} value={industry} />
          ))}
        </datalist>
        <TextAreaField
          label="Notes"
          aside={`${formatNumber(notesLength)} / ${formatNumber(NOTES_LIMIT)}`}
          error={formState.errors.notes?.message}
          {...register('notes')}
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

/** F-GEN2: the duplicate message names the existing record and links to it. */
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
      <Link
        to={routes.organization(existingId)}
        onClick={onFollow}
        className="font-semibold underline"
      >
        {name}
      </Link>
      .
    </>
  )
}
