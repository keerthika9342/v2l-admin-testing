import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { geoApi } from '../../api/geo'
import { Table } from '../../components/ui/Table'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Plus, Trash2, Edit2 } from 'lucide-react'

type Tab = 'countries' | 'states' | 'districts' | 'zones' | 'revenueDivisions' | 'taluks' | 'villages' | 'areas'

export const GeoPage: React.FC = () => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('countries')
  const [modal, setModal] = useState<{ type: 'create' | 'edit'; data?: any } | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const [filterState, setFilterState] = useState('')
  const [filterDistrict, setFilterDistrict] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null)
  const [filterDivision, setFilterDivision] = useState('')
  const [filterTaluk, setFilterTaluk] = useState('')

  const countries = useQuery({ queryKey: ['countries'], queryFn: () => geoApi.getCountries().then(r => r.data) })
  const states = useQuery({ queryKey: ['states'], queryFn: () => geoApi.getStates().then(r => r.data) })
  const districts = useQuery({ queryKey: ['districts', filterState], queryFn: () => geoApi.getDistricts(filterState ? +filterState : undefined).then(r => r.data) })
  const areas = useQuery({ queryKey: ['areas', filterDistrict], queryFn: () => geoApi.getAreas(filterDistrict ? { district: filterDistrict } : undefined).then(r => r.data) })
  const allDistricts = useQuery({ queryKey: ['all-districts'], queryFn: () => geoApi.getEveryDistrict().then(r => r.data), enabled: tab === 'zones' })
  const zones = useQuery({ queryKey: ['cricket-zones'], queryFn: () => geoApi.getCricketZones().then(r => r.data) })
  const revenueDivisions = useQuery({ queryKey: ['revenueDivisions', filterDistrict], queryFn: () => geoApi.getRevenueDivisions(filterDistrict ? { district: filterDistrict } : undefined).then(r => r.data) })
  const taluks = useQuery({ queryKey: ['taluks', filterDivision, filterDistrict], queryFn: () => geoApi.getTaluks(filterDivision ? { revenue_division: filterDivision } : filterDistrict ? { district: filterDistrict } : undefined).then(r => r.data) })
  const villages = useQuery({ queryKey: ['villages', filterTaluk, filterDivision, filterDistrict], queryFn: () => geoApi.getVillages(filterTaluk ? { taluk: filterTaluk } : filterDivision ? { revenue_division: filterDivision } : filterDistrict ? { district: filterDistrict } : undefined).then(r => r.data) })

  const openCreate = () => { setForm({}); setModal({ type: 'create' }) }
  const openEdit = (data: any) => { setForm(data); setModal({ type: 'edit', data }) }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (tab === 'countries') return modal?.type === 'create' ? geoApi.createCountry(form) : geoApi.updateCountry(modal!.data.id, form)
      if (tab === 'states') return modal?.type === 'create' ? geoApi.createState(form) : geoApi.updateState(modal!.data.id, form)
      if (tab === 'districts') return modal?.type === 'create' ? geoApi.createDistrict(form) : geoApi.updateDistrict(modal!.data.id, form)
      if (tab === 'zones') {
        const payload = { name: form.name, is_active: form.is_active ?? true, districts: (Array.isArray(form.districts) ? form.districts : []).map(Number) }
        return modal?.type === 'create' ? geoApi.createCricketZone(payload) : geoApi.updateCricketZone(modal!.data.id, payload)
      }
      if (tab === 'revenueDivisions') return modal?.type === 'create' ? geoApi.createRevenueDivision(form) : geoApi.updateRevenueDivision(modal!.data.id, form)
      if (tab === 'taluks') return modal?.type === 'create' ? geoApi.createTaluk(form) : geoApi.updateTaluk(modal!.data.id, form)
      if (tab === 'villages') return modal?.type === 'create' ? geoApi.createVillage(form) : geoApi.updateVillage(modal!.data.id, form)
      return modal?.type === 'create' ? geoApi.createArea(form) : geoApi.updateArea(modal!.data.id, form)
    },
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: [tab] }); setModal(null) },
    onError: (e: any) => toast.error(JSON.stringify(e.response?.data) || 'Error'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => {
      if (tab === 'countries') return geoApi.deleteCountry(id)
      if (tab === 'states') return geoApi.deleteState(id)
      if (tab === 'districts') return geoApi.deleteDistrict(id)
      if (tab === 'zones') return geoApi.deleteCricketZone(id)
      if (tab === 'revenueDivisions') return geoApi.deleteRevenueDivision(id)
      if (tab === 'taluks') return geoApi.deleteTaluk(id)
      if (tab === 'villages') return geoApi.deleteVillage(id)
      return geoApi.deleteArea(id)
    },
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: [tab] }); setConfirmDelete(null) },
    onError: () => toast.error('Cannot delete — it may have dependencies'),
  })

  const f = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(p => ({ ...p, [k]: e.target.value }))

  const tabData: Record<Tab, any[]> = {
    countries: countries.data?.results ?? countries.data ?? [],
    states: states.data?.results ?? states.data ?? [],
    districts: districts.data?.results ?? districts.data ?? [],
    zones: zones.data?.results ?? zones.data ?? [],
    revenueDivisions: revenueDivisions.data?.results ?? revenueDivisions.data ?? [],
    taluks: taluks.data?.results ?? taluks.data ?? [],
    villages: villages.data?.results ?? villages.data ?? [],
    areas: areas.data?.results ?? areas.data ?? [],
  }

  const actionCol = (row: any) => (
    <div className="flex gap-2">
      <button onClick={() => openEdit(row)} className="p-1 text-gray-500 hover:text-blue-600"><Edit2 size={14} /></button>
      <button onClick={() => setConfirmDelete({ id: row.id, name: row.name })} className="p-1 text-gray-500 hover:text-red-600"><Trash2 size={14} /></button>
    </div>
  )

  const statusCol = (row: any) => <Badge label={row.is_active ? t('common.active') : t('common.inactive')} variant={row.is_active ? 'green' : 'red'} />

  const cols: Record<Tab, any[]> = {
    countries: [
      { key: 'name', header: t('common.name') },
      { key: 'code', header: t('common.code') },
      { key: 'is_active', header: t('common.status'), render: statusCol },
      { key: 'actions', header: '', render: actionCol },
    ],
    states: [
      { key: 'name', header: t('common.name') },
      { key: 'code', header: t('common.code') },
      { key: 'country_name', header: 'Country' },
      { key: 'is_active', header: t('common.status'), render: statusCol },
      { key: 'actions', header: '', render: actionCol },
    ],
    districts: [
      { key: 'name', header: t('common.name') },
      { key: 'code', header: t('common.code') },
      { key: 'state_name', header: 'State' },
      { key: 'is_active', header: t('common.status'), render: statusCol },
      { key: 'actions', header: '', render: actionCol },
    ],
    zones: [
      { key: 'name', header: 'Zone' },
      { key: 'district_names', header: 'Districts', render: (r: any) => (r.district_names ?? []).join(', ') || 'Not assigned' },
      { key: 'is_active', header: t('common.status'), render: statusCol },
      { key: 'actions', header: '', render: actionCol },
    ],
    revenueDivisions: [
      { key: 'name', header: 'Revenue Division' },
      { key: 'district_name', header: 'District' },
      { key: 'is_active', header: t('common.status'), render: statusCol },
      { key: 'actions', header: '', render: actionCol },
    ],
    taluks: [
      { key: 'name', header: 'Taluk' },
      { key: 'revenue_division_name', header: 'Revenue Division' },
      { key: 'district_name', header: 'District' },
      { key: 'is_active', header: t('common.status'), render: statusCol },
      { key: 'actions', header: '', render: actionCol },
    ],
    villages: [
      { key: 'name', header: 'Village' },
      { key: 'taluk_name', header: 'Taluk' },
      { key: 'revenue_division_name', header: 'Revenue Division' },
      { key: 'district_name', header: 'District' },
      { key: 'is_active', header: t('common.status'), render: statusCol },
      { key: 'actions', header: '', render: actionCol },
    ],
    areas: [
      { key: 'name', header: t('common.name') },
      { key: 'pin_code', header: t('geo.pinCode') },
      { key: 'district_name', header: 'District' },
      { key: 'village_name', header: 'Cricket Village', render: (r: any) => r.village_name || 'Not mapped' },
      { key: 'state_name', header: 'State' },
      { key: 'has_leader', header: 'Has Leader', render: (r: any) => <Badge label={r.has_leader ? 'Yes' : 'No'} variant={r.has_leader ? 'green' : 'gray'} /> },
      { key: 'is_active', header: t('common.status'), render: statusCol },
      { key: 'actions', header: '', render: actionCol },
    ],
  }

  const tabs: Tab[] = ['countries', 'states', 'districts', 'zones', 'revenueDivisions', 'taluks', 'villages', 'areas']

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">{t('geo.title')}</h1>
        <Button onClick={openCreate}><Plus size={16} /> {t('common.create')}</Button>
      </div>

      <div className="flex gap-1 mb-4 bg-gray-100 p-1 rounded-lg w-fit">
        {tabs.map(tb => (
          <button key={tb} onClick={() => setTab(tb)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors
              ${tab === tb ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
            {({ countries: 'Countries', states: 'States', districts: 'Districts', zones: 'Cricket Zones', revenueDivisions: 'Revenue Divisions', taluks: 'Taluks', villages: 'Villages', areas: 'Areas' } as Record<Tab,string>)[tb]}
          </button>
        ))}
      </div>

      {tab === 'districts' && (
        <Select className="mb-4 max-w-xs" value={filterState} onChange={e => setFilterState(e.target.value)}
          options={(states.data?.results ?? states.data ?? []).map((s: any) => ({ value: s.id, label: s.name }))}
          placeholder="Filter by state" />
      )}
      {(tab === 'revenueDivisions' || tab === 'taluks' || tab === 'villages') && (
        <Select className="mb-4 max-w-xs" value={filterDistrict} onChange={e => { setFilterDistrict(e.target.value); setFilterDivision(''); setFilterTaluk('') }}
          options={(districts.data?.results ?? districts.data ?? []).map((d: any) => ({ value: d.id, label: d.name }))}
          placeholder="Filter by district" />
      )}
      {(tab === 'taluks' || tab === 'villages') && (
        <Select className="mb-4 max-w-xs" value={filterDivision} onChange={e => { setFilterDivision(e.target.value); setFilterTaluk('') }}
          options={(revenueDivisions.data?.results ?? revenueDivisions.data ?? []).map((d: any) => ({ value: d.id, label: d.name }))}
          placeholder="Filter by revenue division" />
      )}
      {tab === 'villages' && (
        <Select className="mb-4 max-w-xs" value={filterTaluk} onChange={e => setFilterTaluk(e.target.value)}
          options={(taluks.data?.results ?? taluks.data ?? []).map((d: any) => ({ value: d.id, label: d.name }))}
          placeholder="Filter by taluk" />
      )}
      {tab === 'areas' && (
        <Select className="mb-4 max-w-xs" value={filterDistrict} onChange={e => setFilterDistrict(e.target.value)}
          options={(districts.data?.results ?? districts.data ?? []).map((d: any) => ({ value: d.id, label: d.name }))}
          placeholder="Filter by district" />
      )}

      <Table columns={cols[tab]} data={tabData[tab]} loading={countries.isLoading || states.isLoading || districts.isLoading || zones.isLoading || revenueDivisions.isLoading || taluks.isLoading || villages.isLoading || areas.isLoading} />

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.type === 'create' ? t('common.create') : t('common.edit')}>
        <div className="space-y-3">
          <Input label={t('common.name')} value={form.name ?? ''} onChange={f('name')} />
          {(['countries','states','districts','villages'] as Tab[]).includes(tab) && <Input label={t('common.code')} value={form.code ?? ''} onChange={f('code')} />}
          {tab === 'areas' && <Input label={t('geo.pinCode')} value={form.pin_code ?? ''} onChange={f('pin_code')} />}
          {tab === 'states' && (
            <Select label="Country" value={form.country ?? ''} onChange={f('country')}
              options={(countries.data?.results ?? countries.data ?? []).map((c: any) => ({ value: c.id, label: c.name }))}
              placeholder="Select country" />
          )}
          {tab === 'districts' && (
            <Select label="State" value={form.state ?? ''} onChange={f('state')}
              options={(states.data?.results ?? states.data ?? []).map((s: any) => ({ value: s.id, label: s.name }))}
              placeholder="Select state" />
          )}
          {tab === 'zones' && (
            <div>
              <p className="text-sm font-medium text-gray-700 mb-1">Districts in this zone <span className="text-xs text-gray-400">(a district can be in only one zone)</span></p>
              <div className="grid grid-cols-2 gap-1 max-h-64 overflow-y-auto border border-gray-200 rounded-lg p-2">
                {(allDistricts.data ?? []).map((d: any) => {
                  const picked: number[] = Array.isArray(form.districts) ? (form.districts as unknown as number[]) : []
                  return (
                    <label key={d.id} className="flex items-center gap-2 text-sm text-gray-700">
                      <input type="checkbox" checked={picked.includes(d.id)}
                        onChange={e => setForm({ ...form, districts: (e.target.checked ? [...picked, d.id] : picked.filter(x => x !== d.id)) as unknown as string })} />
                      {d.name}
                    </label>
                  )
                })}
              </div>
            </div>
          )}
          {tab === 'revenueDivisions' && (
            <Select label="District" value={form.district ?? ''} onChange={f('district')}
              options={(districts.data?.results ?? districts.data ?? []).map((d: any) => ({ value: d.id, label: d.name }))} placeholder="Select district" />
          )}
          {tab === 'taluks' && (
            <Select label="Revenue Division" value={form.revenue_division ?? ''} onChange={f('revenue_division')}
              options={(revenueDivisions.data?.results ?? revenueDivisions.data ?? []).map((d: any) => ({ value: d.id, label: `${d.name} — ${d.district_name}` }))} placeholder="Select revenue division" />
          )}
          {tab === 'villages' && (
            <Select label="Taluk" value={form.taluk ?? ''} onChange={f('taluk')}
              options={(taluks.data?.results ?? taluks.data ?? []).map((d: any) => ({ value: d.id, label: `${d.name} — ${d.district_name}` }))} placeholder="Select taluk" />
          )}
          {tab === 'areas' && (
            <Select label="District" value={form.district ?? ''} onChange={f('district')}
              options={(districts.data?.results ?? districts.data ?? []).map((d: any) => ({ value: d.id, label: d.name }))}
              placeholder="Select district" />
          )}
          {tab === 'areas' && (
            <Select label="Cricket Village (optional)" value={form.village ?? ''} onChange={f('village')}
              options={(villages.data?.results ?? villages.data ?? []).filter((v: any) => !form.district || String(v.district_id) === String(form.district)).map((v: any) => ({ value: v.id, label: `${v.name} — ${v.taluk_name}` }))}
              placeholder="Map this area to an official village" />
          )}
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
        title="Delete record"
        message={confirmDelete ? `Are you sure you want to delete "${confirmDelete.name}"? This action cannot be undone.` : 'Are you sure you want to delete this record?'}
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
