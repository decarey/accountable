import { z } from 'zod'

export const NAME_LIMIT = 120
export const NOTES_LIMIT = 5000

/** F-ORG2, mirrored from the server so the message appears on blur. The server still decides. */
export function looksLikeWebAddress(value: string): boolean {
  const text = value.trim()
  if (text === '') return true
  const withScheme = text.includes('://') ? text : `https://${text}`
  if (/\s/.test(withScheme)) return false
  try {
    const url = new URL(withScheme)
    const host = url.hostname
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      host.includes('.') &&
      !host.startsWith('.') &&
      !host.endsWith('.')
    )
  } catch {
    return false
  }
}

export const organizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Add a name for this organization.')
    .max(NAME_LIMIT, `Use ${NAME_LIMIT} characters or fewer.`),
  website: z.string().refine(looksLikeWebAddress, 'Enter a web address like example.com.'),
  industry: z.string().trim().max(NAME_LIMIT, `Use ${NAME_LIMIT} characters or fewer.`),
  notes: z.string().max(NOTES_LIMIT, 'Use 5,000 characters or fewer.'),
})

export type OrganizationFormValues = z.infer<typeof organizationSchema>
