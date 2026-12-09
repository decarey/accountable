import { z } from 'zod'
import { DATE_RANGE_MESSAGE, isReasonableDate } from '../../lib/dates'
import { MAX_VALUE_CENTS, dollarsToCents } from '../../lib/money'
import { STAGES } from './stage'

export const NAME_LIMIT = 120

/** The same rules as the server, so the message shows on blur. The server still decides. */
export const dealSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Add a name for this deal.')
    .max(NAME_LIMIT, `Use ${NAME_LIMIT} characters or fewer.`),
  organization_id: z
    .number()
    .nullable()
    .refine((value) => value !== null, { message: 'Choose an organization.' }),
  contact_id: z.number().nullable(),
  stage: z.enum(STAGES, { message: 'Choose a stage.' }),
  // Typed as dollars, sent as cents (R1).
  value: z.string().superRefine((text, context) => {
    const cents = dollarsToCents(text)
    if (cents === null || cents < 0) {
      context.addIssue({ code: 'custom', message: 'Enter a value of $0 or more.' })
    } else if (cents > MAX_VALUE_CENTS) {
      context.addIssue({ code: 'custom', message: 'Enter a value of $10,000,000,000 or less.' })
    }
  }),
  probability: z.string().refine(
    (text) => {
      const trimmed = text.trim()
      if (trimmed === '') return true
      const number = Number(trimmed)
      return /^\d+$/.test(trimmed) && number >= 0 && number <= 100
    },
    { message: 'Enter a probability from 0 to 100.' },
  ),
  close_date: z
    .string()
    .refine((text) => text === '' || /^\d{4,6}-\d{2}-\d{2}$/.test(text), {
      message: 'Enter a date.',
    })
    .refine((text) => text === '' || !/^\d{4,6}-/.test(text) || isReasonableDate(text), {
      message: DATE_RANGE_MESSAGE,
    }),
})

/** What the form holds while it is being filled in: the organization may still be empty. */
export type DealFormInput = z.input<typeof dealSchema>
/** What it hands over once every rule has passed. */
export type DealFormValues = z.output<typeof dealSchema>
