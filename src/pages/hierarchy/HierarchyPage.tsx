import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { hierarchyApi } from '../../api/hierarchy'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Modal } from '../../components/ui/Modal'
import { Badge } from '../../components/ui/Badge'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import {
  Plus, Edit2, Trash2, ChevronRight, Shield,
  GitBranch, Users, CheckCircle, XCircle, RefreshCw
} from 'lucide-react'

const MODULES = [
  { key: 'tickets', label: 'Tickets' },
  { key: 'members', label: 'Members' },
  { key: 'referrals', label: 'Referrals' },
  { key: 'services', label: 'Services' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'profile', label: 'Profile' },
  { key: 'promotions', label: 'Promotions' },
  { key: 'reports', label: 'Reports' },
]

const PERM_KEYS = [
  { key: 'can_view', label: 'View' },
  { key: 'can_create', label: 'Create' },
  { key: 'can_edit', label: 'Edit' },
  { key: 'can_delete', label: 'Delete' },
  { key: 'can_reject', label: 'Reject' },
  { key: 'can_approve', label: 'Approve' },
]

type Tab = 'levels' | 'permissions' | 'approvalchain' | 'promotions'

export const HierarchyPage: React.FC = () => {
  const qc = useQueryClient()
  const [activeTab, setActiveTab] = useState<Tab>('levels')
  const [selectedLevel, setSelectedLevel] = useState<any>(null)
  const [levelModal, setLevelModal] = useState<'create' | 'edit' | null>(null)
  const [levelForm, setLevelForm] = useState<Record<string, any>>({})
  const [rejectModal, setRejectModal] = useState<any>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null)

  // Permission state: { [module]: { can_view, can_create, ... } }
  const [permState, setPermState] = useState<Record<string, Record<string, boolean>>>({})
  const [permDirty, setPermDirty] = useState(false)

  const { data: levelsData, isLoading: levelsLoading } = useQuery({
    queryKey: ['leader-levels'],
    queryFn: () => hierarchyApi.getLevels().then(r => r.data),
  })

  const { data: chainData } = useQuery({
    queryKey: ['approval-chain'],
    queryFn: () => hierarchyApi.getApprovalChain().then(r => r.data),
    enabled: activeTab === 'approvalchain',
  })

  const { data: promotionsData } = useQuery({
    queryKey: ['promotions'],
    queryFn: () => hierarchyApi.getPromotions().then(r => r.data),
    enabled: activeTab === 'promotions',
  })

  const levels: any[] = levelsData?.results ?? levelsData ?? []
  const promotions: any[] = promotionsData?.results ?? promotionsData ?? []

  const createMutation = useMutation({
    mutationFn: (data: object) => hierarchyApi.createLevel(data),
    onSuccess: () => { toast.success('Level created'); qc.invalidateQueries({ queryKey: ['leader-levels'] }); setLevelModal(null) },
    onError: (e: any) => toast.error(JSON.stringify(e.response?.data)),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: object }) => hierarchyApi.updateLevel(id, data),
    onSuccess: () => { toast.success('Level updated'); qc.invalidateQueries({ queryKey: ['leader-levels'] }); setLevelModal(null) },
    onError: (e: any) => toast.error(JSON.stringify(e.response?.data)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => hierarchyApi.deleteLevel(id),
    onSuccess: () => { toast.success('Level deleted'); qc.invalidateQueries({ queryKey: ['leader-levels'] }); setConfirmDelete(null) },
    onError: () => toast.error('Cannot delete — has leaders assigned'),
  })

  const savePermMutation = useMutation({
    mutationFn: ({ levelId, perms }: { levelId: number; perms: object[] }) =>
      hierarchyApi.updatePermissions(levelId, perms),
    onSuccess: () => {
      toast.success('Permissions saved')
      qc.invalidateQueries({ queryKey: ['leader-levels'] })
      setPermDirty(false)
    },
    onError: () => toast.error('Failed to save permissions'),
  })

  const approveMutation = useMutation({
    mutationFn: (id: number) => hierarchyApi.approvePromotion(id),
    onSuccess: () => { toast.success('Promotion approved'); qc.invalidateQueries({ queryKey: ['promotions'] }) },
    onError: (e: any) => toast.error(e.response?.data?.detail),
  })

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      hierarchyApi.rejectPromotion(id, reason),
    onSuccess: () => { toast.success('Rejected'); qc.invalidateQueries({ queryKey: ['promotions'] }); setRejectModal(null) },
    onError: (e: any) => toast.error(e.response?.data?.detail),
  })

  const openPermissions = (level: any) => {
    setSelectedLevel(level)
    // Init permission state from existing permissions
    const state: Record<string, Record<string, boolean>> = {}
    MODULES.forEach(m => {
      const existing = level.permissions?.find((p: any) => p.module === m.key)
      state[m.key] = {
        can_view: existing?.can_view ?? true,
        can_create: existing?.can_create ?? false,
        can_edit: existing?.can_edit ?? false,
        can_delete: existing?.can_delete ?? false,
        can_reject: existing?.can_reject ?? false,
        can_approve: existing?.can_approve ?? false,
      }
    })
    setPermState(state)
    setPermDirty(false)
    setActiveTab('permissions')
  }

  const togglePerm = (module: string, permKey: string) => {
    setPermState(prev => ({
      ...prev,
      [module]: { ...prev[module], [permKey]: !prev[module][permKey] }
    }))
    setPermDirty(true)
  }

  const savePermissions = () => {
    if (!selectedLevel) return
    const perms = MODULES.map(m => ({ module: m.key, ...permState[m.key] }))
    savePermMutation.mutate({ levelId: selectedLevel.id, perms })
  }

  const permCount = (level: any) =>
    level.permissions?.reduce((acc: number, p: any) =>
      acc + [p.can_view, p.can_create, p.can_edit, p.can_delete, p.can_reject, p.can_approve]
        .filter(Boolean).length, 0) ?? 0

  const totalPerms = MODULES.length * PERM_KEYS.length

  const lf = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setLevelForm(p => ({ ...p, [k]: e.target.value }))

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'levels', label: 'Leader Levels', icon: <Shield size={14} /> },
    { key: 'approvalchain', label: 'Approval Chain', icon: <GitBranch size={14} /> },
    { key: 'promotions', label: `Promotions${promotions.filter(p => p.status === 'pending').length > 0 ? ` (${promotions.filter(p => p.status === 'pending').length})` : ''}`, icon: <Users size={14} /> },
    ...(selectedLevel ? [{ key: 'permissions' as Tab, label: `Permissions: ${selectedLevel.name}`, icon: <Shield size={14} /> }] : []),
  ]

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-800">Role & Permissions</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {levels.length} levels · {levels.reduce((a, l) => a + permCount(l), 0)} permissions
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => qc.invalidateQueries({ queryKey: ['leader-levels'] })}>
            <RefreshCw size={14} /> Refresh
          </Button>
          {activeTab === 'permissions' && permDirty && (
            <Button size="sm" loading={savePermMutation.isPending} onClick={savePermissions}
              className="bg-indigo-600 hover:bg-indigo-700 text-white">
              Save Changes
            </Button>
          )}
          {activeTab === 'levels' && (
            <Button size="sm" onClick={() => { setLevelForm({}); setLevelModal('create') }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white">
              <Plus size={14} /> Add Level
            </Button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete level"
        message={confirmDelete ? `Are you sure you want to delete "${confirmDelete.name}"? This action cannot be undone.` : 'Are you sure you want to delete this level?'}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return
          deleteMutation.mutate(confirmDelete.id)
        }}
        loading={deleteMutation.isPending}
      />

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 p-1 rounded-lg w-fit flex-wrap">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors
              ${activeTab === t.key ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      {/* ── LEVELS TAB ─────────────────────────────────────────── */}
      {activeTab === 'levels' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
          {levelsLoading && <p className="text-gray-400 col-span-3">Loading...</p>}
          {levels.map(level => (
            <div key={level.id}
              className="bg-white border border-gray-200 rounded-xl p-5 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm flex-shrink-0"
                    style={{ backgroundColor: level.color }}>
                    {level.short_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-gray-800">{level.name}</p>
                    <p className="text-xs text-gray-400">Level {level.level_order}</p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => { setLevelForm(level); setLevelModal('edit') }}
                    className="p-1.5 text-gray-400 hover:text-blue-600 rounded-lg hover:bg-blue-50">
                    <Edit2 size={14} />
                  </button>
                  <button onClick={() => setConfirmDelete({ id: level.id, name: level.name })}
                    className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-sm mb-4">
                <div className="bg-gray-50 rounded-lg p-2">
                  <p className="text-xs text-gray-400">Threshold</p>
                  <p className="font-semibold text-gray-800">{level.member_threshold} members</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-2">
                  <p className="text-xs text-gray-400">Leaders</p>
                  <p className="font-semibold text-gray-800">{level.leader_count}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-2 col-span-2">
                  <p className="text-xs text-gray-400">Reports to</p>
                  <p className="font-semibold text-gray-800">
                    {level.parent_level_name || 'Admin'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-2 bg-gray-200 rounded-full flex-1 w-24">
                    <div className="h-2 bg-indigo-500 rounded-full"
                      style={{ width: `${Math.min(100, (permCount(level) / totalPerms) * 100)}%` }} />
                  </div>
                  <span className="text-xs text-gray-500">{permCount(level)}/{totalPerms}</span>
                </div>
                <Button size="sm" variant="secondary" onClick={() => openPermissions(level)}>
                  <Shield size={12} /> Permissions
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── PERMISSIONS TAB ────────────────────────────────────── */}
      {activeTab === 'permissions' && selectedLevel && (
        <div>
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold"
              style={{ backgroundColor: selectedLevel.color }}>
              {selectedLevel.short_name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="font-semibold text-gray-800">Permissions for {selectedLevel.name}</p>
              <p className="text-xs text-gray-400">
                {Object.values(permState).reduce((a, p) => a + Object.values(p).filter(Boolean).length, 0)}/{totalPerms} selected
              </p>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            {/* Header */}
            <div className="grid bg-gray-50 border-b border-gray-200 px-4 py-2"
              style={{ gridTemplateColumns: '200px repeat(6, 1fr)' }}>
              <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Module</p>
              {PERM_KEYS.map(pk => (
                <p key={pk.key} className="text-xs font-semibold text-gray-600 uppercase tracking-wide text-center">
                  {pk.label}
                </p>
              ))}
            </div>

            {MODULES.map((mod, idx) => {
              const modulePerms = permState[mod.key] ?? {}
              const checkedCount = Object.values(modulePerms).filter(Boolean).length
              const allChecked = checkedCount === PERM_KEYS.length

              return (
                <div key={mod.key}
                  className={`grid px-4 py-3 border-b border-gray-100 items-center hover:bg-gray-50
                    ${idx % 2 === 0 ? '' : 'bg-gray-50/30'}`}
                  style={{ gridTemplateColumns: '200px repeat(6, 1fr)' }}>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-800">{mod.label}</span>
                    {checkedCount > 0 && (
                      <span className="text-xs px-1.5 py-0.5 rounded-full font-medium"
                        style={{
                          backgroundColor: allChecked ? '#ede9fe' : '#fef3c7',
                          color: allChecked ? '#7c3aed' : '#92400e'
                        }}>
                        {checkedCount}/{PERM_KEYS.length}
                      </span>
                    )}
                  </div>
                  {PERM_KEYS.map(pk => (
                    <div key={pk.key} className="flex justify-center">
                      <button onClick={() => togglePerm(mod.key, pk.key)}
                        className={`w-6 h-6 rounded flex items-center justify-center border-2 transition-all
                          ${modulePerms[pk.key]
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-gray-300 hover:border-indigo-400'}`}>
                        {modulePerms[pk.key] && (
                          <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
                            <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2"
                              strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )
            })}
          </div>

          {permDirty && (
            <div className="mt-4 flex justify-end">
              <Button loading={savePermMutation.isPending} onClick={savePermissions}
                className="bg-indigo-600 hover:bg-indigo-700 text-white">
                Save Changes
              </Button>
            </div>
          )}
        </div>
      )}

      {/* ── APPROVAL CHAIN TAB ─────────────────────────────────── */}
      {activeTab === 'approvalchain' && (
        <div className="space-y-3">
          {(chainData ?? []).map((item: any) => (
            <div key={item.level_id}
              className="bg-white border border-gray-200 rounded-xl p-4 flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2 flex-shrink-0">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold"
                  style={{ backgroundColor: item.color }}>
                  {item.level_name.slice(0, 2).toUpperCase()}
                </div>
                <span className="font-medium text-gray-800 text-sm">{item.level_name}</span>
              </div>
              {item.approver_chain.map((approver: any, i: number) => (
                <React.Fragment key={i}>
                  <ChevronRight size={16} className="text-gray-400 flex-shrink-0" />
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold"
                      style={{ backgroundColor: approver.color || '#16a34a' }}>
                      {approver.name.slice(0, 2).toUpperCase()}
                    </div>
                    <span className={`text-sm font-medium ${approver.id === null ? 'text-green-700' : 'text-gray-700'}`}>
                      {approver.name}
                    </span>
                  </div>
                </React.Fragment>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* ── PROMOTIONS TAB ─────────────────────────────────────── */}
      {activeTab === 'promotions' && (
        <div className="space-y-3">
          {promotions.length === 0 && (
            <p className="text-center text-gray-400 py-12">No promotion requests</p>
          )}
          {promotions.map((p: any) => (
            <div key={p.id} className="bg-white border border-gray-200 rounded-xl p-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-medium text-gray-800">
                      Promote <strong>{p.nominee_name}</strong> → {p.target_level_name}
                    </p>
                    <Badge
                      label={p.status}
                      variant={p.status === 'pending' ? 'yellow' : p.status === 'approved' ? 'green' : 'red'}
                    />
                  </div>
                  <p className="text-sm text-gray-500">
                    Requested by: {p.requesting_leader_name} · ⭐ {p.nominee_stars} stars
                  </p>
                  {p.suggested_nominee_name && p.suggested_nominee_name !== p.nominee_name && (
                    <p className="text-xs text-amber-600 mt-0.5">
                      💡 System suggested: {p.suggested_nominee_name}
                    </p>
                  )}
                  {p.members_to_transfer_detail?.length > 0 && (
                    <p className="text-xs text-gray-400 mt-1">
                      Members to transfer: {p.members_to_transfer_detail.map((m: any) => m.full_name).join(', ')}
                    </p>
                  )}
                  {p.rejection_reason && (
                    <p className="text-xs text-red-500 mt-1">Reason: {p.rejection_reason}</p>
                  )}
                  <p className="text-xs text-gray-400 mt-1">
                    {new Date(p.created_at).toLocaleString()}
                  </p>
                </div>
                {p.status === 'pending' && (
                  <div className="flex gap-2">
                    <Button size="sm" loading={approveMutation.isPending}
                      onClick={() => approveMutation.mutate(p.id)}
                      className="bg-green-600 hover:bg-green-700 text-white">
                      <CheckCircle size={14} /> Approve
                    </Button>
                    <Button size="sm" variant="danger"
                      onClick={() => { setRejectModal(p); setRejectReason('') }}>
                      <XCircle size={14} /> Reject
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Level Create/Edit Modal ─────────────────────────────── */}
      <Modal open={!!levelModal} onClose={() => setLevelModal(null)}
        title={levelModal === 'create' ? 'Add Leader Level' : 'Edit Leader Level'}>
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Level Name" value={levelForm.name ?? ''} onChange={lf('name')}
              placeholder="e.g. Street Leader" />
            <Input label="Short Name" value={levelForm.short_name ?? ''} onChange={lf('short_name')}
              placeholder="e.g. Street" />
            <Input label="Level Order" type="number" value={levelForm.level_order ?? ''} onChange={lf('level_order')}
              placeholder="1 = lowest" />
            <Input label="Member Threshold" type="number" value={levelForm.member_threshold ?? ''} onChange={lf('member_threshold')}
              placeholder="e.g. 7" />
            <Select label="Reports To (Parent Level)" value={levelForm.parent_level ?? ''}
              onChange={lf('parent_level')}
              options={levels.filter(l => l.id !== levelForm.id).map(l => ({ value: l.id, label: l.name }))}
              placeholder="None (reports to Admin)" />
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Badge Color</label>
              <input type="color" value={levelForm.color ?? '#6366f1'}
                onChange={e => setLevelForm(p => ({ ...p, color: e.target.value }))}
                className="w-full h-10 rounded-lg border border-gray-300 cursor-pointer p-1" />
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setLevelModal(null)}>Cancel</Button>
            <Button
              loading={createMutation.isPending || updateMutation.isPending}
              onClick={() => levelModal === 'create'
                ? createMutation.mutate(levelForm)
                : updateMutation.mutate({ id: levelForm.id, data: levelForm })}
              className="bg-indigo-600 hover:bg-indigo-700 text-white">
              {levelModal === 'create' ? 'Create Level' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reject Modal */}
      <Modal open={!!rejectModal} onClose={() => setRejectModal(null)} title="Reject Promotion">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Rejecting promotion of <strong>{rejectModal?.nominee_name}</strong>
          </p>
          <Input label="Reason (required)" value={rejectReason}
            onChange={e => setRejectReason(e.target.value)} />
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setRejectModal(null)}>Cancel</Button>
            <Button variant="danger" loading={rejectMutation.isPending}
              disabled={!rejectReason.trim()}
              onClick={() => rejectModal && rejectMutation.mutate({ id: rejectModal.id, reason: rejectReason })}>
              Reject
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}