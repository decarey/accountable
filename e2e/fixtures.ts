import { expect, test as base } from '@playwright/test'

/**
 * Every spec imports `test` from here. It fails the test on any console error or warning,
 * any uncaught page error, and any request that leaves this computer (QB3, and "no internet needed").
 */
export const test = base.extend<{ cleanBrowser: void; expectedConsole: RegExp[] }>({
  // Console messages a test causes on purpose, such as the browser's note about a 500 it was sent.
  expectedConsole: [[], { option: true }],
  cleanBrowser: [
    async ({ page, expectedConsole }, use) => {
      const problems: string[] = []
      page.on('console', (message) => {
        const expected = expectedConsole.some((pattern) => pattern.test(message.text()))
        if ((message.type() === 'error' || message.type() === 'warning') && !expected) {
          problems.push(`console ${message.type()}: ${message.text()}`)
        }
      })
      page.on('pageerror', (error) => problems.push(`page error: ${error.message}`))
      page.on('request', (request) => {
        const url = new URL(request.url())
        const web = url.protocol === 'http:' || url.protocol === 'https:'
        if (web && url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
          problems.push(`request left this computer: ${request.url()}`)
        }
      })
      await use()
      expect(problems, 'the browser console and network should be clean').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
