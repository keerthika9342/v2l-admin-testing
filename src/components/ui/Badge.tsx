import React from 'react'

type BadgeVariant = 'green' | 'red' | 'yellow' | 'blue' | 'gray' | 'purple'

const variants: Record<BadgeVariant, string> = {
  green: 'bg-green-100 text-green-800',
  red: 'bg-red-100 text-red-800',
  yellow: 'bg-yellow-100 text-yellow-800',
  blue: 'bg-blue-100 text-blue-800',
  gray: 'bg-gray-100 text-gray-700',
  purple: 'bg-purple-100 text-purple-800',
}

export const Badge: React.FC<{ label: string; variant?: BadgeVariant }> = ({
  label, variant = 'gray'
}) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${variants[variant]}`}>
    {label}
  </span>
)

export const statusBadgeVariant = (status: string): BadgeVariant => {
  const map: Record<string, BadgeVariant> = {
    pending_leader: 'yellow', pending_member: 'blue', in_progress: 'purple',
    pending_approval: 'yellow', resolved: 'green', rejected: 'red', withdrawn: 'gray',
    pending: 'yellow', approved: 'green', active: 'green', inactive: 'red',
    // E-Sevai
    draft: 'gray', submitted: 'blue', payment_pending: 'yellow',
    payment_verification: 'yellow', under_review: 'blue', documents_required: 'red',
    document_verification: 'yellow', assigned: 'purple', processing: 'purple',
    completed: 'green', cancelled: 'gray',
  }
  return map[status] ?? 'gray'
}
