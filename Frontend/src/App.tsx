import { BrowserRouter, Route, Routes } from 'react-router'
import { RequireAuth, RequireRole } from './components/app/AppLayout'
import { AuthProvider } from './lib/auth'
import type { User } from './lib/types'
import AdminAuditPage from './pages/admin/AdminAuditPage'
import AdminCommentsPage from './pages/admin/AdminCommentsPage'
import AdminDevicePage from './pages/admin/AdminDevicePage'
import AdminDevicesPage from './pages/admin/AdminDevicesPage'
import AdminDocumentsPage from './pages/admin/AdminDocumentsPage'
import AdminHomePage from './pages/admin/AdminHomePage'
import AdminReportPage from './pages/admin/AdminReportPage'
import AdminReportsPage from './pages/admin/AdminReportsPage'
import AdminUsersPage from './pages/admin/AdminUsersPage'
import { DEMO_ENABLED } from './demo/config'
import DemoPage from './demo/DemoPage'
import AlertPage from './pages/AlertPage'
import AlertsPage from './pages/AlertsPage'
import DocumentFormPage from './pages/documents/DocumentFormPage'
import DocumentsPage from './pages/documents/DocumentsPage'
import FeedPage from './pages/FeedPage'
import FollowPage from './pages/FollowPage'
import ChildAlertPage from './pages/me/ChildAlertPage'
import ChildrenPage from './pages/me/ChildrenPage'
import DevicesPage from './pages/me/DevicesPage'
import MeHomePage from './pages/me/MeHomePage'
import MyAlertsPage from './pages/me/MyAlertsPage'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import ReportPage from './pages/ReportPage'
import TrackerPage from './pages/TrackerPage'

// The real router (it replaces the tiny "if the path starts with /demo" router).
// basename = the folder the site lives in: "/" locally, "/SafeMe/" on GitHub Pages.
const MODERATORS: User['role'][] = ['admin', 'super_admin']

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          {/* PRESENTATION DEMO (src/demo), hidden with VITE_DEMO=false */}
          {DEMO_ENABLED && <Route path="/demo" element={<DemoPage />} />}
          <Route path="/login" element={<LoginPage />} />

          {/* Public pages: no account needed */}
          <Route path="/feed" element={<FeedPage />} />
          <Route path="/report" element={<ReportPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/alerts/:id" element={<AlertPage />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/documents/found" element={<DocumentFormPage mode="found" />} />
          <Route path="/documents/lost" element={<DocumentFormPage mode="lost" />} />
          <Route path="/suivi" element={<FollowPage />} />

          {/* Parent space: logged in */}
          <Route path="/me" element={<RequireAuth><MeHomePage /></RequireAuth>} />
          <Route path="/me/children" element={<RequireAuth><ChildrenPage /></RequireAuth>} />
          <Route path="/me/children/:id/alert" element={<RequireAuth><ChildAlertPage /></RequireAuth>} />
          <Route path="/me/devices" element={<RequireAuth><DevicesPage /></RequireAuth>} />
          <Route path="/me/alerts" element={<RequireAuth><MyAlertsPage /></RequireAuth>} />
          <Route
            path="/tracker"
            element={
              <RequireAuth>
                <TrackerPage />
              </RequireAuth>
            }
          />

          {/* Admin dashboard: admins (police) AND the super admin */}
          <Route path="/admin" element={<RequireRole roles={MODERATORS}><AdminHomePage /></RequireRole>} />
          <Route path="/admin/reports" element={<RequireRole roles={MODERATORS}><AdminReportsPage /></RequireRole>} />
          <Route path="/admin/reports/:id" element={<RequireRole roles={MODERATORS}><AdminReportPage /></RequireRole>} />
          <Route path="/admin/documents" element={<RequireRole roles={MODERATORS}><AdminDocumentsPage /></RequireRole>} />
          <Route path="/admin/devices" element={<RequireRole roles={MODERATORS}><AdminDevicesPage /></RequireRole>} />
          <Route path="/admin/devices/:id" element={<RequireRole roles={MODERATORS}><AdminDevicePage /></RequireRole>} />
          <Route path="/admin/comments" element={<RequireRole roles={MODERATORS}><AdminCommentsPage /></RequireRole>} />
          <Route path="/admin/audit" element={<RequireRole roles={['super_admin']}><AdminAuditPage /></RequireRole>} />
          {/* Accounts: the super admin only */}
          <Route path="/admin/users" element={<RequireRole roles={['super_admin']}><AdminUsersPage /></RequireRole>} />

          <Route path="*" element={<LandingPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
