import { describe, expect, it } from 'vitest'
import { webLink } from './links'

describe('web links', () => {
  it('[F-ORG1] keeps an http or https address', () => {
    expect(webLink('https://acme.example')).toBe('https://acme.example')
    expect(webLink('http://acme.example/about?x=1')).toBe('http://acme.example/about?x=1')
  })

  it('[F-ORG1] gives nothing for an address that would run code or open something else', () => {
    for (const bad of [
      'javascript:alert(1)',
      ' javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'vbscript:x',
      'acme.example',
      '',
      null,
      undefined,
    ]) {
      expect(webLink(bad), String(bad)).toBeNull()
    }
  })
})
