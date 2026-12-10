import { Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { NotFound } from './components/NotFound'
import { QuickAddDialog } from './features/activities'
import { useSignedIn } from './features/auth'
import { ContactPage, ContactsPanel, ContactsScreen } from './features/contacts'
import { DashboardScreen } from './features/dashboard'
import { DealPage, DealsPanel, DealsScreen } from './features/deals'
import { OrganizationPage, OrganizationsScreen } from './features/organizations'
import { PipelineScreen } from './features/pipeline'
import { SearchBox } from './features/search'
import { routePatterns } from './lib/routes'

/**
 * SH4: the route table. It is also where record pages get their panels, so no feature has to
 * import another to build a page.
 */
export function App() {
  const { me, signOut } = useSignedIn()
  return (
    <Routes>
      <Route
        element={
          <AppShell
            search={<SearchBox />}
            account={{ name: me.name, email: me.email, initials: me.initials, signOut }}
            overlays={(shell) => (
              <QuickAddDialog open={shell.quickAddOpen} onOpenChange={shell.onQuickAddOpenChange} />
            )}
          />
        }
      >
        <Route path={routePatterns.dashboard} element={<DashboardScreen />} />
        <Route path={routePatterns.pipeline} element={<PipelineScreen />} />
        <Route path={routePatterns.deals} element={<DealsScreen />} />
        <Route path={routePatterns.deal} element={<DealPage />} />
        <Route path={routePatterns.contacts} element={<ContactsScreen />} />
        <Route
          path={routePatterns.contact}
          element={<ContactPage renderPanels={(contact) => <DealsPanel contact={contact} />} />}
        />
        <Route path={routePatterns.organizations} element={<OrganizationsScreen />} />
        <Route
          path={routePatterns.organization}
          element={
            <OrganizationPage
              renderPanels={(organization) => (
                <>
                  <ContactsPanel organization={organization} />
                  <DealsPanel organization={organization} />
                </>
              )}
            />
          }
        />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
