import { z } from 'zod'
import { CONTACT_STATUSES } from './status'

export const NAME_LIMIT = 120

// The same shape as the server's: nothing that means something in a link (? & # % , ; < > quotes,
// slashes, brackets), and no control characters.
const PART = String.raw`[^@\s?&#%,;<>"\\/()\[\]]`
const EMAIL = new RegExp(`^${PART}+@${PART}+\\.${PART}+$`)
const CONTROL = /\p{Cc}/u
const PHONE = /^[0-9 +\-()]+$/

/** The same rules as the server, so the message shows on blur. The server still decides. */
export const contactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Add a name for this contact.')
    .max(NAME_LIMIT, `Use ${NAME_LIMIT} characters or fewer.`),
  email: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || (value.length <= 255 && EMAIL.test(value) && !CONTROL.test(value)),
      {
        message: 'Enter an email like name@example.com.',
      },
    ),
  phone: z
    .string()
    .trim()
    .refine((value) => value === '' || (value.length <= 60 && PHONE.test(value)), {
      message: 'Use digits, spaces and + - ( ) only.',
    }),
  job_title: z.string().trim().max(NAME_LIMIT, `Use ${NAME_LIMIT} characters or fewer.`),
  status: z.enum(CONTACT_STATUSES, { message: 'Choose Lead, Qualified or Customer.' }),
  organization_id: z.number().nullable(),
})

export type ContactFormValues = z.infer<typeof contactSchema>
