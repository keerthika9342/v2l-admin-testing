import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { referralsApi } from '../../api/referrals'
import { Table } from '../../components/ui/Table'
import { Badge, statusBadgeVariant } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import type { ReferralRequest, NavbarPermission } from '../../types'
import { CheckCircle, XCircle, GitBranch, Settings } from 'lucide-react'

type Tab = 'requests' | 'tree' | 'navbar'

export const ReferralsPage: React.FC = () => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('requests')
  const [approveModal, setApproveModal] = useState<ReferralRequest | null>(null)
  const [rejectModal, setRejectModal] = useState<ReferralRequest | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [intendedRole, setIntendedRole] = useState('')
  const [treeUserId, setTreeUserId] = useState('')
  const [navModal, setNavModal] = useState<NavbarPermission | null>(null)
  const [navForm, setNavForm] = useState<Partial<NavbarPermission>>({})

  const requests = useQuery({
    queryKey: ['referral-requests'],
    queryFn: () => referralsApi.getRequests().then(r => r.data),
  })

  const tree = useQuery({
    queryKey: ['referral-tree', treeUserId],
    queryFn: () => referralsApi.getTree(treeUserId ? +treeUserId : undefined).then(r => r.data),
    enabled: tab === 'tree',
  })

  const navbar = useQuery({
    queryKey: ['navbar-permissions'],
    queryFn: () => referralsApi.getNavbarPermissions().then(r => r.data),
    enabled: tab === 'navbar',
  })

  const approveMutation = useMutation({
    mutationFn: ({ id, role }: { id: number; role: string }) =>
      referralsApi.approveRequest(id, role),
    onSuccess: () => {
      toast.success('User approved and account created')
      qc.invalidateQueries({ queryKey: ['referral-requests'] })
      setApproveModal(null)
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Error'),
  })

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      referralsApi.rejectRequest(id, reason),
    onSuccess: () => {
      toast.success('Request rejected')
      qc.invalidateQueries({ queryKey: ['referral-requests'] })
      setRejectModal(null)
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Error'),
  })

  const navMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: object }) =>
      referralsApi.updateNavbarPermission(id, data),
    onSuccess: () => {
      toast.success('Permission updated')
      qc.invalidateQueries({ queryKey: ['navbar-permissions'] })
      setNavModal(null)
    },
    onError: () => toast.error('Error'),
  })

  const reqColumns = [
    { key: 'full_name', header: t('common.name') },
    { key: 'email', header: 'Email' },
    { key: 'mobile', header: t('users.mobile') },
    { key: 'referrer_name', header: 'Referred By' },
    { key: 'area_name', header: t('users.area') },
    { key: 'status', header: t('common.status'), render: (r: ReferralRequest) => (
      <Badge label={r.status} variant={statusBadgeVariant(r.status)} />
    )},
    { key: 'actions', header: '', render: (r: ReferralRequest) => r.status === 'pending' ? (
      <div className="flex gap-1">
        <button onClick={() => { setApproveModal(r); setIntendedRole('') }} className="p-1 text-green-600 hover:text-green-800"><CheckCircle size={16} /></button>
        <button onClick={() => { setRejectModal(r); setRejectReason('') }} className="p-1 text-red-600 hover:text-red-800"><XCircle size={16} /></button>
      </div>
    ) : null},
  ]

  const navColumns = [
    { key: 'role', header: 'Role', render: (n: NavbarPermission) => <Badge label={n.role} variant="blue" /> },
    { key: 'tab_label', header: 'Tab' },
    { key: 'can_view', header: 'View', render: (n: NavbarPermission) => <Badge label={n.can_view ? '✓' : '✗'} variant={n.can_view ? 'green' : 'red'} /> },
    { key: 'can_create', header: 'Create', render: (n: NavbarPermission) => <Badge label={n.can_create ? '✓' : '✗'} variant={n.can_create ? 'green' : 'red'} /> },
    { key: 'can_edit', header: 'Edit', render: (n: NavbarPermission) => <Badge label={n.can_edit ? '✓' : '✗'} variant={n.can_edit ? 'green' : 'red'} /> },
    { key: 'can_delete', header: 'Delete', render: (n: NavbarPermission) => <Badge label={n.can_delete ? '✓' : '✗'} variant={n.can_delete ? 'green' : 'red'} /> },
    { key: 'actions', header: '', render: (n: NavbarPermission) => (
      <button onClick={() => { setNavModal(n); setNavForm(n) }} className="text-xs text-blue-600 hover:underline">Edit</button>
    )},
  ]

  const renderTree = (node: any, depth = 0): React.ReactNode => (
    <div key={node.id} style={{ marginLeft: depth * 20 }} className="border-l-2 border-gray-200 pl-3 py-1">
      <div className="flex items-center gap-2">
        <Badge label={node.role} variant={node.role === 'leader' ? 'blue' : node.role === 'member' ? 'purple' : 'gray'} />
        <span className="text-sm font-medium text-gray-800">{node.full_name}</span>
        <span className="text-xs text-gray-400">{node.referral_code}</span>
        {!node.is_active && <Badge label="Inactive" variant="red" />}
        <span className="text-xs text-gray-400">⭐ {node.star_count}</span>
      </div>
      {node.children?.map((child: any) => renderTree(child, depth + 1))}
    </div>
  )

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">{t('referrals.title')}</h1>
      </div>

      <div className="flex gap-1 mb-4 bg-gray-100 p-1 rounded-lg w-fit">
        {[
          { key: 'requests', icon: <CheckCircle size={14} />, label: t('referrals.pendingRequests') },
          { key: 'tree', icon: <GitBranch size={14} />, label: t('referrals.tree') },
          { key: 'navbar', icon: <Settings size={14} />, label: t('referrals.navbarPermissions') },
        ].map(tb => (
          <button key={tb.key} onClick={() => setTab(tb.key as Tab)}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-colors
              ${tab === tb.key ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
            {tb.icon}{tb.label}
          </button>
        ))}
      </div>

      {tab === 'requests' && (
        <Table columns={reqColumns} data={requests.data?.results ?? requests.data ?? []} loading={requests.isLoading} />
      )}

      {tab === 'tree' && (
        <div>
          <div className="flex gap-3 mb-4">
            <Input placeholder="User ID (leave blank for full tree)" value={treeUserId}
              onChange={e => setTreeUserId(e.target.value)} className="max-w-xs" />
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            {tree.isLoading ? <p className="text-gray-400">Loading...</p> :
              tree.data ? renderTree(tree.data) : <p className="text-gray-400">Enter a user ID or leave blank</p>}
          </div>
        </div>
      )}

      {tab === 'navbar' && (
        <Table columns={navColumns} data={navbar.data?.results ?? navbar.data ?? []} loading={navbar.isLoading} />
      )}

      {/* Approve modal */}
      <Modal open={!!approveModal} onClose={() => setApproveModal(null)} title={t('referrals.approve')}>
        <div className="space-y-4">
          <p className="text-sm text-gray-600">Approving: <strong>{approveModal?.full_name}</strong></p>
          <Select label={t('referrals.assignRole')} value={intendedRole} onChange={e => setIntendedRole(e.target.value)}
            options={[{ value: 'leader', label: t('users.leader') }, { value: 'member', label: t('users.member') }, { value: 'beneficiary', label: t('users.beneficiary') }]}
            placeholder="Select role" />
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setApproveModal(null)}>{t('common.cancel')}</Button>
            <Button loading={approveMutation.isPending}
              onClick={() => approveModal && approveMutation.mutate({ id: approveModal.id, role: intendedRole })}>
              {t('referrals.approve')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reject modal */}
      <Modal open={!!rejectModal} onClose={() => setRejectModal(null)} title={t('referrals.reject')}>
        <div className="space-y-4">
          <p className="text-sm text-gray-600">Rejecting: <strong>{rejectModal?.full_name}</strong></p>
          <Input label={t('common.reason')} value={rejectReason} onChange={e => setRejectReason(e.target.value)} />
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setRejectModal(null)}>{t('common.cancel')}</Button>
            <Button variant="danger" loading={rejectMutation.isPending}
              onClick={() => rejectModal && rejectMutation.mutate({ id: rejectModal.id, reason: rejectReason })}>
              {t('referrals.reject')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Navbar permission edit modal */}
      <Modal open={!!navModal} onClose={() => setNavModal(null)} title="Edit Permission">
        <div className="space-y-3">
          <p className="text-sm font-medium text-gray-700">{navModal?.role} — {navModal?.tab_label}</p>
          {(['can_view', 'can_create', 'can_edit', 'can_delete'] as const).map(perm => (
            <label key={perm} className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={!!navForm[perm]}
                onChange={e => setNavForm(p => ({ ...p, [perm]: e.target.checked }))}
                className="w-4 h-4 rounded" />
              <span className="text-sm capitalize">{perm.replace('can_', '')}</span>
            </label>
          ))}
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setNavModal(null)}>{t('common.cancel')}</Button>
            <Button loading={navMutation.isPending}
              onClick={() => navModal && navMutation.mutate({ id: navModal.id, data: navForm })}>
              {t('common.save')}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}