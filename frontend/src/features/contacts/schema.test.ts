import { describe, expect, it } from 'vitest'
import { contactSchema } from './schema'

const base = {
  name: 'Jo',
  email: '',
  phone: '',
  job_title: '',
  status: 'lead',
  organization_id: null,
}
const emailProblem = (email: string) =>
  contactSchema.safeParse({ ...base, email }).error?.issues.find((i) => i.path[0] === 'email')
    ?.message

describe('contact email', () => {
  it('[F-CON2] accepts ordinary addresses, including an apostrophe and a plus', () => {
    for (const ok of [
      'jo@acme.example',
      "o'brien@acme.example",
      'jo+tag@sub.acme.example',
      'first.last@acme.co.uk',
      'ünal@bücher.example',
      '',
    ]) {
      expect(emailProblem(ok), ok).toBeUndefined()
    }
  })

  it('[F-CON2] refuses an address that could carry a subject, a body or a second recipient', () => {
    for (const bad of [
      'a@b.co?subject=x&body=y',
      'a@b.co#frag',
      'a%40b@c.co',
      'a,b@c.co',
      'a;b@c.co',
      'a@b.co/x',
      '<a@b.co>',
      'a"b@c.co',
      'a\u0000@b.co',
      'not an email',
    ]) {
      expect(emailProblem(bad), bad).toBe('Enter an email like name@example.com.')
    }
  })
})
