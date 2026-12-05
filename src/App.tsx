import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import './i18n'
import { useAuthStore } from './store/authStore'
import { AdminLayout } from './components/layout/AdminLayout'
import { LoginPage } from './pages/auth/LoginPage'
import { DashboardPage } from './pages/dashboard/DashboardPage'
import { UsersPage } from './pages/users/UsersPage'
import { GeoPage } from './pages/geo/GeoPage'
import { ServicesPage } from './pages/services/ServicesPage'
import { TicketsPage } from './pages/tickets/TicketsPage'
import { ReferralsPage } from './pages/referrals/ReferralsPage'
import { NotificationsPage } from './pages/notifications/NotificationsPage'
import { ProfilePage } from './pages/profile/ProfilePage'
import { HierarchyPage } from './pages/hierarchy/HierarchyPage'
import { AdminWorkPage } from './pages/work/AdminWorkPage'
import { AdminChatPage } from './pages/chat/AdminChatPage'
import { DistrictMapPage } from './pages/games/DistrictMapPage'
import { AdminGamesPage } from './pages/games/AdminGamesPage'
import { EsevaiServicesPage } from './pages/esevai/EsevaiServicesPage'
import { EsevaiApplicationsPage } from './pages/esevai/EsevaiApplicationsPage'

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30000 } } })

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated)
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{ duration: 3000 }} />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard"     element={<DashboardPage />} />
            <Route path="users"         element={<UsersPage />} />
            <Route path="geo"           element={<GeoPage />} />
            <Route path="services"      element={<ServicesPage />} />
            <Route path="esevai/services"     element={<EsevaiServicesPage />} />
            <Route path="esevai/applications" element={<EsevaiApplicationsPage />} />
            <Route path="tickets"       element={<TicketsPage />} />
            <Route path="referrals"     element={<ReferralsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="settings"      element={<ReferralsPage />} />
            <Route path="profile"       element={<ProfilePage />} />
            <Route path="hierarchy"     element={<HierarchyPage />} />
            <Route path="work"          element={<AdminWorkPage />} />
            <Route path="games"         element={<AdminGamesPage />} />
            <Route path="games/cricket/:eventId/:seriesId/map/:villageId?" element={<DistrictMapPage />} />
            <Route path="events" element={<Navigate to="/games" replace />} />
            <Route path="chat"          element={<AdminChatPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}