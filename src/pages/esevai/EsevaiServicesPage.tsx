import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { esevaiApi } from '../../api/esevai'
import { Table } from '../../components/ui/Table'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import type { ESevaiCategory, ESevaiService, ESevaiRequiredDocument, ESevaiApplicationStep } from '../../types'
import { Plus, Trash2, Edit2, FileText, QrCode, BookOpen } from 'lucide-react'
import { extractError } from '../../utils/apiError'

type Tab = 'categories' | 'services'

export const EsevaiServicesPage: React.FC = () => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('services')

  const [catModal, setCatModal] = useState<{ type: 'create' | 'edit'; data?: any } | null>(null)
  const [catForm, setCatForm] = useState<Record<string, any>>({})
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; type: 'category' | 'service' | 'document' | 'step'; name: string } | null>(null)

  const [svcModal, setSvcModal] = useState<{ type: 'create' | 'edit'; data?: ESevaiService } | null>(null)
  const [svcForm, setSvcForm] = useState<Record<string, any>>({})
  const [qrFile, setQrFile] = useState<File | null>(null)

  const [docsModal, setDocsModal] = useState<ESevaiService | null>(null)
  const [docForm, setDocForm] = useState<Record<string, any>>({})
  const [editingDocId, setEditingDocId] = useState<number | null>(null)

  const [stepsModal, setStepsModal] = useState<ESevaiService | null>(null)
  const [stepForm, setStepForm] = useState<Record<string, any>>({})
  const [stepImage, setStepImage] = useState<File | null>(null)
  const [editingStepId, setEditingStepId] = useState<number | null>(null)
  const [stepEditorOpen, setStepEditorOpen] = useState(false)

  const categories = useQuery({
    queryKey: ['esevai-categories'],
    queryFn: () => esevaiApi.getCategories().then(r => r.data),
  })
  const services = useQuery({
    queryKey: ['esevai-services'],
    queryFn: () => esevaiApi.getServices().then(r => r.data),
  })
  const docsQuery = useQuery({
    queryKey: ['esevai-docs', docsModal?.id],
    queryFn: () => esevaiApi.getDocuments(docsModal!.id).then(r => r.data),
    enabled: !!docsModal,
  })
  const stepsQuery = useQuery({
    queryKey: ['esevai-steps', stepsModal?.id],
    queryFn: () => esevaiApi.getSteps(stepsModal!.id).then(r => r.data),
    enabled: !!stepsModal,
  })

  const catList: ESevaiCategory[] = categories.data?.results ?? categories.data ?? []
  const svcList: ESevaiService[] = services.data?.results ?? services.data ?? []
  const docList: ESevaiRequiredDocument[] = docsQuery.data?.results ?? docsQuery.data ?? []
  const stepList: ESevaiApplicationStep[] = stepsQuery.data?.results ?? stepsQuery.data ?? []

  // ── Category CRUD ──────────────────────────────────────────────────────
  const catSave = useMutation({
    mutationFn: () =>
      catModal?.type === 'create'
        ? esevaiApi.createCategory(catForm)
        : esevaiApi.updateCategory(catModal!.data.id, catForm),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['esevai-categories'] }); setCatModal(null) },
    onError: (e: any) => toast.error(extractError(e, 'Error saving category')),
  })
  const catDelete = useMutation({
    mutationFn: (id: number) => esevaiApi.deleteCategory(id),
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['esevai-categories'] }); setConfirmDelete(null) },
    onError: () => toast.error('Cannot delete — category has services attached'),
  })

  // ── Service CRUD ───────────────────────────────────────────────────────
  const buildServiceFormData = () => {
    const fd = new FormData()
    Object.entries(svcForm).forEach(([k, v]) => {
      if (v !== undefined && v !== null) fd.append(k, String(v))
    })
    if (qrFile) fd.append('payment_qr_code', qrFile)
    return fd
  }

  const svcSave = useMutation({
    mutationFn: () => {
      const fd = buildServiceFormData()
      return svcModal?.type === 'create' ? esevaiApi.createService(fd) : esevaiApi.updateService(svcModal!.data!.id, fd)
    },
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['esevai-services'] }); setSvcModal(null); setQrFile(null) },
    onError: (e: any) => toast.error(extractError(e, 'Error saving service')),
  })
  const svcDelete = useMutation({
    mutationFn: (id: number) => esevaiApi.deleteService(id),
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['esevai-services'] }); setConfirmDelete(null) },
    onError: () => toast.error('Cannot delete — service has applications attached. Deactivate it instead.'),
  })

  // ── Required document CRUD ─────────────────────────────────────────────
  const docSave = useMutation({
    mutationFn: () =>
      editingDocId
        ? esevaiApi.updateDocument(editingDocId, docForm)
        : esevaiApi.addDocument(docsModal!.id, docForm),
    onSuccess: () => {
      toast.success('Document saved')
      qc.invalidateQueries({ queryKey: ['esevai-docs', docsModal?.id] })
      qc.invalidateQueries({ queryKey: ['esevai-services'] })
      setDocForm({}); setEditingDocId(null)
    },
    onError: (e: any) => toast.error(extractError(e, 'Error saving document')),
  })
  const docDelete = useMutation({
    mutationFn: (id: number) => esevaiApi.deleteDocument(id),
    onSuccess: () => {
      toast.success('Document removed')
      qc.invalidateQueries({ queryKey: ['esevai-docs', docsModal?.id] })
      qc.invalidateQueries({ queryKey: ['esevai-services'] })
      setConfirmDelete(null)
    },
  })

  const buildStepFormData = () => {
    const fd = new FormData()
    Object.entries(stepForm).forEach(([key, value]) => {
      if (value !== undefined && value !== null) fd.append(key, String(value))
    })
    if (stepImage) fd.append('image', stepImage)
    return fd
  }
  const stepSave = useMutation({
    mutationFn: () => editingStepId
      ? esevaiApi.updateStep(editingStepId, buildStepFormData())
      : esevaiApi.addStep(stepsModal!.id, buildStepFormData()),
    onSuccess: () => {
      toast.success('Guide step saved')
      qc.invalidateQueries({ queryKey: ['esevai-steps', stepsModal?.id] })
      setStepForm({}); setStepImage(null); setEditingStepId(null); setStepEditorOpen(false)
    },
    onError: (e: any) => toast.error(extractError(e, 'Error saving guide step')),
  })
  const stepDelete = useMutation({
    mutationFn: (id: number) => esevaiApi.deleteStep(id),
    onSuccess: () => {
      toast.success('Guide step deleted')
      qc.invalidateQueries({ queryKey: ['esevai-steps', stepsModal?.id] })
      setConfirmDelete(null)
    },
    onError: (e: any) => toast.error(extractError(e, 'Error deleting guide step')),
  })

  const statusBadge = (row: any) => <Badge label={row.is_active ? 'Active' : 'Inactive'} variant={row.is_active ? 'green' : 'red'} />

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">E-Sevai Services</h1>
        <Button onClick={() => {
          if (tab === 'categories') { setCatForm({ is_active: 'true' }); setCatModal({ type: 'create' }) }
          else { setSvcForm({ is_active: 'true', payment_required: 'false', service_fee: '0' }); setQrFile(null); setSvcModal({ type: 'create' }) }
        }}>
          <Plus size={16} /> {t('common.create')}
        </Button>
      </div>

      <div className="flex gap-1 mb-4 bg-gray-100 p-1 rounded-lg w-fit">
        {(['services', 'categories'] as Tab[]).map(tb => (
          <button key={tb} onClick={() => setTab(tb)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors capitalize ${tab === tb ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600'}`}>
            {tb}
          </button>
        ))}
      </div>

      {tab === 'categories' ? (
        <Table columns={[
          { key: 'name', header: 'Name' },
          { key: 'description', header: 'Description' },
          { key: 'service_count', header: 'Services' },
          { key: 'is_active', header: 'Status', render: statusBadge },
          {
            key: 'actions', header: '', render: (row: ESevaiCategory) => (
              <div className="flex gap-2">
                <button onClick={() => { setCatForm(row); setCatModal({ type: 'edit', data: row }) }} className="p-1 text-gray-500 hover:text-blue-600"><Edit2 size={14} /></button>
                <button onClick={() => setConfirmDelete({ id: row.id, type: 'category', name: row.name })} className="p-1 text-gray-500 hover:text-red-600"><Trash2 size={14} /></button>
              </div>
            ),
          },
        ]} data={catList} loading={categories.isLoading} />
      ) : (
        <Table columns={[
          { key: 'name', header: 'Service' },
          { key: 'category_name', header: 'Category' },
          { key: 'service_fee', header: 'Fee', render: (r: ESevaiService) => r.payment_required ? `₹${r.service_fee}` : 'Free' },
          { key: 'processing_time', header: 'Processing Time' },
          { key: 'document_count', header: 'Documents' },
          { key: 'is_active', header: 'Status', render: statusBadge },
          {
            key: 'actions', header: '', render: (row: ESevaiService) => (
              <div className="flex gap-2">
                <button onClick={() => setStepsModal(row)} title="Manage application guide" className="p-1 text-gray-500 hover:text-emerald-600"><BookOpen size={14} /></button>
                <button onClick={() => setDocsModal(row)} title="Manage documents" className="p-1 text-gray-500 hover:text-indigo-600"><FileText size={14} /></button>
                <button onClick={() => { setSvcForm(row); setQrFile(null); setSvcModal({ type: 'edit', data: row }) }} className="p-1 text-gray-500 hover:text-blue-600"><Edit2 size={14} /></button>
                <button onClick={() => setConfirmDelete({ id: row.id, type: 'service', name: row.name })} className="p-1 text-gray-500 hover:text-red-600"><Trash2 size={14} /></button>
              </div>
            ),
          },  
        ]} data={svcList} loading={services.isLoading} />
      )}

      {/* Category modal */}
      <Modal open={!!catModal} onClose={() => setCatModal(null)} title={catModal?.type === 'create' ? 'Create Category' : 'Edit Category'}>
        <div className="space-y-3">
          <Input label="Name" value={catForm.name ?? ''} onChange={e => setCatForm(p => ({ ...p, name: e.target.value }))} />
          <Input label="Description" value={catForm.description ?? ''} onChange={e => setCatForm(p => ({ ...p, description: e.target.value }))} />
          <Select label="Status" value={catForm.is_active ?? 'true'} onChange={e => setCatForm(p => ({ ...p, is_active: e.target.value }))}
            options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }]} />
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setCatModal(null)}>Cancel</Button>
            <Button loading={catSave.isPending} onClick={() => catSave.mutate()}>Save</Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmDelete}
        title={confirmDelete?.type === 'service' ? 'Delete service' : confirmDelete?.type === 'category' ? 'Delete category' : confirmDelete?.type === 'document' ? 'Delete document' : 'Delete guide step'}
        message={confirmDelete ? `Are you sure you want to delete "${confirmDelete.name}"? This action cannot be undone.` : 'Are you sure you want to delete this item?'}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return
          if (confirmDelete.type === 'service') svcDelete.mutate(confirmDelete.id)
          else if (confirmDelete.type === 'category') catDelete.mutate(confirmDelete.id)
          else if (confirmDelete.type === 'document') docDelete.mutate(confirmDelete.id)
          else stepDelete.mutate(confirmDelete.id)
        }}
        loading={confirmDelete?.type === 'service' ? svcDelete.isPending : confirmDelete?.type === 'category' ? catDelete.isPending : confirmDelete?.type === 'document' ? docDelete.isPending : stepDelete.isPending}
      />

      {/* Service modal */}
      <Modal open={!!svcModal} onClose={() => setSvcModal(null)} title={svcModal?.type === 'create' ? 'Create Service' : 'Edit Service'} size="lg">
        <div className="space-y-3">
          <Input label="Service Name" value={svcForm.name ?? ''} onChange={e => setSvcForm(p => ({ ...p, name: e.target.value }))} />
          <Select label="Category" value={svcForm.category ?? ''} onChange={e => setSvcForm(p => ({ ...p, category: e.target.value }))}
            options={catList.map(c => ({ value: c.id, label: c.name }))} placeholder="Select category" />
          <Input label="Short Description (for service cards)" value={svcForm.short_description ?? ''} onChange={e => setSvcForm(p => ({ ...p, short_description: e.target.value }))} />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Full Description</label>
            <textarea rows={3} className="border rounded-lg px-3 py-2 text-sm border-gray-300"
              value={svcForm.description ?? ''} onChange={e => setSvcForm(p => ({ ...p, description: e.target.value }))} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Service Fee (₹)" type="number" value={svcForm.service_fee ?? '0'} onChange={e => setSvcForm(p => ({ ...p, service_fee: e.target.value }))} />
            <Input label="Processing Time" placeholder="e.g. 3-5 working days" value={svcForm.processing_time ?? ''} onChange={e => setSvcForm(p => ({ ...p, processing_time: e.target.value }))} />
          </div>
          <Select label="Payment Required?" value={svcForm.payment_required ?? 'false'} onChange={e => setSvcForm(p => ({ ...p, payment_required: e.target.value }))}
            options={[{ value: 'false', label: 'No' }, { value: 'true', label: 'Yes' }]} />
          {svcForm.payment_required === 'true' || svcForm.payment_required === true ? (
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700 flex items-center gap-1"><QrCode size={14} /> Payment QR Code</label>
              <input type="file" accept="image/*" onChange={e => setQrFile(e.target.files?.[0] ?? null)} className="text-sm" />
              {svcForm.payment_qr_code_url && !qrFile && (
                <img src={svcForm.payment_qr_code_url} alt="Current QR" className="w-20 h-20 object-contain border rounded mt-1" />
              )}
            </div>
          ) : null}
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Instructions</label>
            <textarea rows={2} className="border rounded-lg px-3 py-2 text-sm border-gray-300"
              value={svcForm.instructions ?? ''} onChange={e => setSvcForm(p => ({ ...p, instructions: e.target.value }))} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Terms & Conditions</label>
            <textarea rows={2} className="border rounded-lg px-3 py-2 text-sm border-gray-300"
              value={svcForm.terms ?? ''} onChange={e => setSvcForm(p => ({ ...p, terms: e.target.value }))} />
          </div>
          <Select label="Status" value={svcForm.is_active ?? 'true'} onChange={e => setSvcForm(p => ({ ...p, is_active: e.target.value }))}
            options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }]} />
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setSvcModal(null)}>Cancel</Button>
            <Button loading={svcSave.isPending} onClick={() => svcSave.mutate()}>Save Service</Button>
          </div>
        </div>
      </Modal>

      {/* Application guide steps modal */}
      <Modal open={!!stepsModal} onClose={() => { setStepsModal(null); setStepForm({}); setStepImage(null); setEditingStepId(null) }}
        title={`Application Guide — ${stepsModal?.name ?? ''}`} size="lg">
        <div className="space-y-4">
          {stepsQuery.isLoading ? (
            <p className="text-sm text-gray-400 text-center py-4">Loading guide steps...</p>
          ) : stepList.length === 0 ? (
            <p className="text-sm text-gray-400 text-center  py-4">No guide steps configured yet.</p>
          ) : (
            <div className="space-y-2">
              {stepList.map(step => (
                <div key={step.id} className="flex items-start justify-between gap-3 border border-gray-200 rounded-lg p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800">Step {step.step_number}: {step.title}</p>
                    <p className="text-xs text-gray-500 mt-1">{step.description}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <Badge label={step.is_active ? 'Active' : 'Inactive'} variant={step.is_active ? 'green' : 'red'} />
                      {step.image_url ? <a href={step.image_url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline">View screenshot</a> : <span className="text-xs text-gray-400">No screenshot</span>}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <button type="button" onClick={() => { setEditingStepId(step.id); setStepForm(step); setStepImage(null); setStepEditorOpen(true) }} className="p-1 text-gray-500 hover:text-blue-600" title="Edit step"><Edit2 size={14} /></button>
                    <button type="button" onClick={() => setConfirmDelete({ id: step.id, type: 'step', name: step.title })} className="p-1 text-gray-500 hover:text-red-600" title="Delete step"><Trash2 size={14} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t pt-4 flex justify-end">
            <Button onClick={() => { setEditingStepId(null); setStepForm({ step_number: stepList.length + 1, is_active: true }); setStepImage(null); setStepEditorOpen(true) }}>
              <Plus size={14} /> Add Guide Step
            </Button>
          </div>
          <div className="flex justify-end pt-2 border-t">
            <Button variant="secondary" onClick={() => { setStepsModal(null); setStepForm({}); setStepImage(null); setEditingStepId(null) }}>Close</Button>
          </div>
        </div>
      </Modal>

      <Modal open={stepEditorOpen} onClose={() => { setStepEditorOpen(false); setStepForm({}); setStepImage(null); setEditingStepId(null) }}
        title={editingStepId ? 'Edit Guide Step' : 'Add Guide Step'} size="md">
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Step Number" type="number" value={stepForm.step_number ?? ''} onChange={e => setStepForm(p => ({ ...p, step_number: e.target.value }))} />
            <Select label="Status" value={stepForm.is_active === false || stepForm.is_active === 'false' ? 'false' : 'true'} onChange={e => setStepForm(p => ({ ...p, is_active: e.target.value === 'true' }))}
              options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }]} />
          </div>
          <Input label="Step Title" value={stepForm.title ?? ''} onChange={e => setStepForm(p => ({ ...p, title: e.target.value }))} />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Step Description</label>
            <textarea rows={3} className="border rounded-lg px-3 py-2 text-sm border-gray-300" value={stepForm.description ?? ''} onChange={e => setStepForm(p => ({ ...p, description: e.target.value }))} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Important Instruction</label>
            <textarea rows={2} className="border rounded-lg px-3 py-2 text-sm border-gray-300" value={stepForm.instruction ?? ''} onChange={e => setStepForm(p => ({ ...p, instruction: e.target.value }))} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Screenshot / Step Image</label>
            <input type="file" accept="image/*" onChange={e => setStepImage(e.target.files?.[0] ?? null)} className="text-sm" />
            {stepForm.image_url && !stepImage && <img src={stepForm.image_url} alt="Current step screenshot" className="mt-2 max-h-32 rounded border object-contain" />}
            <p className="text-xs text-gray-400">Choose a new image to replace the current screenshot.</p>
          </div>
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => { setStepEditorOpen(false); setStepForm({}); setStepImage(null); setEditingStepId(null) }}>Cancel</Button>
            <Button loading={stepSave.isPending} onClick={() => stepSave.mutate()}>
              {editingStepId ? 'Update Step' : 'Add Step'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Required documents modal */}
      <Modal open={!!docsModal} onClose={() => { setDocsModal(null); setDocForm({}); setEditingDocId(null) }}
        title={`Required Documents — ${docsModal?.name ?? ''}`} size="lg">
        <div className="space-y-4">
          {docList.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">No documents configured yet.</p>
          ) : (
            <div className="space-y-2">
              {docList.map(d => (
                <div key={d.id} className="flex items-center justify-between border border-gray-200 rounded-lg p-3">
                  <div>
                    <p className="text-sm font-medium text-gray-800">{d.document_name} {d.is_required ? <Badge label="Required" variant="blue" /> : <Badge label="Optional" variant="gray" />}</p>
                    <p className="text-xs text-gray-400">{d.description} · {d.allowed_file_types} · max {d.max_file_size_mb}MB</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setEditingDocId(d.id); setDocForm(d) }} className="p-1 text-gray-500 hover:text-blue-600"><Edit2 size={14} /></button>
                    <button onClick={() => setConfirmDelete({ id: d.id, type: 'document', name: d.document_name })} className="p-1 text-gray-500 hover:text-red-600"><Trash2 size={14} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t pt-4 space-y-3">
            <h3 className="text-sm font-semibold text-gray-700">{editingDocId ? 'Edit Document' : '+ Add Another Document'}</h3>
            <Input label="Document Name" value={docForm.document_name ?? ''} onChange={e => setDocForm(p => ({ ...p, document_name: e.target.value }))} />
            <Input label="Description / Instructions" value={docForm.description ?? ''} onChange={e => setDocForm(p => ({ ...p, description: e.target.value }))} />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <Select label="Required?" value={docForm.is_required ?? true ? 'true' : 'false'} onChange={e => setDocForm(p => ({ ...p, is_required: e.target.value === 'true' }))}
                options={[{ value: 'true', label: 'Required' }, { value: 'false', label: 'Optional' }]} />
              <Input label="Allowed Types" placeholder="pdf,jpg,jpeg,png" value={docForm.allowed_file_types ?? 'pdf,jpg,jpeg,png'} onChange={e => setDocForm(p => ({ ...p, allowed_file_types: e.target.value }))} />
              <Input label="Max Size (MB)" type="number" value={docForm.max_file_size_mb ?? 5} onChange={e => setDocForm(p => ({ ...p, max_file_size_mb: e.target.value }))} />
            </div>
            <div className="flex gap-2 justify-end">
              {editingDocId && <Button variant="secondary" onClick={() => { setEditingDocId(null); setDocForm({}) }}>Cancel Edit</Button>}
              <Button loading={docSave.isPending} onClick={() => docSave.mutate()}>
                <Plus size={14} /> {editingDocId ? 'Update Document' : 'Add Document'}
              </Button>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t">
            <Button variant="secondary" onClick={() => { setDocsModal(null); setDocForm({}); setEditingDocId(null) }}>Close</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
 