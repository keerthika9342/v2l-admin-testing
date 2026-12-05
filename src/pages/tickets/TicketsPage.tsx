import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { ticketsApi } from '../../api/tickets'
import { Table } from '../../components/ui/Table'
import { Badge, statusBadgeVariant } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import type { Ticket } from '../../types'
import { Eye, XCircle } from 'lucide-react'

export const TicketsPage: React.FC = () => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('')
  const [scopeFilter, setScopeFilter] = useState('')
  const [rejectModal, setRejectModal] = useState<Ticket | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [detailModal, setDetailModal] = useState<Ticket | null>(null)

  const { data: detailData } = useQuery({
    queryKey: ['ticket-detail', detailModal?.id],
    queryFn: () => ticketsApi.detail(detailModal!.id).then(r => r.data as Ticket),
    enabled: !!detailModal,
  })
  const shownTicket = detailData ?? detailModal

  const { data, isLoading } = useQuery({
    queryKey: ['tickets', statusFilter, scopeFilter],
    queryFn: () => ticketsApi.list({
      ...(statusFilter && { status: statusFilter }),
      ...(scopeFilter && { raised_for: scopeFilter }),
    }).then(r => r.data),
  })

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => ticketsApi.reject(id, reason),
    onSuccess: () => { toast.success('Ticket rejected'); qc.invalidateQueries({ queryKey: ['tickets'] }); setRejectModal(null); setRejectReason('') },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Error'),
  })

  const statusOptions = [
    'pending_leader', 'pending_member', 'in_progress',
    'pending_approval', 'resolved', 'rejected', 'withdrawn'
  ].map(s => ({ value: s, label: t(`tickets.${s}`) }))

  const columns = [
    { key: 'title', header: 'Title' },
    { key: 'service_name', header: t('tickets.service') },
    { key: 'raiser_role', header: t('tickets.raiser'), render: (tk: Ticket) => (
      <Badge label={tk.raiser_role} variant={tk.raiser_role === 'beneficiary' ? 'purple' : tk.raiser_role === 'leader' ? 'blue' : 'gray'} />
    )},
    { key: 'raised_for', header: 'Type', render: (tk: Ticket) => (
      <Badge label={tk.raised_for === 'self' ? 'Self' : 'General'} variant={tk.raised_for === 'self' ? 'yellow' : 'gray'} />
    )},
    { key: 'raised_by_name', header: 'Raised By' },
    { key: 'area_name', header: 'Area' },
    { key: 'status', header: t('common.status'), render: (tk: Ticket) => (
      <div className="flex flex-col gap-1">
        <Badge label={t(`tickets.${tk.status}`)} variant={statusBadgeVariant(tk.status)} />
        {tk.is_overdue && <Badge label={t('tickets.overdue')} variant="red" />}
      </div>
    )},
    { key: 'actions', header: '', render: (tk: Ticket) => (
      <div className="flex gap-1">
        <button onClick={() => setDetailModal(tk)} className="p-1 text-gray-500 hover:text-blue-600"><Eye size={14} /></button>
        {['pending_member', 'in_progress'].includes(tk.status) && (
          <button onClick={() => { setRejectModal(tk); setRejectReason('') }} className="p-1 text-red-600 hover:text-red-800"><XCircle size={14} /></button>
        )}
      </div>
    )},
  ]

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">{t('tickets.title')}</h1>
      </div>
      <div className="flex gap-3 mb-4">
        <Select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          options={statusOptions} placeholder="All Statuses" className="max-w-xs" />
        <Select value={scopeFilter} onChange={e => setScopeFilter(e.target.value)}
          options={[{ value: 'general', label: 'General' }, { value: 'self', label: 'Self' }]}
          placeholder="All Types" className="max-w-xs" />
      </div>
      <Table columns={columns} data={data?.results ?? []} loading={isLoading} />

      {/* Reject modal */}
      <Modal open={!!rejectModal} onClose={() => setRejectModal(null)} title={t('tickets.reject')}>
        <div className="space-y-4">
          <p className="text-sm text-gray-600">Rejecting: <strong>{rejectModal?.title}</strong></p>
          <Input label={t('common.reason')} value={rejectReason} onChange={e => setRejectReason(e.target.value)} placeholder="Minimum 10 characters..." />
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setRejectModal(null)}>{t('common.cancel')}</Button>
            <Button variant="danger" loading={rejectMutation.isPending}
              onClick={() => rejectModal && rejectMutation.mutate({ id: rejectModal.id, reason: rejectReason })}>
              {t('tickets.reject')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Detail modal */}
      <Modal open={!!detailModal} onClose={() => setDetailModal(null)} title="Ticket Detail" size="lg">
        {shownTicket && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><span className="text-gray-500">Title</span><p className="font-medium">{shownTicket.title}</p></div>
              <div><span className="text-gray-500">Status</span><p><Badge label={t(`tickets.${shownTicket.status}`)} variant={statusBadgeVariant(shownTicket.status)} /></p></div>
              <div><span className="text-gray-500">Service</span><p>{shownTicket.service_name}</p></div>
              <div><span className="text-gray-500">Type</span><p><Badge label={shownTicket.raised_for === 'self' ? 'Self' : 'General'} variant={shownTicket.raised_for === 'self' ? 'yellow' : 'gray'} /></p></div>
              <div><span className="text-gray-500">Area</span><p>{shownTicket.area_name}</p></div>
              <div><span className="text-gray-500">Raised By</span><p>{shownTicket.raised_by_name} ({shownTicket.raiser_role})</p></div>
              <div><span className="text-gray-500">Assigned To</span><p>{shownTicket.assigned_member_name || '—'}</p></div>
              {shownTicket.sla_deadline && <div><span className="text-gray-500">SLA Deadline</span><p>{new Date(shownTicket.sla_deadline).toLocaleDateString()}</p></div>}
              {shownTicket.rating !== null && <div><span className="text-gray-500">Rating</span><p>{shownTicket.rating > 0 ? '+' : ''}{shownTicket.rating} — {shownTicket.rating_comment}</p></div>}
            </div>
            <div><span className="text-gray-500">Description</span><p className="mt-1 text-gray-700">{shownTicket.description}</p></div>
            {shownTicket.rejection_reason && <div className="bg-red-50 p-3 rounded-lg"><span className="text-red-700 font-medium">Rejection reason: </span>{shownTicket.rejection_reason}</div>}
            {shownTicket.resolution_note && (
              <div className="bg-blue-50 p-3 rounded-lg"><span className="text-blue-700 font-medium">Resolution note: </span>{shownTicket.resolution_note}</div>
            )}
            {(shownTicket.proof_url || shownTicket.resolution_proof_url) && (
              <div>
                <span className="text-gray-500">{shownTicket.raised_for === 'general' ? 'Before & After' : 'Photos'}</span>
                <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {shownTicket.proof_url && (
                    <div className="overflow-hidden rounded-lg border border-gray-200">
                      <p className="bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-500">
                        {shownTicket.raised_for === 'general' ? 'Before' : 'Proof'}
                      </p>
                      <img src={shownTicket.proof_url} alt="Before" className="max-h-56 w-full object-contain" />
                    </div>
                  )}
                  {shownTicket.resolution_proof_url && (
                    <div className="overflow-hidden rounded-lg border border-green-200">
                      <p className="bg-green-100 px-2 py-1 text-xs font-semibold text-green-700">
                        {shownTicket.raised_for === 'general' ? 'After' : 'Resolution Proof'}
                      </p>
                      <img src={shownTicket.resolution_proof_url} alt="After" className="max-h-56 w-full object-contain" />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}