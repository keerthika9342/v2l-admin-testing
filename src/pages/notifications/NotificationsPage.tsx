import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { notificationsApi } from '../../api/notifications'
import { Button } from '../../components/ui/Button'
import type { Notification } from '../../types'
import { Bell, CheckCheck } from 'lucide-react'

export const NotificationsPage: React.FC = () => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [unreadOnly, setUnreadOnly] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', unreadOnly],
    queryFn: () => notificationsApi.list(unreadOnly).then(r => r.data),
  })

  const markRead = useMutation({
    mutationFn: (id: number) => notificationsApi.markRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const markAll = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const notifications: Notification[] = data?.results ?? data ?? []

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">{t('notifications.title')}</h1>
        <div className="flex gap-3">
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input type="checkbox" checked={unreadOnly} onChange={e => setUnreadOnly(e.target.checked)} className="rounded" />
            {t('notifications.unread')}
          </label>
          <Button variant="secondary" size="sm" onClick={() => markAll.mutate()} loading={markAll.isPending}>
            <CheckCheck size={14} /> {t('notifications.markAllRead')}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <p className="text-gray-400">{t('common.loading')}</p>
      ) : notifications.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Bell size={40} className="mx-auto mb-3 opacity-40" />
          <p>{t('notifications.noNotifications')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => (
            <div key={n.id}
              className={`bg-white border rounded-xl p-4 flex items-start gap-3 transition-colors
                ${!n.is_read ? 'border-blue-200 bg-blue-50/30' : 'border-gray-200'}`}>
              <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${!n.is_read ? 'bg-blue-500' : 'bg-gray-300'}`} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800">{n.title}</p>
                <p className="text-sm text-gray-600 mt-0.5">{n.message}</p>
                {n.ticket_title && (
                  <p className="text-xs text-gray-400 mt-1">Ticket: {n.ticket_title}</p>
                )}
                <p className="text-xs text-gray-400 mt-1">{new Date(n.created_at).toLocaleString()}</p>
              </div>
              {!n.is_read && (
                <button onClick={() => markRead.mutate(n.id)}
                  className="text-xs text-blue-600 hover:underline flex-shrink-0">
                  {t('notifications.markRead')}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
