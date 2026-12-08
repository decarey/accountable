import { Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { NotFound } from './components/NotFound'
import { ContactPage, ContactsScreen } from './features/contacts'
import { DashboardScreen } from './features/dashboard'
import { DealPage, DealsScreen } from './features/deals'
import { OrganizationPage, OrganizationsScreen } from './features/organizations'
import { PipelineScreen } from './features/pipeline'
import { routePatterns } from './lib/routes'

/** SH4: the route table. */
export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path={routePatterns.dashboard} element={<DashboardScreen />} />
        <Route path={routePatterns.pipeline} element={<PipelineScreen />} />
        <Route path={routePatterns.deals} element={<DealsScreen />} />
        <Route path={routePatterns.deal} element={<DealPage />} />
        <Route path={routePatterns.contacts} element={<ContactsScreen />} />
        <Route path={routePatterns.contact} element={<ContactPage />} />
        <Route path={routePatterns.organizations} element={<OrganizationsScreen />} />
        <Route path={routePatterns.organization} element={<OrganizationPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
