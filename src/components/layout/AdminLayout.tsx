import React, { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../../store/authStore'
import { authApi } from '../../api/auth'
import {
  LayoutDashboard, Users, MapPin, Briefcase, Ticket,
  GitBranch, Bell, Settings, LogOut, Menu, X, Globe,
  UserCircle, Network, Building2, MessageCircle, Trophy, FileStack,
} from 'lucide-react'
import { notificationsApi } from '../../api/notifications'
import { useQuery } from '@tanstack/react-query'

const navItems = [
  { key: 'dashboard',          icon: LayoutDashboard, path: '/dashboard' },
  { key: 'users',              icon: Users,           path: '/users' },
  { key: 'geo',                icon: MapPin,          path: '/geo' },
  { key: 'services',           icon: Briefcase,       path: '/services' },
  { key: 'esevai_services',    icon: FileStack,       path: '/esevai/services' },
  { key: 'esevai_applications', icon: FileStack,      path: '/esevai/applications' },
  { key: 'tickets',            icon: Ticket,          path: '/tickets' },
  { key: 'referrals',          icon: GitBranch,       path: '/referrals' },
  { key: 'work',               icon: Building2,       path: '/work' },
  { key: 'games',              icon: Trophy,          path: '/games' },
  { key: 'chat',               icon: MessageCircle,   path: '/chat' },
  { key: 'notifications',      icon: Bell,            path: '/notifications' },
  { key: 'navbar_permissions', icon: Settings,        path: '/settings' },
  { key: 'hierarchy',          icon: Network,         path: '/hierarchy' },
  { key: 'profile',            icon: UserCircle,      path: '/profile' },
]

export const AdminLayout: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { user, clearAuth } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()

  // Desktop sidebar collapse state.
  const [sidebarOpen, setSidebarOpen] = useState(true)

  // Mobile sidebar drawer state.
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const { data: unreadData } = useQuery({
    queryKey: ['unread-count'],
    queryFn: () => notificationsApi.unreadCount().then(r => r.data),
    refetchInterval: 30000,
  })

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setMobileSidebarOpen(false)
  }, [location.pathname])

  // Allow mobile users to close the drawer with the Escape key.
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileSidebarOpen(false)
      }
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [])

  const handleLogout = async () => {
    await authApi.logout().catch(() => {})
    clearAuth()
    navigate('/login')
  }

  const toggleLang = () => i18n.changeLanguage(i18n.language === 'en' ? 'ta' : 'en')

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Mobile backdrop */}
      {mobileSidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 flex w-60 flex-shrink-0 flex-col
          border-r border-gray-200 bg-white transition-all duration-200
          md:static md:z-auto md:translate-x-0
          ${mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
          ${sidebarOpen ? 'md:w-60' : 'md:w-16'}
        `}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-4 border-b border-gray-100">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
            V2L
          </div>

          <span
            className={`font-semibold text-gray-800 ${sidebarOpen ? 'md:inline' : 'md:hidden'}`}
          >
            Admin
          </span>

          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setMobileSidebarOpen(false)}
            className="ml-auto p-1 rounded hover:bg-gray-100 md:hidden"
          >
            <X size={20} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 overflow-y-auto overscroll-contain">
          {navItems.map(({ key, icon: Icon, path }) => (
            <NavLink
              key={key}
              to={path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-2.5 mx-2 rounded-lg text-sm transition-colors
                ${isActive ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-600 hover:bg-gray-100'}`
              }
            >
              <Icon size={18} className="flex-shrink-0" />

              <span
                className={`flex-1 whitespace-nowrap ${sidebarOpen ? 'md:inline' : 'md:hidden'}`}
              >
                {t(`nav.${key}`)}
              </span>

              {key === 'notifications' && unreadData?.unread_count > 0 && (
                <span className="bg-red-500 text-white text-xs rounded-full min-w-5 h-5 px-1 flex items-center justify-center flex-shrink-0">
                  {unreadData.unread_count}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 space-y-1">
          <button
            type="button"
            onClick={toggleLang}
            className="flex items-center gap-3 w-full px-2 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100"
          >
            <Globe size={18} className="flex-shrink-0" />
            <span className={`whitespace-nowrap ${sidebarOpen ? 'md:inline' : 'md:hidden'}`}>
              {i18n.language === 'en' ? 'தமிழ்' : 'English'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-2 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50"
          >
            <LogOut size={18} className="flex-shrink-0" />
            <span className={`whitespace-nowrap ${sidebarOpen ? 'md:inline' : 'md:hidden'}`}>
              {t('nav.logout')}
            </span>
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="min-w-0 flex-1 flex flex-col overflow-hidden">
        <header className="bg-white border-b border-gray-200 px-3 sm:px-4 py-3 flex items-center gap-2 sm:gap-4">
          {/* Mobile menu button */}
          <button
            type="button"
            aria-label="Open sidebar"
            onClick={() => setMobileSidebarOpen(true)}
            className="p-1 rounded hover:bg-gray-100 md:hidden"
          >
            <Menu size={20} />
          </button>

          {/* Desktop collapse button */}
          <button
            type="button"
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="hidden md:inline-flex p-1 rounded hover:bg-gray-100"
          >
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <div className="flex-1 min-w-0" />

          <div className="min-w-0 flex items-center justify-end text-sm text-gray-600">
            <span className="max-w-[120px] truncate font-medium sm:max-w-[220px]">
              {user?.full_name}
            </span>
            <span className="ml-2 flex-shrink-0 text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
              Admin
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
