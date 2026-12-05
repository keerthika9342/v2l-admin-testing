import api from './axios'

export interface ChatRoom {
  id: number
  hirer: number
  hirer_name: string
  skill_user: number
  skill_user_name: string
  skill: number | null
  skill_name: string | null
  status: 'open' | 'assigned' | 'completed' | 'reviewed'
  last_message: { text: string; sent_at: string; sender_name: string } | null
  review: WorkReview | null
  unread_count: number
  created_at: string
  updated_at: string
}

export interface ChatMessage {
  id: number
  room: number
  sender: number
  sender_name: string
  sender_role: string
  text: string
  file: string | null
  file_url: string | null
  file_type: 'none' | 'image' | 'pdf'
  sent_at: string
}

export interface WorkReview {
  id: number
  room: number
  reviewer: number
  reviewer_name: string
  reviewed_user: number
  reviewed_user_name: string
  rating: number
  comment: string
  charge_amount: string | null
  created_at: string
}

export interface UserReviews {
  avg_rating: number
  total_reviews: number
  reviews: WorkReview[]
}

// ── Rooms ──────────────────────────────────────────────────────────────────

export const getMyChatRooms = () =>
  api.get('/chat/rooms/').then(r => {
    const d = r.data
    return Array.isArray(d) ? d : (d?.results ?? []) as ChatRoom[]
  })

export const getChatRoom = (id: number) =>
  api.get<ChatRoom>(`/chat/rooms/${id}/`).then(r => r.data)

// ── Messages (read-only for admin) ─────────────────────────────────────────

export const getChatMessages = (roomId: number, after?: number) =>
  api.get(`/chat/rooms/${roomId}/messages/`, { params: after ? { after } : {} })
    .then(r => {
      const d = r.data
      return Array.isArray(d) ? d : (d?.results ?? []) as ChatMessage[]
    })

// ── Reviews ────────────────────────────────────────────────────────────────

export const getUserReviews = (userId: number) =>
  api.get<UserReviews>(`/chat/users/${userId}/reviews/`).then(r => r.data)