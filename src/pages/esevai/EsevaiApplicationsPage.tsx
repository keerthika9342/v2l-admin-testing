import React, { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { esevaiApi } from '../../api/esevai'
import { authApi } from '../../api/auth'
import { Table } from '../../components/ui/Table'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge, statusBadgeVariant } from '../../components/ui/Badge'
import type { ESevaiApplicationListItem, ESevaiApplicationDetail } from '../../types'
import {
  Search, Eye, UserPlus, FileWarning, CheckCircle2, XCircle, Download,
  ClipboardList, CreditCard, PenTool, FileCheck,
} from 'lucide-react'
import { extractError, extractBlobError } from '../../utils/apiError'
import { DownloadFileButton } from '../../components/ui/DownloadFileButton'
import { SecureFilePreview } from '../../components/ui/SecureFilePreview'

const STATUS_OPTIONS = [
  'draft', 'submitted', 'payment_pending', 'payment_verification', 'under_review',
  'documents_required', 'document_verification', 'assigned', 'processing',
  'approved', 'rejected', 'completed', 'cancelled',
]

const fmtStatus = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

export const EsevaiApplicationsPage: React.FC = () => {
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [detailId, setDetailId] = useState<number | null>(null)
  const [editId, setEditId] = useState<number | null>(null)
  const [editModal, setEditModal] = useState(false)
  const [editForm, setEditForm] = useState({
    applicant_name: '',
    applicant_mobile: '',
    applicant_email: '',
    applicant_address: '',
    beneficiary_name: '',
    beneficiary_mobile: '',
    beneficiary_relation: '',
  })
  const [assignModal, setAssignModal] = useState(false)
  const [selectedMember, setSelectedMember] = useState('')
  const [rejectModal, setRejectModal] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [requestDocsModal, setRequestDocsModal] = useState(false)
  const [docsNote, setDocsNote] = useState('')
  const [statusModal, setStatusModal] = useState(false)
  const [newStatus, setNewStatus] = useState('')
  const [statusRemarks, setStatusRemarks] = useState('')
  const [completeModal, setCompleteModal] = useState(false)
  const [finalDoc, setFinalDoc] = useState<File | null>(null)
  const [completeRemarks, setCompleteRemarks] = useState('')
  const [docVerifyTarget, setDocVerifyTarget] = useState<number | null>(null)
  const [docVerifyStatus, setDocVerifyStatus] = useState('verified')
  const [docVerifyReason, setDocVerifyReason] = useState('')
  const [paymentVerifyModal, setPaymentVerifyModal] = useState(false)
  const [paymentVerifyStatus, setPaymentVerifyStatus] = useState('verified')
  const [paymentVerifyRemark, setPaymentVerifyRemark] = useState('')

  const list = useQuery({
    queryKey: ['esevai-applications', statusFilter, search],
    queryFn: () => esevaiApi.getApplications({
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(search ? { search } : {}),
    }).then(r => r.data),
  })

  const detail = useQuery({
    queryKey: ['esevai-application-detail', detailId],
    queryFn: () => esevaiApi.getApplication(detailId!).then(r => r.data as ESevaiApplicationDetail),
    enabled: !!detailId,
  })

  const editDetail = useQuery({
    queryKey: ['esevai-application-edit-detail', editId],
    queryFn: () => esevaiApi.getApplication(editId!).then(r => r.data as ESevaiApplicationDetail),
    enabled: !!editId && editModal,
  })

  const members = useQuery({
    queryKey: ['members-for-assign'],
    queryFn: () => authApi.getUsers({ role: 'member' }).then(r => r.data),
    enabled: assignModal,
  })

  const apps: ESevaiApplicationListItem[] = list.data?.results ?? list.data ?? []
  const memberList = members.data?.results ?? members.data ?? []

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['esevai-applications'] })
    qc.invalidateQueries({ queryKey: ['esevai-application-detail', detailId] })
  }

  useEffect(() => {
    const source = editDetail.data
    if (editModal && source) {
      setEditForm({
        applicant_name: source.applicant_name ?? '',
        applicant_mobile: source.applicant_mobile ?? '',
        applicant_email: source.applicant_email ?? '',
        applicant_address: source.applicant_address ?? '',
        beneficiary_name: source.beneficiary_name ?? '',
        beneficiary_mobile: source.beneficiary_mobile ?? '',
        beneficiary_relation: source.beneficiary_relation ?? '',
      })
    }
  }, [editModal, editDetail.data])

  const editMutation = useMutation({
    mutationFn: () => esevaiApi.updateApplication(editId!, editForm),
    onSuccess: () => {
      toast.success('Application corrected')
      invalidateAll()
      setEditModal(false)
      setEditId(null)
      setEditForm({
        applicant_name: '',
        applicant_mobile: '',
        applicant_email: '',
        applicant_address: '',
        beneficiary_name: '',
        beneficiary_mobile: '',
        beneficiary_relation: '',
      })
    },
    onError: (e: any) => toast.error(extractError(e, 'Error updating application')),
  })

  const assignMutation = useMutation({
    mutationFn: () => esevaiApi.assign(detailId!, Number(selectedMember)),
    onSuccess: () => { toast.success('Assigned'); invalidateAll(); setAssignModal(false) },
    onError: (e: any) => toast.error(extractError(e, 'Error assigning')),
  })

  const rejectMutation = useMutation({
    mutationFn: () => esevaiApi.reject(detailId!, rejectReason),
    onSuccess: (res) => {
      const updated = res.data as ESevaiApplicationDetail
      qc.setQueryData(['esevai-application-detail', detailId], updated)
      qc.setQueriesData({ queryKey: ['esevai-applications'] }, (prev: any) => {
        if (!prev) return prev

        const mapRow = (row: ESevaiApplicationListItem) =>
          row.id === updated.id
            ? {
                ...row,
                status: updated.status,
                rejection_reason: updated.rejection_reason,
              }
            : row

        if (Array.isArray(prev)) {
          return prev.map(mapRow)
        }

        if (Array.isArray(prev.results)) {
          return {
            ...prev,
            results: prev.results.map(mapRow),
          }
        }

        return prev
      })

      toast.success('Application rejected')
      invalidateAll()
      setRejectModal(false)
      setRejectReason('')
    },
    onError: (e: any) => toast.error(extractError(e, 'Error rejecting application')),
  })

  const requestDocsMutation = useMutation({
    mutationFn: () => esevaiApi.requestDocuments(detailId!, docsNote),
    onSuccess: () => { toast.success('Additional documents requested'); invalidateAll(); setRequestDocsModal(false); setDocsNote('') },
    onError: (e: any) => toast.error(extractError(e, 'Error requesting documents')),
  })

  const statusMutation = useMutation({
    mutationFn: () => esevaiApi.updateStatus(detailId!, { status: newStatus, remarks: statusRemarks }),
    onSuccess: () => { toast.success('Status updated'); invalidateAll(); setStatusModal(false); setStatusRemarks('') },
    onError: (e: any) => toast.error(extractError(e, 'Error updating status')),
  })

  const approveMutation = useMutation({
    mutationFn: () => esevaiApi.approve(detailId!),
    onSuccess: () => { toast.success('Application approved'); invalidateAll() },
    onError: (e: any) => toast.error(extractError(e, 'Error approving application')),
  })

  const completeMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      if (finalDoc) fd.append('final_document', finalDoc)
      if (completeRemarks) fd.append('remarks', completeRemarks)
      return esevaiApi.complete(detailId!, fd)
    },
    onSuccess: () => { toast.success('Application marked completed'); invalidateAll(); setCompleteModal(false); setFinalDoc(null); setCompleteRemarks('') },
    onError: (e: any) => toast.error(extractError(e, 'Error marking as completed')),
  })

  const docVerifyMutation = useMutation({
    mutationFn: () => esevaiApi.verifyDocument(detailId!, docVerifyTarget!, {
      verification_status: docVerifyStatus, rejection_reason: docVerifyReason,
    }),
    onSuccess: () => { toast.success('Document verification updated'); invalidateAll(); setDocVerifyTarget(null); setDocVerifyReason('') },
    onError: (e: any) => toast.error(extractError(e, 'Error verifying document')),
  })

  const paymentVerifyMutation = useMutation({
    mutationFn: () => esevaiApi.verifyPayment(detailId!, {
      payment_status: paymentVerifyStatus, verification_remark: paymentVerifyRemark,
    }),
    onSuccess: () => { toast.success('Payment verification updated'); invalidateAll(); setPaymentVerifyModal(false); setPaymentVerifyRemark('') },
    onError: (e: any) => toast.error(extractError(e, 'Error verifying payment')),
  })

  const downloadMutation = useMutation({
    mutationFn: (id: number) => esevaiApi.download(id),
    onSuccess: (res, id) => {
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = `esevai-${id}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    },
    onError: async (e: any) => toast.error(await extractBlobError(e, 'Error downloading application PDF')),
  })

  const d = detail.data

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h1 className="text-xl font-bold text-gray-800">E-Sevai Applications</h1>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search application #, applicant..."
              className="w-full rounded-lg border border-gray-300 py-2 pl-8 pr-3 text-sm outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <Select className="min-h-10 w-full bg-white sm:w-44" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            options={STATUS_OPTIONS.map(s => ({ value: s, label: fmtStatus(s) }))} placeholder="All statuses" />
        </div>
      </div>

      <Table<ESevaiApplicationListItem> columns={[
        { key: 'application_number', header: 'Application #' },
        { key: 'service_name', header: 'Service' },
        { key: 'applicant_full_name', header: 'Applicant' },
        { key: 'beneficiary_name', header: 'Beneficiary' },
        { key: 'assigned_member_name', header: 'Assigned Member', render: r => r.assigned_member_name || <span className="text-gray-400">Unassigned</span> },
        { key: 'status', header: 'Status', render: r => <Badge label={fmtStatus(r.status)} variant={statusBadgeVariant(r.status)} /> },
        { key: 'payment_status', header: 'Payment', render: r => <Badge label={fmtStatus(r.payment_status)} variant={r.payment_status === 'verified' ? 'green' : r.payment_status === 'rejected' ? 'red' : 'yellow'} /> },
        { key: 'created_at', header: 'Submitted', render: r => r.submitted_at ? new Date(r.submitted_at).toLocaleDateString() : '—' },
        {
          key: 'actions', header: '', render: r => (
            <div className="flex gap-2">
              <button onClick={() => setDetailId(r.id)} className="p-1 text-gray-500 hover:text-blue-600" title="View"><Eye size={16} /></button>
              <button onClick={() => {
                if (r.status === 'draft') {
                  setEditId(r.id)
                  setEditModal(true)
                } else {
                  toast('Only draft applications can be corrected', { icon: 'ℹ️' })
                }
              }} className="p-1 text-gray-500 hover:text-amber-600" title="Edit / Correct requirements">
                <PenTool size={16} />
              </button>
              <button onClick={() => downloadMutation.mutate(r.id)} className="p-1 text-gray-500 hover:text-green-600" title="Download PDF"><Download size={16} /></button>
            </div>
          ),
        },
      ]} data={apps} loading={list.isLoading} emptyMessage="No E-Sevai applications found" />

      <Modal open={editModal} onClose={() => { setEditModal(false); setEditId(null) }} title="Edit Application Requirements">
        {editDetail.isLoading ? (
          <p className="text-sm text-gray-400 text-center py-8">Loading application...</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Applicant Name" value={editForm.applicant_name} onChange={e => setEditForm({ ...editForm, applicant_name: e.target.value })} />
              <Input label="Applicant Mobile" value={editForm.applicant_mobile} onChange={e => setEditForm({ ...editForm, applicant_mobile: e.target.value })} />
              <Input label="Applicant Email" value={editForm.applicant_email} onChange={e => setEditForm({ ...editForm, applicant_email: e.target.value })} />
              <Input label="Applicant Address" value={editForm.applicant_address} onChange={e => setEditForm({ ...editForm, applicant_address: e.target.value })} />
              <Input label="Beneficiary Name" value={editForm.beneficiary_name} onChange={e => setEditForm({ ...editForm, beneficiary_name: e.target.value })} />
              <Input label="Beneficiary Mobile" value={editForm.beneficiary_mobile} onChange={e => setEditForm({ ...editForm, beneficiary_mobile: e.target.value })} />
              <Input label="Beneficiary Relation" value={editForm.beneficiary_relation} onChange={e => setEditForm({ ...editForm, beneficiary_relation: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => { setEditModal(false); setEditId(null) }}>Cancel</Button>
              <Button loading={editMutation.isPending} onClick={() => editMutation.mutate()}>Save Changes</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Detail modal */}
      <Modal open={!!detailId} onClose={() => setDetailId(null)} title={d ? `${d.application_number} — ${d.service.name}` : 'Application'} size="lg">
        {!d ? (
          <p className="text-sm text-gray-400 text-center py-8">Loading...</p>
        ) : (
          <div className="space-y-5 max-h-[70vh] overflow-y-auto">
            <div className="flex flex-wrap gap-2">
              <Badge label={fmtStatus(d.status)} variant={statusBadgeVariant(d.status)} />
              <Badge label={fmtStatus(d.payment_status)} variant={d.payment_status === 'verified' ? 'green' : d.payment_status === 'rejected' ? 'red' : 'yellow'} />
              {!d.mandatory_documents_complete && <Badge label="Documents incomplete" variant="red" />}
            </div>

            {/* Action bar */}
            <div className="flex flex-wrap gap-2 border-b border-gray-100 pb-4">
              <Button size="sm" variant="secondary" onClick={() => setAssignModal(true)}><UserPlus size={14} /> Assign Member</Button>
              <Button size="sm" variant="secondary" onClick={() => { setNewStatus(d.status); setStatusModal(true) }}><ClipboardList size={14} /> Update Status</Button>
              <Button size="sm" variant="secondary" onClick={() => setRequestDocsModal(true)}><FileWarning size={14} /> Request Documents</Button>
              {d.payment && d.payment.payment_status !== 'not_required' && (
                <Button size="sm" variant="secondary" onClick={() => setPaymentVerifyModal(true)}><CreditCard size={14} /> Verify Payment</Button>
              )}
              <Button size="sm" onClick={() => approveMutation.mutate()} loading={approveMutation.isPending}><CheckCircle2 size={14} /> Approve</Button>
              <Button size="sm" variant="danger" onClick={() => setRejectModal(true)}><XCircle size={14} /> Reject</Button>
              <Button size="sm" variant="secondary" onClick={() => setCompleteModal(true)}><FileCheck size={14} /> Mark Completed</Button>
              <Button size="sm" variant="ghost" onClick={() => downloadMutation.mutate(d.id)}><Download size={14} /> Download PDF</Button>
            </div>

            {/* Applicant / Beneficiary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-gray-50 rounded-xl p-3">
                <h3 className="text-xs font-bold uppercase text-gray-500 mb-2">Applicant</h3>
                <p className="text-sm font-medium text-gray-800">{d.applicant_name}</p>
                <p className="text-xs text-gray-500">{d.applicant_mobile} · {d.applicant_email || '—'}</p>
                <p className="text-xs text-gray-500 mt-1">{d.applicant_address || '—'}</p>
              </div>
              <div className="bg-gray-50 rounded-xl p-3">
                <h3 className="text-xs font-bold uppercase text-gray-500 mb-2">Beneficiary</h3>
                <p className="text-sm font-medium text-gray-800">{d.beneficiary_name}</p>
                <p className="text-xs text-gray-500">{d.beneficiary_mobile} · {d.beneficiary_relation}</p>
              </div>
            </div>

            {d.assigned_member && (
              <p className="text-xs text-gray-500">Assigned to <strong>{d.assigned_member.full_name}</strong> on {d.assigned_at ? new Date(d.assigned_at).toLocaleString() : '—'}</p>
            )}
            {d.additional_documents_note && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800">
                <strong>Additional documents requested:</strong> {d.additional_documents_note}
              </div>
            )}
            {d.rejection_reason && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-800">
                <strong>Rejection reason:</strong> {d.rejection_reason}
              </div>
            )}

            {/* Documents */}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Documents</h3>
              <div className="space-y-2">
                {d.documents.map(doc => (
                  <div key={doc.id} className="flex items-center justify-between border border-gray-200 rounded-lg p-2.5">
                    <div className="min-w-0">
                      <p className="text-sm text-gray-800">{doc.document_name} {doc.is_required && <span className="text-red-500">*</span>}</p>
                      {!doc.file_url && <span className="text-xs text-gray-400">Not uploaded</span>}
                      {doc.rejection_reason && <p className="text-xs text-red-500 mt-0.5">{doc.rejection_reason}</p>}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Badge label={fmtStatus(doc.verification_status)} variant={
                        doc.verification_status === 'verified' ? 'green' :
                        doc.verification_status === 'rejected' || doc.verification_status === 'reupload_required' ? 'red' :
                        doc.verification_status === 'uploaded' ? 'blue' : 'gray'
                      } />
                      {doc.uploaded_file && (
                        <>
                          <DownloadFileButton kind="document" id={doc.id} fileName={doc.file_name} sizeBytes={doc.file_size_bytes} fileWidth={doc.file_width} fileHeight={doc.file_height} />
                          <Button size="sm" variant="secondary" onClick={() => setDocVerifyTarget(doc.id)}>Verify</Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Signature */}
            {d.signature && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1"><PenTool size={14} /> Digital Signature</h3>
                <div className="flex items-center gap-3">
                  <SecureFilePreview kind="signature" id={d.signature.id} alt="signature" className="border rounded-lg bg-white h-16 object-contain" />
                  <DownloadFileButton kind="signature" id={d.signature.id} fileName={d.signature.file_name} sizeBytes={d.signature.file_size_bytes} fileWidth={d.signature.file_width} fileHeight={d.signature.file_height} variant="button" />
                </div>
              </div>
            )}

            {/* Payment */}
            {d.payment && d.payment.payment_status !== 'not_required' && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Payment</h3>
                <div className="flex items-center gap-4">
                  {d.payment.screenshot_url && (
                    <SecureFilePreview kind="payment" id={d.payment.id} alt="payment proof" className="w-20 h-20 object-cover rounded-lg border" />
                  )}
                  <div className="flex-1">
                    <p className="text-sm text-gray-800">Amount: ₹{d.payment.amount}</p>
                    <Badge label={fmtStatus(d.payment.payment_status)} variant={d.payment.payment_status === 'verified' ? 'green' : d.payment.payment_status === 'rejected' ? 'red' : 'yellow'} />
                  </div>
                  {d.payment.screenshot_url && (
                    <DownloadFileButton kind="payment" id={d.payment.id} fileName={d.payment.file_name} sizeBytes={d.payment.file_size_bytes} fileWidth={d.payment.file_width} fileHeight={d.payment.file_height} variant="button" />
                  )}
                </div>
              </div>
            )}

            {/* Final document */}
            {d.final_document_url && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-3 flex items-center justify-between">
                <p className="text-sm text-green-800 font-medium">Final document uploaded</p>
                <DownloadFileButton kind="final_document" id={d.id} fileName={d.final_document_name} sizeBytes={d.final_document_size_bytes} variant="button" label="Download" />
              </div>
            )}

            {/* Timeline */}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Timeline</h3>
              <div className="space-y-2 border-l-2 border-gray-100 pl-4">
                {d.timeline.map(tl => (
                  <div key={tl.id}>
                    <p className="text-sm text-gray-800">{tl.action}</p>
                    <p className="text-xs text-gray-400">
                      {new Date(tl.created_at).toLocaleString()} {tl.performed_by_name && `· ${tl.performed_by_name}`}
                    </p>
                    {tl.remarks && <p className="text-xs text-gray-500 italic">"{tl.remarks}"</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Assign modal */}
      <Modal open={assignModal} onClose={() => setAssignModal(false)} title="Assign to Member">
        <div className="space-y-3">
          <Select label="Member" value={selectedMember} onChange={e => setSelectedMember(e.target.value)}
            options={memberList.map((m: any) => ({ value: m.id, label: m.full_name }))} placeholder="Select a member" />
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setAssignModal(false)}>Cancel</Button>
            <Button loading={assignMutation.isPending} disabled={!selectedMember} onClick={() => assignMutation.mutate()}>Assign</Button>
          </div>
        </div>
      </Modal>

      {/* Reject modal */}
      <Modal open={rejectModal} onClose={() => setRejectModal(false)} title="Reject Application">
        <div className="space-y-3">
          <Input label="Rejection Reason" value={rejectReason} onChange={e => setRejectReason(e.target.value)} placeholder="Explain why this application is rejected..." />
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setRejectModal(false)}>Cancel</Button>
            <Button variant="danger" disabled={rejectReason.length < 5} loading={rejectMutation.isPending} onClick={() => rejectMutation.mutate()}>Reject</Button>
          </div>
        </div>
      </Modal>

      {/* Request documents modal */}
      <Modal open={requestDocsModal} onClose={() => setRequestDocsModal(false)} title="Request Additional Documents">
        <div className="space-y-3">
          <Input label="What's needed?" value={docsNote} onChange={e => setDocsNote(e.target.value)} placeholder="e.g. Please re-upload a clearer photo of your Aadhaar card" />
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setRequestDocsModal(false)}>Cancel</Button>
            <Button disabled={docsNote.length < 5} loading={requestDocsMutation.isPending} onClick={() => requestDocsMutation.mutate()}>Send Request</Button>
          </div>
        </div>
      </Modal>

      {/* Status modal */}
      <Modal open={statusModal} onClose={() => setStatusModal(false)} title="Update Application Status">
        <div className="space-y-3">
          <Select label="Status" value={newStatus} onChange={e => setNewStatus(e.target.value)}
            options={STATUS_OPTIONS.map(s => ({ value: s, label: fmtStatus(s) }))} />
          <Input label="Remarks (optional)" value={statusRemarks} onChange={e => setStatusRemarks(e.target.value)} />
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setStatusModal(false)}>Cancel</Button>
            <Button loading={statusMutation.isPending} onClick={() => statusMutation.mutate()}>Update</Button>
          </div>
        </div>
      </Modal>

      {/* Complete modal */}
      <Modal open={completeModal} onClose={() => setCompleteModal(false)} title="Mark Application as Completed">
        <div className="space-y-3">
          <p className="text-sm text-gray-500">Optionally attach the final government-issued document for the beneficiary to download.</p>
          <input type="file" accept="application/pdf,image/*" onChange={e => setFinalDoc(e.target.files?.[0] ?? null)} className="text-sm" />
          <Input label="Remarks (optional)" value={completeRemarks} onChange={e => setCompleteRemarks(e.target.value)} />
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setCompleteModal(false)}>Cancel</Button>
            <Button loading={completeMutation.isPending} onClick={() => completeMutation.mutate()}>Mark Completed</Button>
          </div>
        </div>
      </Modal>

      {/* Document verify modal */}
      <Modal open={!!docVerifyTarget} onClose={() => setDocVerifyTarget(null)} title="Verify Document">
        <div className="space-y-3">
          <Select label="Decision" value={docVerifyStatus} onChange={e => setDocVerifyStatus(e.target.value)}
            options={[
              { value: 'verified', label: 'Verified' },
              { value: 'rejected', label: 'Rejected' },
              { value: 'reupload_required', label: 'Requires Re-upload' },
            ]} />
          {docVerifyStatus !== 'verified' && (
            <Input label="Reason" value={docVerifyReason} onChange={e => setDocVerifyReason(e.target.value)} placeholder="Why is this document rejected / needs re-upload?" />
          )}
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setDocVerifyTarget(null)}>Cancel</Button>
            <Button loading={docVerifyMutation.isPending} onClick={() => docVerifyMutation.mutate()}>Submit</Button>
          </div>
        </div>
      </Modal>

      {/* Payment verify modal */}
      <Modal open={paymentVerifyModal} onClose={() => setPaymentVerifyModal(false)} title="Verify Payment">
        <div className="space-y-3">
          <Select label="Decision" value={paymentVerifyStatus} onChange={e => setPaymentVerifyStatus(e.target.value)}
            options={[{ value: 'verified', label: 'Verified' }, { value: 'rejected', label: 'Rejected' }]} />
          {paymentVerifyStatus === 'rejected' && (
            <Input label="Reason" value={paymentVerifyRemark} onChange={e => setPaymentVerifyRemark(e.target.value)} />
          )}
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setPaymentVerifyModal(false)}>Cancel</Button>
            <Button loading={paymentVerifyMutation.isPending} onClick={() => paymentVerifyMutation.mutate()}>Submit</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
