import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { authApi } from '../../api/auth'
import { referralsApi } from '../../api/referrals'
import { useAuthStore } from '../../store/authStore'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Badge } from '../../components/ui/Badge'
import { Copy, Check, Link, User, Key, GitBranch } from 'lucide-react'

export const ProfilePage: React.FC = () => {
  const { user, setAuth, clearAuth } = useAuthStore()
  const qc = useQueryClient()

  const [editModal, setEditModal] = useState(false)
  const [pwModal, setPwModal] = useState(false)
  const [copied, setCopied] = useState(false)
  const [form, setForm] = useState<Record<string, string>>({})
  const [pwForm, setPwForm] = useState({ old_password: '', new_password: '', confirm_password: '' })

  const { data: profileData } = useQuery({
    queryKey: ['admin-profile'],
    queryFn: () => authApi.getProfile().then(r => r.data),
  })

  const { data: linkData } = useQuery({
    queryKey: ['admin-referral-link'],
    queryFn: () => referralsApi.getMyLink().then(r => r.data),
    retry: false,
  })

  const { data: treeData } = useQuery({
    queryKey: ['admin-referral-tree'],
    queryFn: () => referralsApi.getTree().then(r => r.data),
    retry: false,
  })

  const updateMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      Object.entries(form).forEach(([k, v]) => { if (v) fd.append(k, v) })
      return authApi.updateProfile(fd)
    },
    onSuccess: (res) => {
      toast.success('Profile updated')
      setAuth(res.data)
      qc.invalidateQueries({ queryKey: ['admin-profile'] })
      setEditModal(false)
    },
    onError: () => toast.error('Update failed'),
  })

  const pwMutation = useMutation({
    mutationFn: () => authApi.changePassword(pwForm),
    onSuccess: () => {
      clearAuth()
      window.location.assign('/login')
    },
    onError: (e: any) => toast.error(e.response?.data?.old_password || 'Error'),
  })

  const copyLink = () => {
    if (linkData?.referral_link) {
      navigator.clipboard.writeText(linkData.referral_link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const profile = profileData ?? user

  const renderTreeNode = (node: any, depth = 0): React.ReactNode => (
    <div key={node.id} style={{ marginLeft: depth * 20 }}
      className="border-l-2 border-gray-200 pl-3 py-1">
      <div className="flex items-center gap-2 flex-wrap">
        <Badge
          label={node.role}
          variant={node.role === 'leader' ? 'purple' : node.role === 'member' ? 'gray' : 'green'}
        />
        <span className="text-sm font-medium text-gray-800">{node.full_name}</span>
        <span className="text-xs text-gray-400 font-mono">{node.referral_code}</span>
        {!node.is_active && <Badge label="Inactive" variant="red" />}
        <span className="text-xs text-gray-400">⭐ {node.star_count}</span>
      </div>
      {node.children?.map((c: any) => renderTreeNode(c, depth + 1))}
    </div>
  )

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-xl font-bold text-gray-800 mb-6">My Profile</h1>

      {/* ── Profile card ──────────────────────────────────────── */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-6">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-xl bg-blue-600 flex items-center justify-center text-white flex-shrink-0">
            {profile?.profile_photo
              ? <img src={profile.profile_photo} className="w-16 h-16 rounded-xl object-cover" alt="" />
              : <User size={28} />
            }
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-gray-800">{profile?.full_name}</h2>
              <Badge
                label={profile?.role ?? ''}
                variant={profile?.role === 'super_admin' ? 'red' : 'blue'}
              />
            </div>
            <p className="text-sm text-gray-500 mt-1">{profile?.email} · {profile?.mobile}</p>
            {profile?.area_name && (
              <p className="text-xs text-gray-400 mt-1">
                {profile.area_name} · {profile.district_name} · {profile.state_name}
              </p>
            )}
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <Button size="sm" variant="secondary"
              onClick={() => { setForm({ full_name: profile?.full_name ?? '', mobile: profile?.mobile ?? '' }); setEditModal(true) }}>
              Edit Profile
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setPwModal(true)}>
              <Key size={14} /> Password
            </Button>
          </div>
        </div>
      </div>

      {/* ── Referral link card ────────────────────────────────── */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Link size={18} className="text-blue-600" />
          <h3 className="font-semibold text-gray-800">Referral Link</h3>
        </div>

        {linkData?.referral_link ? (
          <>
            <div className="bg-gray-50 rounded-lg px-3 py-2 font-mono text-xs text-gray-700 mb-3 break-all select-all">
              {linkData.referral_link}
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <Button size="sm" variant="secondary" onClick={copyLink}>
                {copied ? <><Check size={14} className="text-green-600" /> Copied!</> : <><Copy size={14} /> Copy Link</>}
              </Button>
              <div className="text-xs text-gray-500">
                Referral code: <span className="font-mono font-medium text-gray-700">{linkData.referral_code}</span>
              </div>
            </div>
            {linkData.allowed_roles && (
              <p className="text-xs text-gray-400 mt-2">
                Can refer: <strong className="text-gray-600">{linkData.allowed_roles.join(', ')}</strong>
              </p>
            )}
            <p className="text-xs text-gray-400 mt-1">
              Share this link — anyone who registers through it appears in your Referral Requests.
            </p>
          </>
        ) : (
          <div className="text-sm text-gray-400 py-2">
            No referral code yet.
            {!profile?.area && (
              <span className="ml-1 text-yellow-600">
                Assign yourself an area in Django admin to generate a referral code.
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── Referral tree ─────────────────────────────────────── */}
      {treeData?.children?.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <GitBranch size={18} className="text-blue-600" />
            <h3 className="font-semibold text-gray-800">My Referral Tree</h3>
          </div>
          <div className="space-y-1">
            {treeData.children.map((c: any) => renderTreeNode(c))}
          </div>
        </div>
      )}

      {/* ── Edit Profile modal ────────────────────────────────── */}
      <Modal open={editModal} onClose={() => setEditModal(false)} title="Edit Profile" size="lg">
        <div className="grid grid-cols-2 gap-4">
          {[
            { key: 'full_name', label: 'Full Name' },
            { key: 'mobile', label: 'Mobile' },
            { key: 'street', label: 'Street' },
            { key: 'address', label: 'Address' },
            { key: 'primary_contact', label: 'Primary Contact' },
          ].map(({ key, label }) => (
            <Input key={key} label={label}
              value={form[key] ?? (profile as any)?.[key] ?? ''}
              onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))} />
          ))}
        </div>
        <div className="flex gap-2 justify-end mt-4">
          <Button variant="secondary" onClick={() => setEditModal(false)}>Cancel</Button>
          <Button loading={updateMutation.isPending} onClick={() => updateMutation.mutate()}>
            Save Changes
          </Button>
        </div>
      </Modal>

      {/* ── Change Password modal ─────────────────────────────── */}
      <Modal open={pwModal} onClose={() => setPwModal(false)} title="Change Password">
        <div className="space-y-3">
          {(['old_password', 'new_password', 'confirm_password'] as const).map(k => (
            <Input key={k} label={k.replace(/_/g, ' ')} type="password"
              value={pwForm[k]}
              onChange={e => setPwForm(p => ({ ...p, [k]: e.target.value }))} />
          ))}
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setPwModal(false)}>Cancel</Button>
            <Button loading={pwMutation.isPending} onClick={() => pwMutation.mutate()}>
              Update Password
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}