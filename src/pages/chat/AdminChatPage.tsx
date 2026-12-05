import React, { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import {
  getMyChatRooms, getChatMessages,
  type ChatRoom, type ChatMessage,
} from '../../api/chat'
import {
  MessageCircle, Star, FileText, Lock, Search, X,
  ChevronDown, Filter,
} from 'lucide-react'

const fmt = (d: string) =>
  new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
const fmtTime = (d: string) =>
  new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })

const statusColor: Record<string, string> = {
  open:      'bg-blue-50 text-blue-600',
  assigned:  'bg-yellow-50 text-yellow-600',
  completed: 'bg-green-50 text-green-600',
  reviewed:  'bg-purple-50 text-purple-600',
}

const StarDisplay: React.FC<{ value: number; size?: number }> = ({ value, size = 13 }) => (
  <div className="flex gap-0.5">
    {[1, 2, 3, 4, 5].map(i => (
      <Star key={i} size={size}
        className={i <= value ? 'text-amber-400 fill-amber-400' : 'text-gray-300'} />
    ))}
  </div>
)

const FilterSelect: React.FC<{
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  placeholder: string
}> = ({ value, onChange, options, placeholder }) => (
  <div className="relative">
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      className={`appearance-none pl-3 pr-8 py-2 text-sm border rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer
        ${value ? 'border-blue-400 text-gray-800' : 'border-gray-300 text-gray-400'}`}
    >
      <option value="">{placeholder}</option>
      {options.map(o => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
    <ChevronDown size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
  </div>
)

export const AdminChatPage: React.FC = () => {
  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null)

  // Filter state
  const [search, setSearch]               = useState('')
  const [filterStatus, setFilterStatus]   = useState('')
  const [filterSkill, setFilterSkill]     = useState('')
  const [filterRating, setFilterRating]   = useState('')
  const [filterHasReview, setFilterHasReview] = useState('')
  const [filtersOpen, setFiltersOpen]     = useState(false)

  const { data: rooms = [], isLoading } = useQuery<ChatRoom[]>({
    queryKey: ['admin-chat-rooms'],
    queryFn: getMyChatRooms,
    refetchInterval: 15000,
  })

  const { data: messages = [], isLoading: msgsLoading } = useQuery<ChatMessage[]>({
    queryKey: ['admin-chat-messages', selectedRoom?.id],
    queryFn: () => getChatMessages(selectedRoom!.id),
    enabled: !!selectedRoom,
    refetchInterval: selectedRoom ? 5000 : false,
  })

  // Derive unique skills from actual data
  const skillOptions = useMemo(() => {
    const skills = [...new Set(rooms.map(r => r.skill_name).filter(Boolean))]
    return skills.map(s => ({ value: s!, label: s! }))
  }, [rooms])

  // Apply all filters
  const filtered = useMemo(() => {
    return rooms.filter(r => {
      if (search) {
        const q = search.toLowerCase()
        const hit =
          r.hirer_name.toLowerCase().includes(q) ||
          r.skill_user_name.toLowerCase().includes(q) ||
          (r.skill_name?.toLowerCase().includes(q) ?? false) ||
          (r.last_message?.text.toLowerCase().includes(q) ?? false)
        if (!hit) return false
      }
      if (filterStatus && r.status !== filterStatus) return false
      if (filterSkill && r.skill_name !== filterSkill) return false
      if (filterHasReview === 'yes' && !r.review) return false
      if (filterHasReview === 'no'  &&  r.review) return false
      if (filterRating && r.review?.rating !== Number(filterRating)) return false
      return true
    })
  }, [rooms, search, filterStatus, filterSkill, filterHasReview, filterRating])

  const activeCount = [filterStatus, filterSkill, filterHasReview, filterRating].filter(Boolean).length

  const clearAll = () => {
    setSearch(''); setFilterStatus(''); setFilterSkill('')
    setFilterHasReview(''); setFilterRating('')
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-xl font-bold text-gray-800">Skill Chats</h1>
          <p className="text-sm text-gray-500 mt-0.5 flex items-center gap-1">
            <Lock size={12} /> Admin view — read only
          </p>
        </div>
        <div className="text-sm text-gray-500">
          {filtered.length} of {rooms.length} chat{rooms.length !== 1 ? 's' : ''}
        </div>
      </div>

      {/* Search + filters */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 mb-5 shadow-sm space-y-3">
        <div className="flex gap-3 flex-wrap">
          <div className="flex-1 min-w-[220px] relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input type="text"
              placeholder="Search hirer, worker, skill or message..."
              value={search} onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <button onClick={() => setFiltersOpen(o => !o)}
            className={`flex items-center gap-2 px-4 py-2 text-sm border rounded-lg transition
              ${filtersOpen || activeCount > 0
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400'}`}>
            <Filter size={14} /> Filters
            {activeCount > 0 && (
              <span className="bg-white text-blue-600 text-xs font-bold rounded-full w-4 h-4 flex items-center justify-center">
                {activeCount}
              </span>
            )}
          </button>
          {(search || activeCount > 0) && (
            <button onClick={clearAll}
              className="flex items-center gap-1 px-3 py-2 text-xs text-gray-500 border border-gray-300 rounded-lg hover:bg-gray-50">
              <X size={12} /> Clear all
            </button>
          )}
        </div>

        {filtersOpen && (
          <div className="flex gap-3 flex-wrap pt-2 border-t border-gray-100">
            <FilterSelect value={filterStatus} onChange={setFilterStatus}
              placeholder="All statuses"
              options={[
                { value: 'open',      label: 'Open' },
                { value: 'assigned',  label: 'Assigned' },
                { value: 'completed', label: 'Completed' },
                { value: 'reviewed',  label: 'Reviewed' },
              ]} />
            <FilterSelect value={filterSkill} onChange={setFilterSkill}
              placeholder="All skills" options={skillOptions} />
            <FilterSelect value={filterHasReview}
              onChange={v => { setFilterHasReview(v); if (v === 'no') setFilterRating('') }}
              placeholder="Review status"
              options={[
                { value: 'yes', label: 'Has review' },
                { value: 'no',  label: 'No review yet' },
              ]} />
            {filterHasReview === 'yes' && (
              <FilterSelect value={filterRating} onChange={setFilterRating}
                placeholder="Any rating"
                options={[
                  { value: '5', label: '★★★★★  5 stars' },
                  { value: '4', label: '★★★★☆  4 stars' },
                  { value: '3', label: '★★★☆☆  3 stars' },
                  { value: '2', label: '★★☆☆☆  2 stars' },
                  { value: '1', label: '★☆☆☆☆  1 star' },
                ]} />
            )}
          </div>
        )}
      </div>

      {/* Status pills */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {(['', 'open', 'assigned', 'completed', 'reviewed'] as const).map(s => (
          <button key={s} onClick={() => setFilterStatus(s)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition
              ${filterStatus === s
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400'}`}>
            {s === '' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {/* Room list */}
      {isLoading ? (
        <p className="text-sm text-gray-400">Loading...</p>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 rounded-xl border-2 border-dashed border-gray-200">
          <MessageCircle size={32} className="mx-auto text-gray-300 mb-2" />
          <p className="text-gray-500 text-sm">
            {rooms.length === 0 ? 'No chat rooms yet.' : 'No chats match your filters.'}
          </p>
          {rooms.length > 0 && (
            <button onClick={clearAll} className="mt-2 text-xs text-blue-500 hover:underline">
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map(room => (
            <div key={room.id}
              className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:shadow-md transition cursor-pointer"
              onClick={() => setSelectedRoom(room)}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-sm flex-shrink-0">
                    {room.hirer_name[0]}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-800 text-sm">
                      {room.hirer_name}
                      <span className="text-gray-400 mx-1">→</span>
                      {room.skill_user_name}
                    </p>
                    {room.skill_name && (
                      <p className="text-xs text-blue-500 font-medium mt-0.5">{room.skill_name}</p>
                    )}
                    {room.last_message && (
                      <p className="text-xs text-gray-400 mt-1 truncate max-w-[240px]">
                        <span className="font-medium text-gray-500">{room.last_message.sender_name}:</span>{' '}
                        {room.last_message.text || '[file]'}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${statusColor[room.status] || ''}`}>
                    {room.status}
                  </span>
                  <span className="text-xs text-gray-400">{fmt(room.updated_at)}</span>
                </div>
              </div>
              {room.review && (
                <div className="mt-3 p-2 bg-amber-50 rounded-lg border border-amber-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StarDisplay value={room.review.rating} />
                    <span className="text-xs text-gray-500 truncate max-w-[160px]">
                      {room.review.comment || 'No comment'}
                    </span>
                  </div>
                  {room.review.charge_amount && (
                    <span className="text-xs font-semibold text-green-600 flex-shrink-0">
                      ₹{room.review.charge_amount}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Chat detail modal */}
      {selectedRoom && (
        <Modal open={!!selectedRoom} onClose={() => setSelectedRoom(null)}
          title={`${selectedRoom.hirer_name} ↔ ${selectedRoom.skill_user_name}`} size="lg">
          <div className="flex flex-col h-[520px] -mt-2">
            <div className="flex items-center gap-3 pb-3 border-b border-gray-100 mb-3 flex-wrap">
              <span className={`text-xs font-medium px-2 py-1 rounded-full capitalize ${statusColor[selectedRoom.status] || ''}`}>
                {selectedRoom.status}
              </span>
              {selectedRoom.skill_name && (
                <span className="text-xs text-blue-500 font-medium">{selectedRoom.skill_name}</span>
              )}
              <span className="flex items-center gap-1 text-xs text-gray-400 ml-auto">
                <Lock size={10} /> Read only
              </span>
            </div>

            {selectedRoom.review && (
              <div className="mb-3 p-3 bg-amber-50 rounded-xl border border-amber-100">
                <p className="text-xs font-semibold text-amber-700 mb-1.5">
                  Review by {selectedRoom.review.reviewer_name}
                </p>
                <div className="flex items-center gap-3">
                  <StarDisplay value={selectedRoom.review.rating} size={16} />
                  {selectedRoom.review.charge_amount && (
                    <span className="text-sm font-bold text-green-600">₹{selectedRoom.review.charge_amount}</span>
                  )}
                </div>
                {selectedRoom.review.comment && (
                  <p className="text-sm text-gray-600 mt-1.5">{selectedRoom.review.comment}</p>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-3 bg-gray-50 rounded-xl p-3">
              {msgsLoading ? (
                <p className="text-center text-sm text-gray-400 py-4">Loading messages...</p>
              ) : messages.length === 0 ? (
                <p className="text-center text-sm text-gray-400 py-4">No messages yet.</p>
              ) : messages.map(msg => (
                <div key={msg.id} className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-gray-600">{msg.sender_name}</span>
                    <Badge label={msg.sender_role} variant="blue" />
                    <span className="text-xs text-gray-400 ml-auto">{fmtTime(msg.sent_at)}</span>
                  </div>
                  <div className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-700 max-w-[85%]">
                    {msg.file_type === 'image' && msg.file_url && (
                      <img src={msg.file_url} alt="attachment"
                        className="rounded-lg max-h-40 object-cover mb-1 cursor-pointer"
                        onClick={() => window.open(msg.file_url!, '_blank', 'noopener,noreferrer')} />
                    )}
                    {msg.file_type === 'pdf' && msg.file_url && (
                      <a href={msg.file_url} target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1 text-blue-500 text-xs hover:underline mb-1">
                        <FileText size={12} /> View PDF
                      </a>
                    )}
                    {msg.text && <p>{msg.text}</p>}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-center gap-2 text-xs text-gray-400 py-2 border-t border-gray-100">
              <Lock size={12} /> Admin view — you cannot send messages in this chat
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}