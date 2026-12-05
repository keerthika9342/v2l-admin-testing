import api from './axios'

// ── Pagination unwrap helper ───────────────────────────────────────────────
const unwrap = <T>(data: any): T[] => Array.isArray(data) ? data : (data?.results ?? [])

// ── Types ──────────────────────────────────────────────────────────────────

export interface SkillCategory {
  id: number
  name: string
  is_active: boolean
  created_at: string
}

export interface UserSkill {
  id: number
  user: number
  user_name: string
  user_role: string
  profile_photo: string | null
  area_name: string | null
  pin_code: string | null
  skill: number
  skill_name: string
  description: string
  added_at: string
}

export interface OrgCategory {
  id: number
  name: string
  is_active: boolean
  created_at: string
}

export interface OrgApprovalLog {
  id: number
  actor: number
  actor_name: string
  actor_role: string
  action: 'approved' | 'rejected' | 'forwarded'
  note: string
  acted_at: string
}

export interface Organisation {
  id: number
  owner: number
  owner_name: string
  name: string
  category: number
  category_name: string
  description: string
  logo: string | null
  logo_url: string | null
  website: string
  email: string
  phone: string
  address: string
  area: number | null
  area_name: string | null
  area_pin_code: string | null
  status: 'pending' | 'approved' | 'rejected'
  current_approver: number | null
  current_approver_name: string | null
  rejection_reason: string
  approved_at: string | null
  rejected_at: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  approval_logs: OrgApprovalLog[]
}

export type PostType = 'job' | 'announcement' | 'event' | 'product'

export interface OrgPost {
  id: number
  organisation: number
  organisation_name: string
  org_logo: string | null
  post_type: PostType
  title: string
  content: string
  image: string | null
  image_url: string | null
  zone_type: 'all' | 'specific'
  target_areas: number[]
  target_area_names: string[]
  is_edited: boolean
  last_edited_at: string | null
  is_active: boolean
  created_at: string
  application_count: number | null
}

export type ApplicationStatus = 'pending' | 'reviewed' | 'shortlisted' | 'rejected'

export interface JobApplication {
  id: number
  post: number
  post_title: string
  org_name: string
  applicant: number
  applicant_name: string
  applicant_role: string
  full_name: string
  email: string
  mobile: string
  cover_note: string
  resume: string | null
  resume_url: string | null
  status: ApplicationStatus
  applied_at: string
}

// ── Skill Categories ───────────────────────────────────────────────────────

export const getSkillCategories = () =>
  api.get('/work/skill-categories/').then(r => unwrap<SkillCategory>(r.data))

export const createSkillCategory = (data: { name: string }) =>
  api.post<SkillCategory>('/work/skill-categories/', data).then(r => r.data)

export const updateSkillCategory = (id: number, data: Partial<SkillCategory>) =>
  api.patch<SkillCategory>(`/work/skill-categories/${id}/`, data).then(r => r.data)

export const deleteSkillCategory = (id: number) =>
  api.delete(`/work/skill-categories/${id}/`)

// ── Org Categories ─────────────────────────────────────────────────────────

export const getOrgCategories = () =>
  api.get('/work/org-categories/').then(r => unwrap<OrgCategory>(r.data))

export const createOrgCategory = (data: { name: string }) =>
  api.post<OrgCategory>('/work/org-categories/', data).then(r => r.data)

export const updateOrgCategory = (id: number, data: Partial<OrgCategory>) =>
  api.patch<OrgCategory>(`/work/org-categories/${id}/`, data).then(r => r.data)

export const deleteOrgCategory = (id: number) =>
  api.delete(`/work/org-categories/${id}/`)

// ── Organisations ──────────────────────────────────────────────────────────

export const getAllOrganisations = () =>
  api.get('/work/organisations/').then(r => unwrap<Organisation>(r.data))

export const getPendingOrganisations = () =>
  api.get('/work/organisations/pending/').then(r => unwrap<Organisation>(r.data))

export const getOrganisations = getAllOrganisations

export const getOrganisation = (id: number) =>
  api.get<Organisation>(`/work/organisations/${id}/`).then(r => r.data)

export const approveOrganisation = (id: number, note?: string) =>
  api.post(`/work/organisations/${id}/approve/`, { note }).then(r => r.data)

export const rejectOrganisation = (id: number, rejection_reason: string) =>
  api.post(`/work/organisations/${id}/reject/`, { rejection_reason }).then(r => r.data)

// ── Posts ──────────────────────────────────────────────────────────────────

export const getAllPosts = (params?: { org?: number; post_type?: PostType }) =>
  api.get('/work/posts/', { params }).then(r => unwrap<OrgPost>(r.data))

export const getPosts = getAllPosts

// ── Applications ───────────────────────────────────────────────────────────

export const getPostApplications = (postId: number) =>
  api.get(`/work/posts/${postId}/applications/`).then(r => unwrap<JobApplication>(r.data))

export const updateApplicationStatus = (id: number, status: ApplicationStatus) =>
  api.patch(`/work/applications/${id}/status/`, { status }).then(r => r.data)