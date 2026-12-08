import { describe, expect, it } from 'vitest'
import { routePatterns, routes } from './routes'

describe('route builders', () => {
  it('[SH4] build every path the router expects', () => {
    expect(routes.dashboard()).toBe('/')
    expect(routes.pipeline()).toBe('/pipeline')
    expect(routes.deals()).toBe('/deals')
    expect(routes.deal(7)).toBe('/deals/7')
    expect(routes.contacts()).toBe('/contacts')
    expect(routes.contact('12')).toBe('/contacts/12')
    expect(routes.organizations()).toBe('/organizations')
    expect(routes.organization(3)).toBe('/organizations/3')
  })

  it('[SH4] builders match their router patterns', () => {
    expect(routePatterns.deal.replace(':id', '7')).toBe(routes.deal(7))
    expect(routePatterns.contact.replace(':id', '7')).toBe(routes.contact(7))
    expect(routePatterns.organization.replace(':id', '7')).toBe(routes.organization(7))
  })

  it('[SH4] add a query string only when there is one', () => {
    expect(routes.deals({ late: 'true' })).toBe('/deals?late=true')
    expect(routes.deals({})).toBe('/deals')
  })
})
