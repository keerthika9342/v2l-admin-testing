import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { servicesApi } from '../../api/services'
import { Table } from '../../components/ui/Table'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Plus, Trash2, Edit2 } from 'lucide-react'

type Tab = 'departments' | 'services'

export const ServicesPage: React.FC = () => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('departments')
  const [modal, setModal] = useState<{ type: 'create' | 'edit'; data?: any } | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null)

  const depts = useQuery({ queryKey: ['departments'], queryFn: () => servicesApi.getDepartments().then(r => r.data) })
  const svcs = useQuery({ queryKey: ['services'], queryFn: () => servicesApi.getServices().then(r => r.data) })

  const f = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(p => ({ ...p, [k]: e.target.value }))

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (tab === 'departments') return modal?.type === 'create' ? servicesApi.createDepartment(form) : servicesApi.updateDepartment(modal!.data.id, form)
      return modal?.type === 'create' ? servicesApi.createService(form) : servicesApi.updateService(modal!.data.id, form)
    },
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: [tab] }); setModal(null) },
    onError: (e: any) => toast.error(JSON.stringify(e.response?.data) || 'Error'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => tab === 'departments' ? servicesApi.deleteDepartment(id) : servicesApi.deleteService(id),
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: [tab] }); setConfirmDelete(null) },
    onError: () => toast.error('Cannot delete — has dependencies'),
  })

  const statusBadge = (row: any) => <Badge label={row.is_active ? t('common.active') : t('common.inactive')} variant={row.is_active ? 'green' : 'red'} />
  const actionCol = (row: any) => (
    <div className="flex gap-2">
      <button onClick={() => { setForm(row); setModal({ type: 'edit', data: row }) }} className="p-1 text-gray-500 hover:text-blue-600"><Edit2 size={14} /></button>
      <button onClick={() => setConfirmDelete({ id: row.id, name: row.name })} className="p-1 text-gray-500 hover:text-red-600"><Trash2 size={14} /></button>
    </div>
  )

  const deptList = depts.data?.results ?? depts.data ?? []
  const svcList = svcs.data?.results ?? svcs.data ?? []

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">{t('services.title')}</h1>
        <Button onClick={() => { setForm({}); setModal({ type: 'create' }) }}><Plus size={16} /> {t('common.create')}</Button>
      </div>

      <div className="flex gap-1 mb-4 bg-gray-100 p-1 rounded-lg w-fit">
        {(['departments', 'services'] as Tab[]).map(tb => (
          <button key={tb} onClick={() => setTab(tb)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${tab === tb ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600'}`}>
            {t(`services.${tb}`)}
          </button>
        ))}
      </div>

      {tab === 'departments' ? (
        <Table columns={[
          { key: 'name', header: t('common.name') },
          { key: 'code', header: t('common.code') },
          { key: 'description', header: 'Description' },
          { key: 'is_active', header: t('common.status'), render: statusBadge },
          { key: 'actions', header: '', render: actionCol },
        ]} data={deptList} loading={depts.isLoading} />
      ) : (
        <Table columns={[
          { key: 'name', header: t('common.name') },
          { key: 'code', header: t('common.code') },
          { key: 'department_name', header: 'Department' },
          { key: 'scope', header: 'Ticket Type', render: (r: any) => (
            <Badge label={r.scope === 'self' ? 'Self' : r.scope === 'both' ? 'Both' : 'General'}
              variant={r.scope === 'self' ? 'yellow' : r.scope === 'both' ? 'blue' : 'gray'} />
          )},
          { key: 'sla_days', header: t('services.slaDays'), render: (r: any) => `${r.sla_days} days` },
          { key: 'is_active', header: t('common.status'), render: statusBadge },
          { key: 'actions', header: '', render: actionCol },
        ]} data={svcList} loading={svcs.isLoading} />
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.type === 'create' ? t('common.create') : t('common.edit')}>
        <div className="space-y-3">
          <Input label={t('common.name')} value={form.name ?? ''} onChange={f('name')} />
          <Input label={t('common.code')} value={form.code ?? ''} onChange={f('code')} />
          {tab === 'services' && (
            <>
              <Select label="Department" value={form.department ?? ''} onChange={f('department')}
                options={deptList.map((d: any) => ({ value: d.id, label: d.name }))} placeholder="Select department" />
              <Select label="Ticket Type" value={form.scope ?? 'general'} onChange={f('scope')}
                options={[
                  { value: 'general', label: 'General — any member can pick it up and solve it' },
                  { value: 'self', label: 'Self — the raiser selects one member to work with directly' },
                  { value: 'both', label: 'Both — available for either kind of ticket' },
                ]} />
              <Input label={t('services.slaDays')} type="number" value={form.sla_days ?? ''} onChange={f('sla_days')} />
            </>
          )}
          <Input label="Description" value={form.description ?? ''} onChange={f('description')} />
          <Select label={t('common.status')} value={form.is_active ?? 'true'} onChange={f('is_active')}
            options={[{ value: 'true', label: t('common.active') }, { value: 'false', label: t('common.inactive') }]} />
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setModal(null)}>{t('common.cancel')}</Button>
            <Button loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>{t('common.save')}</Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete item"
        message={confirmDelete ? `Are you sure you want to delete "${confirmDelete.name}"? This action cannot be undone.` : 'Are you sure you want to delete this item?'}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return
          deleteMutation.mutate(confirmDelete.id)
        }}
        loading={deleteMutation.isPending}
      />
    </div>
  )
}
