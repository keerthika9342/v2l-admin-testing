import api from './axios'

// Django REST Framework returns { count, next, previous, results: [...] } for
// paginated list endpoints (same convention as api/work.ts in this project).
const unwrap = <T>(data: any): T[] => (Array.isArray(data) ? data : (data?.results ?? []))

export const EVENT_TYPES = ['Cricket', 'Football', 'Volleyball', 'Basketball', 'Badminton', 'Tennis']

export interface EventItem {
  id: number
  name: string
  event_type: string
  event_date: string
  event_time: string
  venue: string
  description: string
  registration_start_date: string
  registration_end_date: string
  max_teams: number
  banner?: string | null
  banner_url?: string | null
  status: 'draft' | 'open' | 'closed' | 'completed' | 'cancelled'
  max_participants?: number | null
  created_by: number
  created_by_name: string
  created_at: string
  updated_at: string
  max_members: number
}

export interface TeamMemberItem {
  id: number
  team: number
  user: number
  user_name: string
  user_email: string
  profile_photo_url?: string | null
  user_profile_photo_url?: string | null
  member_type: 'player' | 'substitute' | 'umpire' | 'mentor'
  member_type_display: string
  position: string
  status: 'pending' | 'accepted' | 'declined'
  status_display: string
  responded_at?: string | null
  joined_at: string
}

export interface TeamItem {
  id: number
  event: number
  event_name: string
  name: string
  logo_url?: string | null
  team_leader: number
  team_leader_name: string
  // Optional: manager falls back to the Team Leader; sponsors may be empty.
  manager?: { name: string; mobile: string; email: string; is_team_leader: boolean }
  has_separate_manager?: boolean
  registration_status?: 'incomplete' | 'registered'
  registration_label?: string
  sponsors?: { id?: number; name: string; contact_person?: string; contact_number?: string; email?: string }[]
  contact_number: string
  email: string
  status: string
  status_label: string
  current_members: number
  pending_members: number
  max_members: number
  wins: number
  losses: number
  matches_played: number
  rank?: number | null
  // Full squad roster — already included on every Team the backend
  // returns (see TeamSerializer), no extra request needed to show it.
  members?: TeamMemberItem[]
}

export interface ChallengeRequestItem {
  id: number
  challenger_team: number
  challenger_team_name: string
  opponent_team: number
  opponent_team_name: string
  event: number
  event_name: string
  // Which specific Tournament fixture (e.g. Demo1/Demo2) this challenge is
  // for, if the challenger picked one.
  tournament?: number | null
  tournament_name?: string | null
  team_leader: number
  team_leader_name: string
  request_time: string
  opponent_status: 'pending' | 'accepted' | 'declined'
  opponent_responded_at?: string | null
  status: 'pending' | 'approved' | 'rejected'
  message?: string
  admin_note: string
}

export const getEvents = () => api.get('/events/events/').then(r => unwrap<EventItem>(r.data))
export const getEvent = (id: number) => api.get<EventItem>(`/events/events/${id}/`).then(r => r.data)

export const createEvent = (data: FormData) =>
  api.post<EventItem>('/events/events/', data, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data)

export const updateEvent = (id: number, data: FormData) =>
  api.patch<EventItem>(`/events/events/${id}/`, data, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data)

export const deleteEvent = (id: number) => api.delete(`/events/events/${id}/`).then(r => r.data)
export const closeEventRegistration = (id: number) => api.post<EventItem>(`/events/events/${id}/close_registration/`).then(r => r.data)

export const getTeams = (eventId?: number) =>
  api.get('/events/teams/', { params: eventId ? { event: eventId } : {} }).then(r => unwrap<TeamItem>(r.data))

export const getEventLeaderboard = (eventId: number) =>
  api.get(`/events/events/${eventId}/leaderboard/`).then(r => unwrap<TeamItem>(r.data))

export const getChallenges = () => api.get('/events/challenge-requests/').then(r => unwrap<ChallengeRequestItem>(r.data))
export const approveChallenge = (id: number, admin_note?: string) => api.post(`/events/challenge-requests/${id}/approve/`, { admin_note }).then(r => r.data)
export const rejectChallenge = (id: number, admin_note?: string) => api.post(`/events/challenge-requests/${id}/reject/`, { admin_note }).then(r => r.data)

// Admins are permitted to accept/decline on behalf of the opponent team too
// (useful when the opponent's leader hasn't responded, or for testing).
export const acceptChallengeAsOpponent = (id: number) => api.post(`/events/challenge-requests/${id}/accept/`).then(r => r.data)
export const declineChallengeAsOpponent = (id: number) => api.post(`/events/challenge-requests/${id}/decline/`).then(r => r.data)

// ── Tournaments ──────────────────────────────────────────────────────────

export type TournamentStage = 'initial_match' | 'semi_final' | 'final'

// A Tournament (e.g. "demo check") — created first with a name,
// description and (optionally) how many matches it has; the match slots
// ("Match 1", "Match 2", ...) are the fixtures inside it.
export interface TournamentSeriesItem {
  id: number
  event: number
  event_name: string
  stage: TournamentStage
  stage_display: string
  name: string
  description: string
  banner_url?: string | null
  overs?: number | null
  tournament_level?: string
  finalized_at?: string | null
  // Number of match slots in this tournament.
  fixture_count: number
  // Slots still waiting for one or both teams.
  open_slots?: number
  completed_matches?: number
  // Distinct teams taking part (joined or challenged into a slot).
  teams_count?: number
  created_at: string
}

export const getTournamentSeries = (eventId: number, stage?: TournamentStage, filters?: Record<string, string | number | undefined>) =>
  api.get('/events/tournament-series/', { params: { event: eventId, stage, ...(filters ?? {}) } }).then(r => unwrap<TournamentSeriesItem>(r.data))

// `match_count` is optional: when given (e.g. 8 or 10) that many empty
// "Match N" slots are created with the tournament; omit it to create the
// tournament empty and add matches later with addMatchesToTournament.
export const createTournamentSeries = (data: { event: number; stage: TournamentStage; name: string; description: string; match_count?: number; overs?: number; tournament_level?: string; banner?: File | null }) => {
  const { banner, ...rest } = data
  if (!banner) return api.post<TournamentSeriesItem>('/events/tournament-series/', rest).then(r => r.data)
  const fd = new FormData()
  Object.entries(rest).forEach(([k, v]) => {
    if (v === undefined || v === null) return
    fd.append(k, Array.isArray(v) ? JSON.stringify(v) : String(v))
  })
  fd.append('banner', banner)
  return api.post<TournamentSeriesItem>('/events/tournament-series/', fd, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data)
}

export const updateTournamentBanner = (id: number, banner: File) => {
  const fd = new FormData()
  fd.append('banner', banner)
  return api.patch<TournamentSeriesItem>(`/events/tournament-series/${id}/`, fd, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data)
}

export const deleteTournamentSeries = (id: number) => api.delete(`/events/tournament-series/${id}/`).then(r => r.data)

export const addMatchesToTournament = (seriesId: number, count: number) =>
  api.post<{ created: number; matches: TournamentItem[] }>(`/events/tournament-series/${seriesId}/add_matches/`, { count }).then(r => r.data)



export interface TournamentItem {
  id: number
  event: number
  event_name: string
  series?: number | null
  series_name?: string | null
  stage: TournamentStage
  stage_display: string
  name: string
  date: string
  time: string
  venue: string
  registration_open_date: string
  registration_close_date: string
  max_teams: number
  banner?: string | null
  banner_url?: string | null
  description: string
  created_at: string
  // Initial Match only — the two teams that have registered directly for
  // this tournament from the User app (see registerTeamToTournament in
  // the user app's api/games.ts). Empty/null until a team registers.
  team_a?: number | null
  team_a_name?: string | null
  team_b?: number | null
  team_b_name?: string | null
  registered_teams_count?: number
  is_full?: boolean
  // Where this match slot stands: open (no team) · waiting (one team) ·
  // challenge_pending · scheduled / live / completed (its Match exists).
  slot_status?: 'open' | 'waiting' | 'challenge_pending' | 'scheduled' | 'live' | 'completed'
  match_id?: number | null
}

export const getTournaments = (eventId: number, stage?: TournamentStage, series?: number) =>
  api.get('/events/tournaments/', { params: { event: eventId, stage, series } }).then(r => unwrap<TournamentItem>(r.data))

// ── Matches — auto-created once both teams have accepted a challenge and
// it's admin-approved. Scheduled -> Live (Live Score entry) -> Completed
// (moves to Past Rankings on the user app). ───────────────────────────────

export interface MatchItem {
  id: number
  event: number
  event_name: string
  challenge: number | null
  stage: TournamentStage
  stage_display: string
  // Which specific Tournament fixture (e.g. Demo1/Demo2) this match
  // belongs to, if one was picked when it was created.
  tournament?: number | null
  tournament_name?: string | null
  series?: number | null
  // Cricket ladder matches only
  ladder_level?: string
  ladder_level_display?: string
  ladder_upset?: boolean
  team_a: number
  team_a_name: string
  team_b: number
  team_b_name: string
  date: string
  time: string
  venue: string
  status: 'scheduled' | 'live' | 'completed' | 'cancelled'
  team_a_score?: number | null
  team_b_score?: number | null
  created_at: string
  can_manage?: boolean
  cricket?: CricketSummary
}

// Ball-by-ball cricket scorecard (see backend events/cricket.py). The
// standalone admin app only reads this to show the current score/target —
// the actual ball-by-ball scoring pad lives on the event app's Live Score
// page (see V2L_user2/src/pages/games/LiveScorePage.tsx).
export interface CricketInningsSummary {
  batting_team: number
  bowling_team: number
  score_string: string
  runs: number
  wickets: number
  overs_display: string
  run_rate: number
  completed: boolean
}

export interface CricketSummary {
  active: boolean
  current_innings?: 1 | 2
  target?: number | null
  winner_team?: number | null
  result_text?: string | null
  innings?: Record<string, CricketInningsSummary>
}

export const getMatches = (eventId?: number, stage?: TournamentStage, tournament?: number, series?: number,
  extra?: { team?: number; limit?: number; offset?: number; status?: string }) =>
  api.get('/events/matches/', { params: { event: eventId, stage, tournament, series, ...extra } }).then(r => unwrap<MatchItem>(r.data))
export const goLiveMatch = (id: number) => api.post<MatchItem>(`/events/matches/${id}/go_live/`).then(r => r.data)
export const updateMatchScore = (id: number, data: { team_a_score?: number | null; team_b_score?: number | null }) =>
  api.post<MatchItem>(`/events/matches/${id}/update_score/`, data).then(r => r.data)
export const completeMatch = (id: number, data?: { team_a_score?: number | null; team_b_score?: number | null }) =>
  api.post<MatchItem>(`/events/matches/${id}/complete/`, data ?? {}).then(r => r.data)
// Moves a match to a different stage (e.g. Initial Match -> Semi Final)
// once the points table has decided who advances — nothing does this
// automatically, an admin has to make the call.
export const updateMatchStage = (id: number, stage: TournamentStage) =>
  api.patch<MatchItem>(`/events/matches/${id}/`, { stage }).then(r => r.data)

// ── Points Table — Played/Won/Lost/Points/NRR for one stage of an event,
// IPL-style. Top 4 by (points, then NRR) are flagged qualified, but only
// for the Initial Match stage (that's what decides Semi Final entry). ────

export interface PointsTableRow {
  team: number
  team_name: string
  played: number
  won: number
  lost: number
  tied?: number
  nr?: number
  points: number
  nrr: number | null
  rank: number
  qualified: boolean
  provisional_qualifier?: boolean
  qualification_cutoff?: number
}

// `series`, when given, scopes the table to just that Tournament Series'
// matches — needed so e.g. "IPL" and "Test" each get their own
// independent standings/qualification instead of being combined.
export const getPointsTable = (eventId: number, stage: TournamentStage, series?: number) =>
  api.get<{ stage: TournamentStage; results: PointsTableRow[] }>(`/events/events/${eventId}/points_table/`, { params: { stage, series } }).then(r => r.data)

// "End Initial Match" — takes the top 4 from the Initial Match points
// table (scoped to `series` if given) and creates the 2 Semi Final matches
// (rank1 v rank4, rank2 v rank3), using whatever date/time/venue the admin
// picked. Idempotent: calling it again once those matches exist just
// returns them, it never creates duplicates.
export const advanceToSemiFinal = (eventId: number, details?: { series?: number; date?: string; time?: string; venue?: string }) =>
  api.post<{ created: boolean; matches: MatchItem[]; detail: string }>(`/events/events/${eventId}/advance_semifinal/`, details ?? {}).then(r => r.data)

// "End Semi Final" — IPL-style: call once both Semi Finals are complete to
// create Qualifier 2 (SF1 loser vs SF2 winner); call again once Qualifier 2
// is complete to create the Final (SF1 winner vs Qualifier 2 winner).
// Idempotent at each step — see backend EventAdvanceToFinalView. `series`
// must match whichever series the Semi Final matches were created under.
export const advanceToFinal = (eventId: number, details?: { series?: number; date?: string; time?: string; venue?: string }) =>
  api.post<{ phase: 'qualifier2_created' | 'final_created' | 'final_exists'; created: boolean; match?: MatchItem; matches?: MatchItem[]; detail: string }>(
    `/events/events/${eventId}/advance_final/`, details ?? {},
  ).then(r => r.data)

export const getTournament = (id: number) => api.get<TournamentItem>(`/events/tournaments/${id}/`).then(r => r.data)

export const createTournament = (data: FormData) =>
  api.post<TournamentItem>('/events/tournaments/', data, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data)

export const updateTournament = (id: number, data: FormData) =>
  api.patch<TournamentItem>(`/events/tournaments/${id}/`, data, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data)

export const deleteTournament = (id: number) => api.delete(`/events/tournaments/${id}/`).then(r => r.data)

// The district map needs every fixture for this tournament, including later pages.
export async function getMapMatches(event: number, series: number) {
  let next: string | null = '/events/matches/'
  const seen = new Set<string>()
  const matches: MatchItem[] = []
  while (next) {
    if (seen.has(next)) throw new Error('Repeated match page')
    const first = seen.size === 0
    seen.add(next)
    const { data }: { data: MatchItem[] | { results: MatchItem[]; next: string | null } } =
      await api.get(next, first ? { params: { event, series } } : undefined)
    matches.push(...(Array.isArray(data) ? data : data.results))
    next = Array.isArray(data) ? null : data.next
  }
  return matches.filter(m => m.event === event && (m.series == null || m.series === series))
}
