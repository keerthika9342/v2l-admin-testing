import React from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { authApi } from '../../api/auth'
import { ticketsApi } from '../../api/tickets'
import { hierarchyApi } from '../../api/hierarchy'
import { esevaiApi } from '../../api/esevai'
import { Users, Ticket, CheckCircle, Clock, TrendingUp, Bell, GitBranch, Shield, FileStack } from 'lucide-react'

const StatCard: React.FC<{
  title: string
  value: number | string
  icon: React.ReactNode
  color: string
  sub?: string
}> = ({ title, value, icon, color, sub }) => (
  <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4">
    <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
      {icon}
    </div>
    <div>
      <p className="text-sm text-gray-500">{title}</p>
      <p className="text-2xl font-bold text-gray-800">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  </div>
)

export const DashboardPage: React.FC = () => {
  const { t } = useTranslation()

  const { data: usersData } = useQuery({
    queryKey: ['users-count'],
    queryFn: () => authApi.getUsers().then(r => r.data),
  })

  const { data: ticketsData } = useQuery({
    queryKey: ['tickets-count'],
    queryFn: () => ticketsApi.list().then(r => r.data),
  })

  const { data: levelsData } = useQuery({
    queryKey: ['leader-levels-dash'],
    queryFn: () => hierarchyApi.getLevels().then(r => r.data),
  })

  const { data: promotionsData } = useQuery({
    queryKey: ['promotions-dash'],
    queryFn: () => hierarchyApi.getPromotions().then(r => r.data),
  })

  const { data: esevaiStats } = useQuery({
    queryKey: ['esevai-stats-dash'],
    queryFn: () => esevaiApi.getStats().then(r => r.data),
  })

  const totalUsers = usersData?.count ?? 0
  const tickets: any[] = ticketsData?.results ?? []
  const totalTickets = ticketsData?.count ?? 0
  const resolved = tickets.filter(t => t.status === 'resolved').length
  const inProgress = tickets.filter(t => t.status === 'in_progress').length
  const pending = tickets.filter(t => t.status === 'pending_member').length
  const overdue = tickets.filter(t => t.is_overdue).length

  const levels: any[] = levelsData?.results ?? levelsData ?? []
  const totalLeaders = levels.reduce((a, l) => a + (l.leader_count ?? 0), 0)
  const pendingPromotions = (promotionsData?.results ?? promotionsData ?? [])
    .filter((p: any) => p.status === 'pending').length

  return (
    <div>
      <h1 className="text-xl font-bold text-gray-800 mb-6">{t('nav.dashboard')}</h1>

      {/* Primary stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Total Users" value={totalUsers}
          icon={<Users size={22} className="text-blue-600" />} color="bg-blue-50" />
        <StatCard title="Total Tickets" value={totalTickets}
          icon={<Ticket size={22} className="text-purple-600" />} color="bg-purple-50" />
        <StatCard title="Resolved" value={resolved}
          icon={<CheckCircle size={22} className="text-green-600" />} color="bg-green-50" />
        <StatCard title="In Progress" value={inProgress}
          icon={<Clock size={22} className="text-yellow-600" />} color="bg-yellow-50" />
      </div>

      {/* Secondary stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard title="Awaiting Member" value={pending}
          icon={<Clock size={22} className="text-orange-600" />} color="bg-orange-50" />
        <StatCard title="Overdue" value={overdue}
          icon={<Ticket size={22} className="text-red-600" />} color="bg-red-50"
          sub={overdue > 0 ? 'Needs attention' : 'All on time'} />
        <StatCard title="Active Leaders" value={totalLeaders}
          icon={<GitBranch size={22} className="text-indigo-600" />} color="bg-indigo-50" />
        <StatCard title="Pending Promotions" value={pendingPromotions}
          icon={<TrendingUp size={22} className="text-amber-600" />} color="bg-amber-50"
          sub={pendingPromotions > 0 ? 'Awaiting approval' : 'None pending'} />
      </div>

      {/* E-Sevai stats */}
      {esevaiStats && (
        <>
          <div className="flex items-center gap-2 mb-3">
            <FileStack size={18} className="text-blue-600" />
            <h2 className="font-semibold text-gray-800">E-Sevai</h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <StatCard title="Total Services" value={esevaiStats.total_services}
              icon={<FileStack size={22} className="text-blue-600" />} color="bg-blue-50"
              sub={`${esevaiStats.active_services} active`} />
            <StatCard title="Total Applications" value={esevaiStats.total_applications}
              icon={<Ticket size={22} className="text-purple-600" />} color="bg-purple-50" />
            <StatCard title="Pending / Under Review" value={esevaiStats.pending_applications + esevaiStats.under_review_applications}
              icon={<Clock size={22} className="text-yellow-600" />} color="bg-yellow-50" />
            <StatCard title="Documents Required" value={esevaiStats.documents_required}
              icon={<TrendingUp size={22} className="text-orange-600" />} color="bg-orange-50" />
            <StatCard title="Approved" value={esevaiStats.approved_applications}
              icon={<CheckCircle size={22} className="text-green-600" />} color="bg-green-50" />
            <StatCard title="Rejected" value={esevaiStats.rejected_applications}
              icon={<Ticket size={22} className="text-red-600" />} color="bg-red-50" />
            <StatCard title="Completed" value={esevaiStats.completed_applications}
              icon={<CheckCircle size={22} className="text-green-600" />} color="bg-green-50" />
            <StatCard title="Payments to Verify" value={esevaiStats.payment_under_verification}
              icon={<Clock size={22} className="text-amber-600" />} color="bg-amber-50" />
          </div>
        </>
      )}

      {/* Hierarchy overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Shield size={18} className="text-indigo-600" />
            <h2 className="font-semibold text-gray-800">Leader Hierarchy</h2>
          </div>
          {levels.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">
              No leader levels configured yet.
              Go to <strong>Role & Permissions</strong> to set up hierarchy.
            </p>
          ) : (
            <div className="space-y-2">
              {levels.map((level: any) => (
                <div key={level.id}
                  className="flex items-center justify-between p-3 rounded-xl"
                  style={{ backgroundColor: level.color + '15' }}>
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold"
                      style={{ backgroundColor: level.color }}>
                      {level.short_name?.slice(0, 2).toUpperCase()}
                    </div>
                    <span className="text-sm font-medium text-gray-800">{level.name}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-gray-500">
                    <span>{level.leader_count} leaders</span>
                    <span className="text-gray-300">·</span>
                    <span>threshold: {level.member_threshold}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent ticket activity */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Bell size={18} className="text-blue-600" />
            <h2 className="font-semibold text-gray-800">Recent Tickets</h2>
          </div>
          {tickets.slice(0, 6).length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">No tickets yet.</p>
          ) : (
            <div className="space-y-2">
              {tickets.slice(0, 6).map((tk: any) => (
                <div key={tk.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-800 truncate">{tk.title}</p>
                    <p className="text-xs text-gray-400">{tk.service_name} · {tk.area_name}</p>
                  </div>
                  <div className="ml-3 flex-shrink-0">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium
                      ${tk.status === 'resolved' ? 'bg-green-100 text-green-700' :
                        tk.status === 'in_progress' ? 'bg-purple-100 text-purple-700' :
                        tk.status === 'pending_member' ? 'bg-blue-100 text-blue-700' :
                        tk.is_overdue ? 'bg-red-100 text-red-700' :
                        'bg-gray-100 text-gray-600'}`}>
                      {tk.is_overdue ? 'Overdue' : tk.status.replace('_', ' ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}