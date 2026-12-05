export type Role = 'super_admin' | 'admin' | 'leader' | 'member' | 'beneficiary'

export interface User {
  id: number
  email: string
  mobile: string
  full_name: string
  role: Role
  referral_code: string | null
  referral_token: string | null
  area: number | null
  area_name: string
  pin_code: string
  district_name: string
  state_name: string
  country_name: string
  referred_by: number | null
  referred_by_name: string
  is_active: boolean
  inactive_reason: string
  date_joined: string
  star_count: number
  tickets_rated: number
  profile_photo: string | null
  leader_level: {
    id: number
    name: string
    short_name: string
    level_order: number
    color: string
    member_threshold: number
    parent_leader_name: string | null
    personal_stars: number
    performance_stars: number
  } | null
}

export interface Country { id: number; name: string; code: string; is_active: boolean }
export interface State { id: number; name: string; code: string; country: number; country_name: string; is_active: boolean }
export interface District { id: number; name: string; code: string; state: number; state_name: string; is_active: boolean }
export interface Area {
  id: number; name: string; pin_code: string; district: number
  district_name: string; state_name: string; state_code: string
  country_name: string; country_code: string
  is_active: boolean; has_leader: boolean
}

export interface Department { id: number; name: string; code: string; description: string; is_active: boolean; services: Service[] }
export interface Service { id: number; name: string; code: string; department: number; department_name: string; sla_days: number; is_active: boolean }

export type TicketStatus =
  | 'pending_leader' | 'pending_member' | 'in_progress'
  | 'pending_approval' | 'resolved' | 'rejected' | 'withdrawn'

export type RaiserRole = 'beneficiary' | 'leader' | 'member'

export interface Ticket {
  id: number
  title: string
  description: string
  status: TicketStatus
  raiser_role: RaiserRole
  raised_for: 'general' | 'self'
  raised_by: number
  raised_by_name: string
  leader: number | null
  leader_name: string
  assigned_member: number | null
  assigned_member_name: string
  service: number
  service_name: string
  department_name: string
  area: number
  area_name: string
  created_at: string
  published_at: string | null
  sla_deadline: string | null
  is_overdue: boolean
  rating: number | null
  rejection_reason: string
  resolution_note: string
  rating_comment: string
  proof_url?: string | null
  resolution_proof_url?: string | null
}

export interface ReferralRequest {
  id: number
  full_name: string
  email: string
  mobile: string
  referrer: number
  referrer_name: string
  area: number
  area_name: string
  pin_code: string
  status: 'pending' | 'approved' | 'rejected'
  intended_role: string | null
  rejection_reason: string
  created_at: string
}

export interface NavbarPermission {
  id: number
  role: string
  tab_key: string
  tab_label: string
  can_view: boolean
  can_create: boolean
  can_edit: boolean
  can_delete: boolean
}

export interface Notification {
  id: number
  notification_type: string
  title: string
  message: string
  is_read: boolean
  ticket: number | null
  ticket_title: string
  created_at: string
}

export interface AuthState {
  user: User | null
  isAuthenticated: boolean
}

// ── E-Sevai ──────────────────────────────────────────────────────────────

export interface ESevaiCategory {
  id: number
  name: string
  description: string
  is_active: boolean
  service_count: number
  created_at: string
  updated_at: string
}

export interface ESevaiRequiredDocument {
  id: number
  service: number
  document_name: string
  description: string
  is_required: boolean
  allowed_file_types: string
  max_file_size_mb: number
  order: number
  created_at: string
}

export interface ESevaiApplicationStep {
  id: number
  service: number
  step_number: number
  title: string
  description: string
  instruction: string
  image: string | null
  image_url: string | null
  is_active: boolean
}

export interface ESevaiService {
  id: number
  category: number
  category_name: string
  name: string
  description: string
  short_description: string
  service_image: string | null
  service_image_url: string | null
  service_fee: string
  payment_required: boolean
  payment_qr_code: string | null
  payment_qr_code_url: string | null
  processing_time: string
  instructions: string
  terms: string
  is_active: boolean
  required_documents: ESevaiRequiredDocument[]
  document_count?: number
  created_by: number | null
  created_at: string
  updated_at: string
}

export type ESevaiApplicationStatus =
  | 'draft' | 'submitted' | 'payment_pending' | 'payment_verification'
  | 'under_review' | 'documents_required' | 'document_verification'
  | 'assigned' | 'processing' | 'approved' | 'rejected' | 'completed' | 'cancelled'

export type ESevaiPaymentStatus =
  | 'not_required' | 'pending' | 'screenshot_uploaded'
  | 'under_verification' | 'verified' | 'rejected'

export interface ESevaiApplicationDocument {
  id: number
  application: number
  required_document: number | null
  document_name: string
  is_required: boolean
  uploaded_file: string | null
  file_url: string | null
  file_size_bytes: number | null
  file_name: string | null
  file_width: number | null
  file_height: number | null
  verification_status: 'not_uploaded' | 'uploaded' | 'reupload_required' | 'verified' | 'rejected'
  rejection_reason: string
  uploaded_by: number | null
  uploaded_by_name: string
  uploaded_at: string | null
  verified_by: number | null
  verified_by_name: string
  verified_at: string | null
}

export interface ESevaiPayment {
  id: number
  application: number
  amount: string
  payment_screenshot: string | null
  screenshot_url: string | null
  file_size_bytes: number | null
  file_name: string | null
  file_width: number | null
  file_height: number | null
  payment_status: string
  verification_remark: string
  verified_by: number | null
  verified_by_name: string
  verified_at: string | null
  uploaded_at: string | null
  created_at: string
}

export interface ESevaiSignature {
  id: number
  application: number
  signature_image: string
  signature_url: string | null
  file_size_bytes: number | null
  file_name: string | null
  file_width: number | null
  file_height: number | null
  created_at: string
}

export interface ESevaiTimelineEntry {
  id: number
  action: string
  status_at_time: string
  remarks: string
  performed_by: number | null
  performed_by_name: string
  performed_by_role: string
  created_at: string
}

export interface ESevaiApplicationListItem {
  id: number
  application_number: string
  service: number
  service_name: string
  category_name: string
  applicant: number
  applicant_full_name: string
  beneficiary_name: string
  assigned_member: number | null
  assigned_member_name: string
  status: ESevaiApplicationStatus
  payment_status: ESevaiPaymentStatus
  submitted_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface ESevaiApplicationDetail {
  id: number
  application_number: string
  service: ESevaiService
  applicant: { id: number; full_name: string; role: string }
  applicant_name: string
  applicant_mobile: string
  applicant_email: string
  applicant_address: string
  beneficiary_name: string
  beneficiary_mobile: string
  beneficiary_relation: string
  assigned_member: { id: number; full_name: string; role: string } | null
  assigned_at: string | null
  status: ESevaiApplicationStatus
  payment_status: ESevaiPaymentStatus
  rejection_reason: string
  additional_documents_note: string
  member_remarks: string
  final_document: string | null
  final_document_url: string | null
  final_document_size_bytes: number | null
  final_document_name: string | null
  documents: ESevaiApplicationDocument[]
  payment: ESevaiPayment | null
  signature: ESevaiSignature | null
  timeline: ESevaiTimelineEntry[]
  mandatory_documents_complete: boolean
  submitted_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface ESevaiStats {
  total_services: number
  active_services: number
  total_applications: number
  pending_applications: number
  under_review_applications: number
  documents_required: number
  assigned_applications: number
  processing_applications: number
  approved_applications: number
  rejected_applications: number
  completed_applications: number
  payment_under_verification: number
}