/**
 * The address as given to put in a link, or null when it is not a plain web address. The server only keeps
 * http and https addresses, but a link is the place a `javascript:` address would run, so it is
 * checked here as well rather than trusted (AMB-95).
 */
export function webLink(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? value : null
  } catch {
    return null
  }
}
