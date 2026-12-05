import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Table } from '../../components/ui/Table'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import {
  getSkillCategories, getOrgCategories,
  createSkillCategory, updateSkillCategory, deleteSkillCategory,
  createOrgCategory, updateOrgCategory, deleteOrgCategory,
  getAllOrganisations, getPendingOrganisations,
  approveOrganisation, rejectOrganisation,
  getAllPosts, getPostApplications, updateApplicationStatus,
  type SkillCategory, type OrgCategory, type Organisation,
  type OrgPost, type PostType, type JobApplication, type ApplicationStatus,
} from '../../api/work'
import {
  Plus, Edit2, Trash2, CheckCircle, XCircle,
  Eye, Building2, MapPin, Mail, Phone, Globe, Users,
} from 'lucide-react'

// ── helpers ────────────────────────────────────────────────────────────────
const fmt = (d: string) =>
  new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

const orgStatusBadge = (s: string) => {
  if (s === 'approved') return <Badge label="Approved" variant="green" />
  if (s === 'pending')  return <Badge label="Pending"  variant="yellow" />
  return <Badge label="Rejected" variant="red" />
}

type Tab = 'skill_cats' | 'org_cats' | 'organisations' | 'posts'
type OrgSubTab = 'all' | 'pending'

// ══════════════════════════════════════════════════════════════════════════
export const AdminWorkPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>('skill_cats')

  const tabs: { key: Tab; label: string }[] = [
    { key: 'skill_cats',    label: 'Skill Categories' },
    { key: 'org_cats',      label: 'Org Categories' },
    { key: 'organisations', label: 'Organisations' },
    { key: 'posts',         label: 'Posts & Applications' },
  ]

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">Work & Organisations</h1>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 p-1 rounded-lg w-fit">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors
              ${tab === t.key ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'skill_cats'    && <SkillCategoriesTab />}
      {tab === 'org_cats'      && <OrgCategoriesTab />}
      {tab === 'organisations' && <OrganisationsTab />}
      {tab === 'posts'         && <PostsTab />}
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════
// SKILL CATEGORIES
// ══════════════════════════════════════════════════════════════════════════
const SkillCategoriesTab: React.FC = () => {
  const qc = useQueryClient()
  const [modal, setModal] = useState<{ type: 'create' | 'edit'; data?: SkillCategory } | null>(null)
  const [form, setForm] = useState<Record<string, any>>({})
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null)

  const { data: cats = [], isLoading } = useQuery<SkillCategory[]>({
    queryKey: ['admin-skill-categories'],
    queryFn: getSkillCategories,
  })

  const saveMut = useMutation({
    mutationFn: () =>
      modal?.type === 'create'
        ? createSkillCategory({ name: form.name })
        : updateSkillCategory(modal!.data!.id, { name: form.name, is_active: form.is_active }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-skill-categories'] })
      toast.success('Saved!')
      setModal(null)
    },
    onError: () => toast.error('Failed to save.'),
  })

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteSkillCategory(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-skill-categories'] })
      toast.success('Deleted.')
      setConfirmDelete(null)
    },
    onError: () => toast.error('Cannot delete — skill may be in use.'),
  })

  const actionCol = (row: SkillCategory) => (
    <div className="flex gap-2">
      <button onClick={() => { setForm({ name: row.name, is_active: row.is_active }); setModal({ type: 'edit', data: row }) }}
        className="p-1 text-gray-500 hover:text-blue-600"><Edit2 size={14} /></button>
      <button onClick={() => setConfirmDelete({ id: row.id, name: row.name })}
        className="p-1 text-gray-500 hover:text-red-600"><Trash2 size={14} /></button>
    </div>
  )

  return (
    <div>
      <div className="flex justify-end mb-3">
        <Button onClick={() => { setForm({}); setModal({ type: 'create' }) }}>
          <Plus size={15} /> Add Skill Category
        </Button>
      </div>

      <Table
        columns={[
          { key: 'name', header: 'Name' },
          { key: 'is_active', header: 'Status', render: (r: SkillCategory) =>
            <Badge label={r.is_active ? 'Active' : 'Inactive'} variant={r.is_active ? 'green' : 'red'} /> },
          { key: 'created_at', header: 'Created', render: (r: SkillCategory) => fmt(r.created_at) },
          { key: 'actions', header: '', render: actionCol, width: '80px' },
        ]}
        data={cats}
        loading={isLoading}
        emptyMessage="No skill categories yet."
      />

      <Modal open={!!modal} onClose={() => setModal(null)}
        title={modal?.type === 'create' ? 'Add Skill Category' : 'Edit Skill Category'} size="sm">
        <div className="space-y-3">
          <Input label="Name *" value={form.name ?? ''}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          {modal?.type === 'edit' && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
              <select className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={form.is_active ? 'true' : 'false'}
                onChange={e => setForm(f => ({ ...f, is_active: e.target.value === 'true' }))}>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button>
            <Button onClick={() => saveMut.mutate()} loading={saveMut.isPending} disabled={!form.name}>
              Save
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete skill category"
        message={confirmDelete ? `Are you sure you want to delete "${confirmDelete.name}"? This action cannot be undone.` : 'Are you sure you want to delete this skill category?'}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return
          deleteMut.mutate(confirmDelete.id)
        }}
        loading={deleteMut.isPending}
      />
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════
// ORG CATEGORIES
// ══════════════════════════════════════════════════════════════════════════
const OrgCategoriesTab: React.FC = () => {
  const qc = useQueryClient()
  const [modal, setModal] = useState<{ type: 'create' | 'edit'; data?: OrgCategory } | null>(null)
  const [form, setForm] = useState<Record<string, any>>({})
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null)

  const { data: cats = [], isLoading } = useQuery<OrgCategory[]>({
    queryKey: ['admin-org-categories'],
    queryFn: getOrgCategories,
  })

  const saveMut = useMutation({
    mutationFn: () =>
      modal?.type === 'create'
        ? createOrgCategory({ name: form.name })
        : updateOrgCategory(modal!.data!.id, { name: form.name, is_active: form.is_active }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-org-categories'] })
      toast.success('Saved!')
      setModal(null)
    },
    onError: () => toast.error('Failed to save.'),
  })

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteOrgCategory(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-org-categories'] })
      toast.success('Deleted.')
      setConfirmDelete(null)
    },
    onError: () => toast.error('Cannot delete — category may be in use.'),
  })

  const actionCol = (row: OrgCategory) => (
    <div className="flex gap-2">
      <button onClick={() => { setForm({ name: row.name, is_active: row.is_active }); setModal({ type: 'edit', data: row }) }}
        className="p-1 text-gray-500 hover:text-blue-600"><Edit2 size={14} /></button>
      <button onClick={() => setConfirmDelete({ id: row.id, name: row.name })}
        className="p-1 text-gray-500 hover:text-red-600"><Trash2 size={14} /></button>
    </div>
  )

  return (
    <div>
      <div className="flex justify-end mb-3">
        <Button onClick={() => { setForm({}); setModal({ type: 'create' }) }}>
          <Plus size={15} /> Add Org Category
        </Button>
      </div>

      <Table
        columns={[
          { key: 'name', header: 'Name' },
          { key: 'is_active', header: 'Status', render: (r: OrgCategory) =>
            <Badge label={r.is_active ? 'Active' : 'Inactive'} variant={r.is_active ? 'green' : 'red'} /> },
          { key: 'created_at', header: 'Created', render: (r: OrgCategory) => fmt(r.created_at) },
          { key: 'actions', header: '', render: actionCol, width: '80px' },
        ]}
        data={cats}
        loading={isLoading}
        emptyMessage="No org categories yet."
      />

      <Modal open={!!modal} onClose={() => setModal(null)}
        title={modal?.type === 'create' ? 'Add Org Category' : 'Edit Org Category'} size="sm">
        <div className="space-y-3">
          <Input label="Name *" value={form.name ?? ''}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          {modal?.type === 'edit' && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
              <select className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={form.is_active ? 'true' : 'false'}
                onChange={e => setForm(f => ({ ...f, is_active: e.target.value === 'true' }))}>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button>
            <Button onClick={() => saveMut.mutate()} loading={saveMut.isPending} disabled={!form.name}>
              Save
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete org category"
        message={confirmDelete ? `Are you sure you want to delete "${confirmDelete.name}"? This action cannot be undone.` : 'Are you sure you want to delete this org category?'}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return
          deleteMut.mutate(confirmDelete.id)
        }}
        loading={deleteMut.isPending}
      />
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════
// ORGANISATIONS
// ══════════════════════════════════════════════════════════════════════════
const OrganisationsTab: React.FC = () => {
  const qc = useQueryClient()
  const [subTab, setSubTab] = useState<OrgSubTab>('pending')
  const [detailOrg, setDetailOrg]       = useState<Organisation | null>(null)
  const [rejectModal, setRejectModal]   = useState<Organisation | null>(null)
  const [confirmApprove, setConfirmApprove] = useState<Organisation | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [approveNote, setApproveNote]   = useState('')

  const { data: allOrgs = [], isLoading: allLoading } = useQuery<Organisation[]>({
    queryKey: ['admin-all-orgs'],
    queryFn: getAllOrganisations,
    enabled: subTab === 'all',
  })

  const { data: pendingOrgs = [], isLoading: pendingLoading } = useQuery<Organisation[]>({
    queryKey: ['admin-pending-orgs'],
    queryFn: getPendingOrganisations,
    enabled: subTab === 'pending',
  })

  const orgs = subTab === 'all' ? allOrgs : pendingOrgs
  const isLoading = subTab === 'all' ? allLoading : pendingLoading

  const approveMut = useMutation({
    mutationFn: (org: Organisation) => approveOrganisation(org.id, approveNote),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-pending-orgs'] })
      qc.invalidateQueries({ queryKey: ['admin-all-orgs'] })
      toast.success('Organisation approved!')
      setConfirmApprove(null)
      setDetailOrg(null)
      setApproveNote('')
    },
    onError: () => toast.error('Failed to approve.'),
  })

  const rejectMut = useMutation({
    mutationFn: (org: Organisation) => rejectOrganisation(org.id, rejectReason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-pending-orgs'] })
      qc.invalidateQueries({ queryKey: ['admin-all-orgs'] })
      toast.success('Organisation rejected.')
      setRejectModal(null)
      setDetailOrg(null)
      setRejectReason('')
    },
    onError: () => toast.error('Failed to reject.'),
  })

  const actionCol = (row: Organisation) => (
    <div className="flex gap-1 items-center">
      <button onClick={() => setDetailOrg(row)}
        className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition">
        <Eye size={14} />
      </button>
      {row.status === 'pending' && (
        <>
          <button onClick={() => { setConfirmApprove(row); setApproveNote('') }}
            className="p-1.5 text-gray-500 hover:text-green-600 hover:bg-green-50 rounded-lg transition">
            <CheckCircle size={14} />
          </button>
          <button onClick={() => { setRejectModal(row); setRejectReason('') }}
            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition">
            <XCircle size={14} />
          </button>
        </>
      )}
    </div>
  )

  return (
    <div>
      {/* Sub-tabs */}
      <div className="flex gap-1 mb-4 bg-gray-100 p-1 rounded-lg w-fit">
        {(['pending', 'all'] as OrgSubTab[]).map(st => (
          <button key={st} onClick={() => setSubTab(st)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors
              ${subTab === st ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600'}`}>
            {st === 'pending' ? 'Pending Approval' : 'All Organisations'}
          </button>
        ))}
      </div>

      <Table
        columns={[
          { key: 'name', header: 'Organisation' },
          { key: 'category_name', header: 'Category' },
          { key: 'owner_name', header: 'Owner' },
          { key: 'area_name', header: 'Area', render: (r: Organisation) =>
            r.area_name ? <span className="flex items-center gap-1 text-xs"><MapPin size={11} />{r.area_name}</span> : '—'
          },
          { key: 'status', header: 'Status', render: (r: Organisation) => orgStatusBadge(r.status) },
          { key: 'current_approver_name', header: 'Awaiting', render: (r: Organisation) =>
            r.current_approver_name ? <span className="text-xs text-gray-500">{r.current_approver_name}</span> : '—'
          },
          { key: 'created_at', header: 'Submitted', render: (r: Organisation) => fmt(r.created_at) },
          { key: 'actions', header: '', render: actionCol, width: '100px' },
        ]}
        data={orgs}
        loading={isLoading}
        emptyMessage={subTab === 'pending' ? 'No pending approvals.' : 'No organisations found.'}
      />

      {/* Detail modal */}
      {detailOrg && (
        <Modal open={!!detailOrg} onClose={() => setDetailOrg(null)} title="Organisation Details" size="lg">
          <div className="space-y-4">
            <div className="flex items-start gap-4">
              {detailOrg.logo_url ? (
                <img src={detailOrg.logo_url} alt={detailOrg.name} className="w-16 h-16 rounded-xl object-cover border" />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-blue-50 flex items-center justify-center">
                  <Building2 size={28} className="text-blue-400" />
                </div>
              )}
              <div>
                <h3 className="font-bold text-gray-800 text-lg">{detailOrg.name}</h3>
                <p className="text-sm text-gray-500">{detailOrg.category_name}</p>
                <p className="text-xs text-gray-400 mt-1">Owner: <span className="font-medium text-gray-600">{detailOrg.owner_name}</span></p>
                <div className="mt-1">{orgStatusBadge(detailOrg.status)}</div>
              </div>
            </div>

            {detailOrg.description && <p className="text-sm text-gray-600">{detailOrg.description}</p>}

            <div className="grid grid-cols-2 gap-3 text-sm">
              {detailOrg.email   && <div className="flex items-center gap-2 text-gray-600"><Mail size={14} />{detailOrg.email}</div>}
              {detailOrg.phone   && <div className="flex items-center gap-2 text-gray-600"><Phone size={14} />{detailOrg.phone}</div>}
              {detailOrg.website && <div className="flex items-center gap-2 text-gray-600"><Globe size={14} /><a href={detailOrg.website} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">{detailOrg.website}</a></div>}
              {detailOrg.area_name && <div className="flex items-center gap-2 text-gray-600"><MapPin size={14} />{detailOrg.area_name} {detailOrg.area_pin_code && `(${detailOrg.area_pin_code})`}</div>}
            </div>

            {detailOrg.address && <p className="text-sm text-gray-500">{detailOrg.address}</p>}

            {detailOrg.rejection_reason && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm font-medium text-red-700">Rejection reason</p>
                <p className="text-sm text-red-600 mt-1">{detailOrg.rejection_reason}</p>
              </div>
            )}

            {/* Approval trail */}
            {detailOrg.approval_logs.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Approval Trail</p>
                <div className="space-y-2">
                  {detailOrg.approval_logs.map(log => (
                    <div key={log.id} className="flex items-center gap-2 text-sm">
                      <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                        log.action === 'approved' ? 'bg-green-500' :
                        log.action === 'rejected' ? 'bg-red-500' : 'bg-yellow-400'
                      }`} />
                      <span className="font-medium text-gray-700">{log.actor_name}</span>
                      <span className="capitalize text-gray-500">{log.action}</span>
                      <span className="text-gray-400 text-xs">{fmt(log.acted_at)}</span>
                      {log.note && <span className="text-gray-400 text-xs">— {log.note}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detailOrg.status === 'pending' && (
              <div className="flex justify-end gap-2 pt-2 border-t">
                <Button variant="danger" size="sm" onClick={() => { setDetailOrg(null); setRejectModal(detailOrg); setRejectReason('') }}>
                  <XCircle size={14} /> Reject
                </Button>
                <Button size="sm" onClick={() => { setDetailOrg(null); setConfirmApprove(detailOrg); setApproveNote('') }}>
                  <CheckCircle size={14} /> Approve
                </Button>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Confirm approve */}
      {confirmApprove && (
        <Modal open={!!confirmApprove} onClose={() => setConfirmApprove(null)} title="Approve Organisation" size="sm">
          <div className="space-y-3">
            <p className="text-sm text-gray-600">Approving <strong>{confirmApprove.name}</strong>. As admin, this is the final approval — the organisation will go live immediately.</p>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Note (optional)</label>
              <textarea className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={2} value={approveNote} onChange={e => setApproveNote(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmApprove(null)}>Cancel</Button>
              <Button onClick={() => approveMut.mutate(confirmApprove)} loading={approveMut.isPending}>
                <CheckCircle size={14} /> Confirm Approve
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Reject */}
      {rejectModal && (
        <Modal open={!!rejectModal} onClose={() => setRejectModal(null)} title="Reject Organisation" size="sm">
          <div className="space-y-3">
            <p className="text-sm text-gray-600">Rejecting <strong>{rejectModal.name}</strong>. The owner will be notified.</p>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Rejection Reason *</label>
              <textarea className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={3} placeholder="Please provide a reason..."
                value={rejectReason} onChange={e => setRejectReason(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRejectModal(null)}>Cancel</Button>
              <Button variant="danger" onClick={() => rejectMut.mutate(rejectModal)}
                loading={rejectMut.isPending} disabled={!rejectReason.trim()}>
                <XCircle size={14} /> Reject
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════
// POSTS & APPLICATIONS
// ══════════════════════════════════════════════════════════════════════════
const PostsTab: React.FC = () => {
  const [filterType, setFilterType] = useState('')
  const [appsModal, setAppsModal]   = useState<OrgPost | null>(null)

  const { data: posts = [], isLoading } = useQuery<OrgPost[]>({
    queryKey: ['admin-posts', filterType],
    queryFn: () => getAllPosts(filterType ? { post_type: filterType as PostType } : {}),
  })

  const { data: applications = [], isLoading: appsLoading } = useQuery<JobApplication[]>({
    queryKey: ['admin-post-applications', appsModal?.id],
    queryFn: () => getPostApplications(appsModal!.id),
    enabled: !!appsModal,
  })

  const actionCol = (row: OrgPost) => (
    <div className="flex gap-1">
      {row.post_type === 'job' && (
        <button onClick={() => setAppsModal(row)}
          className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition flex items-center gap-1 text-xs">
          <Users size={13} /> {row.application_count ?? 0}
        </button>
      )}
    </div>
  )

  return (
    <div>
      {/* Type filter */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {[
          { value: '', label: 'All' },
          { value: 'job', label: 'Jobs' },
          { value: 'announcement', label: 'Announcements' },
          { value: 'event', label: 'Events' },
          { value: 'product', label: 'Products' },
        ].map(f => (
          <button key={f.value} onClick={() => setFilterType(f.value)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition
              ${filterType === f.value ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400'}`}>
            {f.label}
          </button>
        ))}
      </div>

      <Table
        columns={[
          { key: 'title', header: 'Title' },
          { key: 'organisation_name', header: 'Organisation' },
          { key: 'post_type', header: 'Type', render: (r: OrgPost) => (
            <Badge label={r.post_type} variant={
              r.post_type === 'job' ? 'blue' :
              r.post_type === 'announcement' ? 'purple' :
              r.post_type === 'event' ? 'green' : 'gray'
            } />
          )},
          { key: 'zone_type', header: 'Zone', render: (r: OrgPost) =>
            r.zone_type === 'all' ? 'All zones' : r.target_area_names.join(', ') || 'Specific'
          },
          { key: 'is_edited', header: 'Edited', render: (r: OrgPost) =>
            r.is_edited ? <Badge label="Edited" variant="yellow" /> : '—'
          },
          { key: 'created_at', header: 'Posted', render: (r: OrgPost) => fmt(r.created_at) },
          { key: 'actions', header: 'Applications', render: actionCol, width: '100px' },
        ]}
        data={posts}
        loading={isLoading}
        emptyMessage="No posts found."
      />

      {/* Applications modal */}
      {appsModal && (
        <Modal open={!!appsModal} onClose={() => setAppsModal(null)}
          title={`Applications — ${appsModal.title}`} size="lg">
          <ApplicationsList applications={applications} isLoading={appsLoading} />
        </Modal>
      )}
    </div>
  )
}

// ── Applications list (used inside modal) ─────────────────────────────────
const ApplicationsList: React.FC<{ applications: JobApplication[]; isLoading: boolean }> = ({ applications, isLoading }) => {
  const qc = useQueryClient()

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: number; status: ApplicationStatus }) =>
      updateApplicationStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-post-applications'] })
      toast.success('Status updated.')
    },
    onError: () => toast.error('Failed to update.'),
  })

  if (isLoading) return <p className="text-sm text-gray-400 py-4 text-center">Loading...</p>
  if (applications.length === 0) return <p className="text-center text-sm text-gray-400 py-6">No applications yet.</p>

  return (
    <div className="space-y-3">
      {applications.map(app => (
        <div key={app.id} className="p-3 bg-gray-50 rounded-lg border border-gray-200">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium text-gray-800 text-sm">{app.full_name}</p>
              <p className="text-xs text-gray-500">{app.email} · {app.mobile}</p>
              {app.cover_note && <p className="text-xs text-gray-600 mt-1 line-clamp-2">{app.cover_note}</p>}
              {app.resume_url && (
                <a href={app.resume_url} target="_blank" rel="noopener noreferrer"
                  className="text-xs text-blue-500 hover:underline mt-1 inline-block">
                  View Resume ↗
                </a>
              )}
              <p className="text-xs text-gray-400 mt-1">Applied {fmt(app.applied_at)}</p>
            </div>
            <div className="flex-shrink-0">
              <select
                className="border border-gray-300 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={app.status}
                onChange={e => statusMut.mutate({ id: app.id, status: e.target.value as ApplicationStatus })}
              >
                <option value="pending">Pending</option>
                <option value="reviewed">Reviewed</option>
                <option value="shortlisted">Shortlisted</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}