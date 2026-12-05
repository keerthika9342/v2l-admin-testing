import React, { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { authApi, adminManagementApi, adminEditApi } from '../../api/auth'
import { useAuthStore } from '../../store/authStore'
import { Table } from '../../components/ui/Table'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import type { User } from '../../types'
import { UserPlus, Shield, Users, Edit2, Eye, EyeOff } from 'lucide-react'
import { hierarchyApi } from '../../api/hierarchy'
import { CascadingAreaPicker } from './CascadingAreaPicker'
import { geoApi } from '../../api/geo'

type CreateRole = 'admin' | 'leader' | 'member' | 'beneficiary'

// Indian mobile number: exactly 10 digits, starting with 6-9 — matches the
// backend's CreateAdminSerializer.validate_mobile.
const isValidIndianMobile = (value: string) => /^[6-9]\d{9}$/.test(value)

// Strips everything but digits and hard-caps at 10 characters, so the
// field can never hold more than a bare 10-digit number — typing past the
// 10th digit, or pasting a longer string, is simply ignored.
const sanitizeMobileInput = (value: string) => value.replace(/\D/g, '').slice(0, 10)

// Password field with a show/hide eye toggle, built on top of the shared
// Input component so styling and alignment stay consistent.
const PasswordInput: React.FC<React.ComponentProps<typeof Input>> = (props) => {
  const [visible, setVisible] = useState(false)
  return (
    <Input
      {...props}
      type={visible ? 'text' : 'password'}
      rightElement={
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setVisible(v => !v)}
          className="hover:text-gray-600"
          aria-label={visible ? 'Hide password' : 'Show password'}>
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      }
    />
  )
}

export const UsersPage: React.FC = () => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const currentUser = useAuthStore(s => s.user)
  const isSuperAdmin = currentUser?.role === 'super_admin'
  const isAdmin = currentUser?.role === 'admin' || isSuperAdmin

  const [roleFilter, setRoleFilter] = useState('')
  const [search, setSearch] = useState('')

  // Toggle active state
  const [toggleModal, setToggleModal] = useState<User | null>(null)
  const [reason, setReason] = useState('')

  // Create user
  const [createModal, setCreateModal] = useState(false)
  const [createRole, setCreateRole] = useState<CreateRole>('leader')
  const [form, setForm] = useState<Record<string, string>>({})
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  // Synchronous guard (a ref, not state) against a fast double-click firing
  // two create requests before the button's disabled state has re-rendered.
  // Without this, the first request can succeed (user created) while the
  // second fails right after with "email/mobile already registered" — and
  // that error stays on screen even though the user was, in fact, created.
  const createSubmittingRef = useRef(false)

  // Edit user
  const [editModal, setEditModal] = useState<User | null>(null)
  const [editForm, setEditForm] = useState<Record<string, any>>({})
  const [editPhoto, setEditPhoto] = useState<File | null>(null)
  const editSubmittingRef = useRef(false)

  // Queries
  const { data, isLoading } = useQuery({
    queryKey: ['users', roleFilter, search],
    queryFn: () => authApi.getUsers({
      ...(roleFilter && { role: roleFilter }),
      ...(search && { search }),
    }).then(r => r.data),
  })

  const { data: areasData } = useQuery({
    queryKey: ['areas-all'],
    queryFn: () => import('../../api/geo').then(m => m.geoApi.getAreas().then(r => r.data)),
    enabled: createModal || !!editModal,
  })

  const { data: levelsData } = useQuery({
    queryKey: ['leader-levels-form'],
    queryFn: () => hierarchyApi.getLevels().then(r => r.data),
    enabled: (createModal && createRole === 'leader') || (!!editModal && editModal.role === 'leader'),
  })

  const areas = areasData?.results ?? areasData ?? []
  const levels = levelsData?.results ?? levelsData ?? []
  const users: User[] = data?.results ?? []

  // Mutations
  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active, reason }: { id: number; is_active: boolean; reason: string }) =>
      authApi.toggleUserActive(id, { is_active, reason }),
    onSuccess: () => {
      toast.success('User status updated')
      qc.invalidateQueries({ queryKey: ['users'] })
      setToggleModal(null)
      setReason('')
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed'),
  })

  const createMutation = useMutation({
    mutationFn: async (data: Record<string, string>) => {
      let payload = { ...data }
      if (createRole === 'beneficiary' && payload.area?.startsWith('new:')) {
        const parts = payload.area.split(':')
        const villageId = Number(parts[1])
        const areaName = decodeURIComponent(parts.slice(2).join(':')).trim()
        if (!Number.isSafeInteger(villageId) || villageId <= 0 || !areaName) {
          throw { response: { data: { area: ['Select a village and enter an area name.'] } } }
        }
        const resolved = await geoApi.resolveBeneficiaryArea(villageId, areaName)
        payload = { ...payload, area: String(resolved.data.id) }
      }
      return adminManagementApi.createAdmin({ ...payload, role: createRole })
    },
    onSuccess: (res) => {
      const code = res.data.referral_code
      toast.success(`${createRole.charAt(0).toUpperCase() + createRole.slice(1)} created!${code ? ` Code: ${code}` : ''}`)
      qc.invalidateQueries({ queryKey: ['users'] })
      setCreateModal(false)
      setForm({})
      setFormErrors({})
    },
    onError: (e: any) => {
      const errs = e.response?.data
      if (typeof errs === 'object' && errs) {
        const flat: Record<string, string> = {}
        Object.entries(errs).forEach(([k, v]) => {
          const msg = Array.isArray(v) ? v[0] : String(v)
          flat[k] = msg
          toast.error(`${k}: ${msg}`)
        })
        setFormErrors(flat)
      } else {
        toast.error('Failed to create user')
      }
    },
    onSettled: () => {
      createSubmittingRef.current = false
    },
  })

  const editMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => {
      if (editPhoto) {
        const fd = new FormData()
        Object.entries(data).forEach(([k, v]) => { if (v !== undefined && v !== '') fd.append(k, String(v)) })
        fd.append('profile_photo', editPhoto)
        return adminEditApi.editUser(id, fd)
      }
      return adminEditApi.editUser(id, data)
    },
    onSuccess: () => {
      toast.success('User updated successfully')
      qc.invalidateQueries({ queryKey: ['users'] })
      setEditModal(null)
      setEditPhoto(null)
    },
    onError: (e: any) => {
      const errs = e.response?.data
      if (typeof errs === 'object') Object.entries(errs).forEach(([k, v]) => toast.error(`${k}: ${v}`))
      else toast.error('Failed to update user')
    },
    onSettled: () => {
      editSubmittingRef.current = false
    },
  })

  const af = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm(p => ({ ...p, [k]: e.target.value }))
    // Clear a stale error for this field as soon as the user starts fixing
    // it — otherwise "mobile already registered" stays on screen even after
    // they've typed a different number.
    setFormErrors(p => {
      if (!p[k]) return p
      const next = { ...p }
      delete next[k]
      return next
    })
  }

  const ef = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setEditForm(p => ({ ...p, [k]: e.target.value }))

  const openEdit = (user: User) => {
    setEditForm({
      full_name: user.full_name,
      mobile: user.mobile,
      age: (user as any).age ?? '',
      dob: (user as any).dob ?? '',
      gender: (user as any).gender ?? '',
      blood_group: (user as any).blood_group ?? '',
      street: (user as any).street ?? '',
      address: (user as any).address ?? '',
      primary_contact: (user as any).primary_contact ?? '',
      area: user.area ?? '',
      leader_level_id: (user as any).leader_level_order ?? '',
    })
    setEditPhoto(null)
    setEditModal(user)
  }

  const openCreate = (role: CreateRole) => {
    setCreateRole(role)
    setForm({})
    setFormErrors({})
    setCreateModal(true)
  }

  const roleBadgeVariant = (role: string) => {
    const map: Record<string, any> = {
      admin: 'blue', super_admin: 'red', leader: 'purple', member: 'gray', beneficiary: 'green'
    }
    return map[role] ?? 'gray'
  }

  const columns = [
    { key: 'full_name', header: 'Name' },
    { key: 'email', header: 'Email' },
    { key: 'mobile', header: 'Mobile' },
    {
      key: 'role', header: 'Role',
      render: (u: User) => <Badge label={t(`users.${u.role}`)} variant={roleBadgeVariant(u.role)} />
    },
    {
      key: 'referral_code', header: 'Referral Code',
      render: (u: User) => {
        if (u.role === 'beneficiary') return <span className="text-xs text-gray-400 italic">Not applicable</span>
        if (isSuperAdmin && u.referral_code) return (
          <span className="font-mono text-xs text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">{u.referral_code}</span>
        )
        if (u.referral_token) return (
          <span className="font-mono text-xs text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded">{u.referral_token}</span>
        )
        return <span className="text-xs text-yellow-600 italic">Pending</span>
      }
    },
    { key: 'area_name', header: 'Area' },
    {
      key: 'leader_level', header: 'Level',
      render: (u: User) => {
        if (u.role !== 'leader') return <span className="text-xs text-gray-300">—</span>
        const ll = (u as any).leader_level_name
        const color = (u as any).leader_level_color || '#6366f1'
        if (!ll) return <span className="text-xs text-yellow-500 italic">No level</span>
        return (
          <span className="text-xs px-2 py-0.5 rounded-full text-white font-medium"
            style={{ backgroundColor: color }}>
            {ll}
          </span>
        )
      }
    },
    {
      key: 'star_count', header: 'Stars',
      render: (u: User) => <span className="text-sm">⭐ {u.star_count}</span>
    },
    {
      key: 'is_active', header: 'Status',
      render: (u: User) => (
        <Badge label={u.is_active ? 'Active' : 'Inactive'} variant={u.is_active ? 'green' : 'red'} />
      )
    },
    {
      key: 'actions', header: 'Actions',
      render: (u: User) => (
        <div className="flex gap-1.5">
          {/* Edit — admin only, not super_admin target */}
          {u.role !== 'super_admin' && (
            <button
              onClick={() => openEdit(u)}
              className="p-1.5 text-gray-500 hover:text-blue-600 rounded-lg hover:bg-blue-50 transition-colors"
              title="Edit user">
              <Edit2 size={14} />
            </button>
          )}
          {/* Activate / Deactivate */}
          <Button size="sm"
            variant={u.is_active ? 'danger' : 'secondary'}
            onClick={() => { setToggleModal(u); setReason('') }}>
            {u.is_active ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      )
    },
  ]

  const roleLabel: Record<CreateRole, string> = {
    admin: 'Admin', leader: 'Leader', member: 'Member', beneficiary: 'Beneficiary'
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">User Management</h1>
      </div>

      {/* Create buttons */}
      <div className="flex flex-wrap gap-2 mb-5">
        {isSuperAdmin && (
          <Button onClick={() => openCreate('admin')} size="sm"
            className="bg-blue-600 hover:bg-blue-700 text-white">
            <Shield size={14} /> Create Admin
          </Button>
        )}
        {isAdmin && (
          <>
            <Button onClick={() => openCreate('leader')} size="sm"
              className="bg-purple-600 hover:bg-purple-700 text-white">
              <UserPlus size={14} /> Create Leader
            </Button>
            <Button onClick={() => openCreate('member')} size="sm"
              className="bg-gray-600 hover:bg-gray-700 text-white">
              <Users size={14} /> Create Member
            </Button>
            <Button onClick={() => openCreate('beneficiary')} size="sm"
              className="bg-green-600 hover:bg-green-700 text-white">
              <UserPlus size={14} /> Create Beneficiary
            </Button>
          </>
        )}
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-4">
        <Input placeholder="Search name, email, mobile, code..."
          value={search} onChange={e => setSearch(e.target.value)} className="max-w-xs" />
        <Select value={roleFilter} onChange={e => setRoleFilter(e.target.value)}
          options={[
            { value: 'admin', label: 'Admin' },
            { value: 'leader', label: 'Leader' },
            { value: 'member', label: 'Member' },
            { value: 'beneficiary', label: 'Beneficiary' },
          ]}
          placeholder="All Roles" className="max-w-xs" />
      </div>

      <Table columns={columns} data={users} loading={isLoading} />

      {/* ── Edit User Modal ─────────────────────────────────────── */}
      <Modal open={!!editModal} onClose={() => { setEditModal(null); setEditPhoto(null) }}
        title={`Edit User — ${editModal?.full_name}`} size="lg">
        <div className="space-y-4">
          {/* Role badge — read only */}
          <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-xl">
            <Badge label={editModal?.role ?? ''} variant={roleBadgeVariant(editModal?.role ?? '')} />
            <span className="text-sm text-gray-500">{editModal?.email}</span>
            <span className="text-xs text-gray-400 ml-auto">
              Role and email cannot be changed
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Full Name" value={editForm.full_name ?? ''} onChange={ef('full_name')} />
            <Input
              label="Mobile"
              value={editForm.mobile ?? ''}
              onChange={e => setEditForm(p => ({ ...p, mobile: sanitizeMobileInput(e.target.value) }))}
              inputMode="numeric"
            />
            <Input label="Age" type="number" value={editForm.age ?? ''} onChange={ef('age')} />
            <Input label="Date of Birth" type="date" value={editForm.dob ?? ''} onChange={ef('dob')} />
            <Select label="Gender" value={editForm.gender ?? ''} onChange={ef('gender')}
              options={[
                { value: 'M', label: 'Male' },
                { value: 'F', label: 'Female' },
                { value: 'O', label: 'Other' },
              ]}
              placeholder="Select gender" />
            <Select label="Blood Group" value={editForm.blood_group ?? ''} onChange={ef('blood_group')}
              options={['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(b => ({ value: b, label: b }))}
              placeholder="Select blood group" />
            <Input label="Street" value={editForm.street ?? ''} onChange={ef('street')} />
            <Input label="Primary Contact" value={editForm.primary_contact ?? ''} onChange={ef('primary_contact')} />
          </div>

          <Input label="Address" value={editForm.address ?? ''} onChange={ef('address')} />

          {editModal?.role === 'beneficiary' ? (
            <CascadingAreaPicker key={editModal?.id} value={editForm.area ?? ''} onChange={area => setEditForm(p => ({ ...p, area }))} />
          ) : (
            <Select label="Area" value={String(editForm.area ?? '')} onChange={ef('area')}
              options={areas.map((a: any) => ({ value: a.id, label: `${a.name} (${a.pin_code}) — ${a.district_name}, ${a.state_name}` }))}
              placeholder="Select area" />
          )}

          {/* Leader level — only for leaders */}
          {editModal?.role === 'leader' && (
            <Select
              label="Leader Level"
              value={String(editForm.leader_level_id ?? '')}
              onChange={ef('leader_level_id')}
              options={levels.map((l: any) => ({
                value: l.id,
                label: `L${l.level_order} — ${l.name} (threshold: ${l.member_threshold})`
              }))}
              placeholder="Select leader level" />
          )}

          {/* Profile photo */}
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Profile Photo</label>
            <input type="file" accept="image/*"
              onChange={e => setEditPhoto(e.target.files?.[0] ?? null)}
              className="text-sm text-gray-600 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:text-sm cursor-pointer" />
            {editPhoto && (
              <p className="text-xs text-green-600">✓ {editPhoto.name}</p>
            )}
          </div>

          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => { setEditModal(null); setEditPhoto(null) }}>
              Cancel
            </Button>
            <Button loading={editMutation.isPending}
              onClick={() => {
                if (editSubmittingRef.current || !editModal) return
                editSubmittingRef.current = true
                editMutation.mutate({ id: editModal.id, data: editForm })
              }}>
              Save Changes
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Activate / Deactivate Modal ─────────────────────────── */}
      <Modal open={!!toggleModal} onClose={() => setToggleModal(null)}
        title={toggleModal?.is_active ? 'Deactivate User' : 'Activate User'}>
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            {toggleModal?.is_active ? 'Deactivate' : 'Activate'}{' '}
            <strong>{toggleModal?.full_name}</strong>?
          </p>
          {toggleModal?.is_active && (
            <Input label="Reason (required)" value={reason}
              onChange={e => setReason(e.target.value)} placeholder="Enter reason..." />
          )}
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setToggleModal(null)}>Cancel</Button>
            <Button
              variant={toggleModal?.is_active ? 'danger' : 'primary'}
              loading={toggleMutation.isPending}
              onClick={() => toggleModal && toggleMutation.mutate({
                id: toggleModal.id,
                is_active: !toggleModal.is_active,
                reason,
              })}>
              Confirm
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Create User Modal ───────────────────────────────────── */}
      <Modal open={createModal} onClose={() => setCreateModal(false)}
        title={`Create ${roleLabel[createRole]}`} size="lg">
        <div className="space-y-4">
          <div className={`p-3 rounded-lg text-sm border ${
            createRole === 'admin' ? 'bg-blue-50 border-blue-200 text-blue-700' :
            createRole === 'leader' ? 'bg-purple-50 border-purple-200 text-purple-700' :
            createRole === 'member' ? 'bg-gray-50 border-gray-200 text-gray-700' :
            'bg-green-50 border-green-200 text-green-700'
          }`}>
            {createRole === 'admin' && '👤 Admin — manages all users and settings.'}
            {createRole === 'leader' && '🎯 Leader — manages an area. Select their leader level below.'}
            {createRole === 'member' && '🛠 Member — resolves tickets in their area.'}
            {createRole === 'beneficiary' && '🙋 Beneficiary — raises tickets in their area.'}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Full Name *" value={form.full_name ?? ''} onChange={af('full_name')} />
            <Input label="Email *" type="email" value={form.email ?? ''} onChange={af('email')} error={formErrors.email} />
            <Input
              label="Mobile *"
              value={form.mobile ?? ''}
              onChange={e => {
                const digits = sanitizeMobileInput(e.target.value)
                setForm(p => ({ ...p, mobile: digits }))
                setFormErrors(p => {
                  if (!p.mobile) return p
                  const next = { ...p }
                  delete next.mobile
                  return next
                })
              }}
              inputMode="numeric"
              placeholder="9876543210"
              error={formErrors.mobile}
            />
            <PasswordInput label="Password *" value={form.password ?? ''} onChange={af('password')} error={formErrors.password} />
            <PasswordInput label="Confirm Password *" value={form.confirm_password ?? ''} onChange={af('confirm_password')} error={formErrors.confirm_password} />
            {createRole === 'beneficiary' ? (
              <CascadingAreaPicker key={createRole} value={form.area ?? ''}
                onChange={area => { setForm(p => ({ ...p, area })); setFormErrors(p => ({ ...p, area: '' })) }}
                error={formErrors.area} />
            ) : (
              <Select label={`Area *${createRole === 'leader' ? ' (checked for existing leader)' : ''}`}
                value={form.area ?? ''} onChange={af('area')}
                options={areas.map((a: any) => ({ value: a.id,
                  label: `${a.name} (${a.pin_code})${a.has_leader && createRole === 'leader' ? ' ⚠️ Has leader' : ''}` }))}
                placeholder="Select area..." />
            )}
            {createRole === 'leader' && (
              <Select
                label="Leader Level * (Street, Village, Taluk…)"
                value={form.leader_level_id ?? ''}
                onChange={af('leader_level_id')}
                options={levels.map((l: any) => ({
                  value: l.id,
                  label: `L${l.level_order} — ${l.name} (threshold: ${l.member_threshold})`
                }))}
                placeholder="Select leader level..." />
            )}
            <Select label="Gender" value={form.gender ?? ''} onChange={af('gender')}
              options={[{ value: 'M', label: 'Male' }, { value: 'F', label: 'Female' }, { value: 'O', label: 'Other' }]}
              placeholder="Select gender" />
            <Select label="Blood Group" value={form.blood_group ?? ''} onChange={af('blood_group')}
              options={['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(b => ({ value: b, label: b }))}
              placeholder="Select blood group" />
          </div>

          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setCreateModal(false)}>Cancel</Button>
            <Button loading={createMutation.isPending}
              onClick={() => {
                if (createSubmittingRef.current) return
                const errs: Record<string, string> = {}
                if (!isValidIndianMobile(form.mobile ?? '')) {
                  errs.mobile = 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210).'
                }
                if (createRole === 'beneficiary' && !form.area) {
                  errs.area = 'Select a village and enter or select an area.'
                }
                if ((form.password ?? '') !== (form.confirm_password ?? '')) {
                  errs.confirm_password = 'Passwords do not match.'
                }
                if (Object.keys(errs).length) { setFormErrors(errs); return }
                createSubmittingRef.current = true
                createMutation.mutate(form)
              }}
              className={
                createRole === 'admin' ? 'bg-blue-600 hover:bg-blue-700 text-white' :
                createRole === 'leader' ? 'bg-purple-600 hover:bg-purple-700 text-white' :
                createRole === 'member' ? 'bg-gray-700 hover:bg-gray-800 text-white' :
                'bg-green-600 hover:bg-green-700 text-white'
              }>
              Create {roleLabel[createRole]}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}