import React from 'react'
import { AlertTriangle } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'

interface ConfirmDialogProps {
  open: boolean
  title?: string
  message: string
  confirmText?: string
  cancelText?: string
  onConfirm: () => void
  onClose: () => void
  loading?: boolean
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title = 'Confirm deletion',
  message,
  confirmText = 'Delete',
  cancelText = 'Cancel',
  onConfirm,
  onClose,
  loading = false,
}) => (
  <Modal open={open} onClose={onClose} title={title} size="sm">
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="rounded-full bg-red-50 p-2 text-red-600">
          <AlertTriangle size={18} />
        </div>
        <p className="text-sm text-gray-700 leading-6">{message}</p>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>{cancelText}</Button>
        <Button variant="danger" loading={loading} onClick={onConfirm}>{confirmText}</Button>
      </div>
    </div>
  </Modal>
)
