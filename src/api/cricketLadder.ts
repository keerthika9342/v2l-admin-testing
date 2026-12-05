import api from './axios'

// Cricket points ladder: Village -> Taluk -> Revenue Division -> District -> Zone -> Tamil Nadu State.
// One tournament per Cricket game; teams climb by points and the State top four are the result.

export type LadderLevel = 'village' | 'taluk' | 'revenue_division' | 'district' | 'zone' | 'state'

export const LADDER_LEVELS: Array<{ value: LadderLevel; label: string; hint: string }> = [
  { value: 'village', label: 'Village', hint: 'Teams of one village' },
  { value: 'taluk', label: 'Taluk', hint: 'Village qualifiers of one taluk' },
  { value: 'revenue_division', label: 'Revenue Division', hint: 'Taluk qualifiers of one division' },
  { value: 'district', label: 'District', hint: 'Division qualifiers of one district' },
  { value: 'zone', label: 'Zone', hint: 'North / South / East / West regions' },
  { value: 'state', label: 'Tamil Nadu State', hint: 'Zone qualifiers - the top four win' },
]

export interface LadderRules {
  top_four_size: number
  ticket_limit: number | null
  tickets_unlimited: boolean
  upset_multiplier: number
  rematch_cooldown_days: number
  challenge_expiry_hours: number
  points_for_win: number
  points_for_tie: number
  points_for_no_result: number
  points_for_loss: number
}

export interface LadderOverview {
  series: number
  name: string
  finalized: boolean
  levels: Array<{ level: LadderLevel; label: string; target_points: number; teams: number }>
  teams_total: number
  matches_total: number
  matches_completed: number
  matches_open: number
  challenges_pending: number
  rules: LadderRules
}

export interface LadderRow {
  entry: number
  rank: number
  team: number
  team_name: string
  team_leader_name: string
  level: LadderLevel
  level_display: string
  points: number
  target: number
  points_to_target: number
  played: number
  won: number
  lost: number
  tied: number
  no_result: number
  nrr: number
  top_four: boolean
  state_qualified: boolean
  tickets: { unlimited: boolean; limit: number | null; used: number; remaining: number | null }
  village: string
  taluk: string
  revenue_division: string
  district: string
  zone: string | null
  waiting_for_zone: boolean
  /** Only on the Tamil Nadu top-four rows: the team's accepted squad, captain first. */
  players?: Array<{ name: string; role: string; position: string; is_leader: boolean; number: string }>
}

export interface LadderPool {
  series?: number
  location_id: number | null
  location_name: string
  size: number
  teams: LadderRow[]
  closed?: boolean
  series_name?: string
  is_final?: boolean
  qualification_count?: number
  next_series_name?: string | null
  next_level_display?: string | null
}

export interface LadderStandings {
  series: number
  top_four_size: number
  levels: Array<{ level: LadderLevel; level_display: string; target_points: number; teams_count: number; pools: LadderPool[] }>
}

export interface LadderTopFour {
  series: number
  top_four_size: number
  finalized: boolean
  finalized_at: string | null
  teams_at_state: number
  top_four: LadderRow[]
  others: LadderRow[]
}

export interface LadderChallenge {
  id: number
  challenger_team: number
  challenger_team_name: string
  opponent_team: number
  opponent_team_name: string
  ladder_level: LadderLevel | ''
  ladder_level_display?: string
  challenger_rank: number | null
  opponent_rank: number | null
  ticket_required: boolean
  ticket_consumed: boolean
  status: string
  opponent_status: string
  closed_reason: string
  expires_at: string | null
  request_time: string
  match_id?: number | null
}

export interface LadderSeriesSettings {
  district?: number | null
  district_id?: number | null
  district_name?: string
  revenue_division?: number | null
  taluk?: number | null
  id: number
  event: number
  name: string
  description?: string
  overs?: number | null
  ladder_enabled: boolean
  level_rules: Array<{ level: LadderLevel; target_points: number }>
  top_rank_cutoff: number
  ticket_limit: number | null
  upset_multiplier: number
  rematch_cooldown_days: number
  challenge_expiry_hours: number
  points_for_win: number
  points_for_tie: number
  points_for_no_result: number
  points_for_loss: number
  finalized_at?: string | null
  competition_status?: string
  competition_status_display?: string
  prize_available: boolean
  prize_title: string
  prize_details: string
  hierarchy_level: LadderLevel | ''
  hierarchy_level_display?: string
  place_name?: string | null
  qualification_count: number
  next_series?: number | null
  next_series_name?: string | null
  pending_registrations?: number
  qualification_only?: boolean
  is_championship_final?: boolean
  teams_count?: number
  completed_matches?: number
  created_at?: string
  ladder_summary?: LadderOverview | null
}

export interface LadderSeriesInput {
  event?: number
  name: string
  description?: string
  overs?: number | null
  level_rules?: Array<{ level: LadderLevel; target_points: number }>
  top_rank_cutoff?: number
  ticket_limit?: number | null
  upset_multiplier?: number
  rematch_cooldown_days?: number
  challenge_expiry_hours?: number
  points_for_win?: number
  points_for_tie?: number
  points_for_no_result?: number
  points_for_loss?: number
  prize_available?: boolean
  prize_title?: string
  prize_details?: string
  /** '' = the classic one-ladder-for-all-Tamil-Nadu tournament; otherwise a tournament for ONE place at that level. */
  hierarchy_level?: LadderLevel | ''
  zone?: number | null
  district?: number | null
  revenue_division?: number | null
  taluk?: number | null
  village?: number | null
  qualification_count?: number
}

const unwrap = <T>(data: any): T[] => (Array.isArray(data) ? data : (data?.results ?? []))

const base = (id: number) => `/events/tournament-series/${id}`

export async function getLadderSeries(eventId: number) {
  let next: string | null = '/events/tournament-series/'
  const rows: LadderSeriesSettings[] = []
  const visited = new Set<string>()
  while (next) {
    if (visited.has(next)) throw new Error('Tournament list repeated a page')
    const first = !visited.size
    visited.add(next)
    const {data}: {data: LadderSeriesSettings[] | {results: LadderSeriesSettings[]; next: string | null}} =
      await api.get(next, first ? {params: {event: eventId}} : undefined)
    rows.push(...(Array.isArray(data) ? data : data.results))
    next = Array.isArray(data) ? null : data.next
  }
  return rows.filter(s => s.ladder_enabled && s.event === eventId)
}

export const createLadderSeries = (data: LadderSeriesInput & { event: number }) =>
  api.post<LadderSeriesSettings>('/events/tournament-series/', data).then(r => r.data)

export const updateLadderSeries = (id: number, data: LadderSeriesInput) =>
  api.patch<LadderSeriesSettings>(`${base(id)}/`, data).then(r => r.data)

export const deleteLadderSeries = (id: number) => api.delete(`${base(id)}/`).then(r => r.data)

export const getLadderOverview = (id: number) => api.get<LadderOverview>(`${base(id)}/ladder/`).then(r => r.data)

export const getLadderStandings = (id: number, level?: LadderLevel, location?: number | null) =>
  api.get<LadderStandings>(`${base(id)}/ladder/standings/`, { params: { level, location: location ?? undefined } }).then(r => r.data)

export const getLadderChallenges = (id: number, params?: { status?: string; level?: string }) =>
  api.get(`${base(id)}/ladder/challenges/`, { params }).then(r => unwrap<LadderChallenge>(r.data))

export const recalculateLadder = (id: number) =>
  api.post<{ promoted: number; detail?: string }>(`${base(id)}/ladder/recalculate/`).then(r => r.data)

export const getLadderTopFour = (id: number) => api.get<LadderTopFour>(`${base(id)}/top-four/`).then(r => r.data)

export const finalizeLadder = (id: number, reopen = false) =>
  api.post<LadderTopFour>(`${base(id)}/finalize/`, reopen ? { reopen: true } : {}).then(r => r.data)

// ── Places & players: tree + filterable player table ────────────────────────
export interface PlaceNode {
  id: number; name: string; level: 'zone' | 'district' | 'revenue_division' | 'taluk' | 'village'
  villages: number; teams: number; players: number; children: PlaceNode[]
}
export interface PlayerRow {
  player_id: number; player: string; role: string; position: string; is_leader: boolean
  team: number; team_name: string; level: LadderLevel; level_display: string; points: number
  village: string; taluk: string; revenue_division: string; district: string; zone: string
}
export interface LadderPlaces {
  series: number
  totals: {
    zones: number; districts: number; revenue_divisions: number; taluks: number; villages: number
    teams: number; players: number; teams_shown: number; players_shown: number
  }
  tree: PlaceNode[]; count: number; rows: PlayerRow[]
}
export interface PlaceFilters {
  zone?: number; district?: number; revenue_division?: number; taluk?: number; village?: number
  level?: LadderLevel | ''; q?: string
}
export const getLadderPlaces = (id: number, filters: PlaceFilters = {}) =>
  api.get<LadderPlaces>(`${base(id)}/ladder/places/`, {
    params: Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined && v !== '' && v !== null)),
  }).then(r => r.data)

// ── Level tournaments: places, registrations, matches, qualification ───────
export interface ScopeOption { id: number; name: string; parent: string }

export const getScopes = (level: LadderLevel, params: { district?: number; taluk?: number; q?: string } = {}) =>
  api.get<ScopeOption[]>('/events/tournament-series/scopes/', { params: { level, ...params } }).then(r => r.data)

export interface LadderRegistration {
  id: number; series: number; team: number; team_name: string; leader: string
  village: string | null; taluk: string | null
  location: { team_name: string; tournament_level: string; district: string | null; revenue_division: string | null; taluk: string | null; village: string | null }
  status: 'pending' | 'approved' | 'rejected'; status_display: string
  team_registration_status?: 'incomplete' | 'registered'
  submitted_at: string; reviewed_at: string | null
}

export const getRegistrations = (id: number, status?: string) =>
  api.get<LadderRegistration[]>(`${base(id)}/registrations/`, { params: { status } }).then(r => r.data)

export const reviewRegistration = (id: number, regId: number, action: 'approve' | 'reject') =>
  api.post(`${base(id)}/registrations/${regId}/review/`, { action }).then(r => r.data)

export const createLadderMatch = (id: number, data: { team_a: number; team_b: number; date?: string; time?: string; venue?: string }) =>
  api.post<{ id: number }>(`${base(id)}/ladder/matches/create/`, data).then(r => r.data)

export interface QualifyResult {
  closed: boolean; next_series: number | null; next_series_name?: string
  qualified: Array<{ team: number; team_name: string; rank: number }>
}

export const qualifyLadder = (id: number) =>
  api.post<QualifyResult>(`${base(id)}/finalize/`, {}).then(r => r.data)

// ── Best players + team history (computed from completed matches' ball-by-ball scorecards) ─────────────
export type PlayerLevelKey = 'all' | 'village' | 'taluk' | 'revenue_division' | 'district'

export interface BestPlayer {
  player_id: number
  name: string
  team_id: number | null
  team_name: string | null
  village: string | null
  taluk: string | null
  position: string | null
  rank: number
  score: number
  matches: number
  wins: number
  innings: number
  runs: number
  balls: number
  fours: number
  sixes: number
  not_outs: number
  fifties: number
  highest: number
  highest_not_out: boolean
  average: number | null
  strike_rate: number
  bowl_innings: number
  overs: string
  bowl_balls: number
  runs_conceded: number
  wickets: number
  maidens: number
  economy: number | null
  best_bowling: string | null
  bowling_average: number | null
  by_level: Record<string, { level_display: string; matches: number; runs: number; balls: number; wickets: number; overs: string; runs_conceded: number }>
}

export type BestPlayerCategoryKey = 'player_of_tournament' | 'best_batsman' | 'best_bowler' | 'best_all_rounder' | 'most_runs' | 'most_wickets'

export interface BestPlayers {
  series: number
  level: PlayerLevelKey
  levels: Array<{ key: PlayerLevelKey; label: string }>
  matches_counted: number
  players_counted: number
  matches_by_level: Record<string, number>
  order: BestPlayerCategoryKey[]
  categories: Record<BestPlayerCategoryKey, { key: BestPlayerCategoryKey; title: string; metric: string; how: string; players: BestPlayer[] }>
}

export const getBestPlayers = (id: number, level?: PlayerLevelKey, top = 10, pool?: number) =>
  api.get<BestPlayers>(`${base(id)}/best-players/`, { params: { level: level && level !== 'all' ? level : undefined, top, pool } }).then(r => r.data)

export const getPlayerCard = (id: number, playerId: number) =>
  api.get<BestPlayer>(`${base(id)}/best-players/${playerId}/`).then(r => r.data)

export interface TeamScoreMark { score: number; against: string; match: number; date: string; level: string }
export interface TeamRecord {
  played: number; won: number; lost: number; tied: number; win_percentage: number
  total_runs: number; runs_conceded: number; average_score: number; average_conceded: number
  highest_score: TeamScoreMark | null; lowest_score: TeamScoreMark | null
  level_display?: string
}
export interface TeamMatchRow {
  match: number; date: string; series: number | null; series_name: string | null; level: string | null
  level_display: string | null; opponent_id: number; opponent: string; own_score: number | null
  opponent_score: number | null; result: 'won' | 'lost' | 'tied'; result_text: string | null
}
export interface TeamJourneyLink {
  series: number; series_name: string; level: string; level_display: string | null; rank: number | null
  qualified_at: string | null
}
export interface TeamJourneyRow {
  level: string; level_display: string; order: number; reached: boolean; is_start: boolean; note: string | null
  status: 'champion' | 'qualified' | 'finished' | 'running' | 'not_reached'; status_display: string
  entry_type: 'direct' | 'qualified' | null; entry_display: string | null
  series?: number; series_name?: string; rank?: number | null; teams?: number; closed?: boolean
  in_qualifying_position?: boolean
  entered_from?: TeamJourneyLink | null
  qualified_to?: TeamJourneyLink | null
  registration?: { status: string; submitted_at: string } | null
  played?: number; won?: number; lost?: number; tied?: number; points?: number
  win_percentage?: number; total_runs?: number; average_score?: number; highest_score?: TeamScoreMark | null
  matches?: TeamMatchRow[]
}
export interface TeamSquadRow {
  player_id: number; name: string; position: string | null; number: string | null; is_captain: boolean
  matches: number; runs: number; highest: number; strike_rate: number; wickets: number; economy: number | null
}
export interface TeamBest {
  biggest_win: { margin: number; score: number; against_score: number; against: string; match: number; date: string
                 result_text: string | null } | null
  best_batting: { name: string; runs: number; balls: number; not_out: boolean; against: string; match: number; date: string } | null
  best_bowling: { name: string; wickets: number; runs: number; against: string; match: number; date: string } | null
}
export interface TeamHistory {
  team: { id: number; name: string; description: string; captain: string | null; village: string | null; taluk: string | null
          revenue_division: string | null; district: string | null; is_champion: boolean; event: number }
  path: { started_level: string | null; started_level_display: string | null; entered_directly: boolean
          entry_display: string | null; current_level: string | null; current_level_display: string | null
          current_status: string | null; levels_played: number; direct_entries: number; qualifications: number }
  summary: TeamRecord
  by_level: Record<string, TeamRecord>
  journey: TeamJourneyRow[]
  best: TeamBest
  other_matches: TeamMatchRow[]
  achievements: Array<{ icon: string; title: string; detail: string }>
  squad: TeamSquadRow[]
  top_scorer: TeamSquadRow | null
  top_wicket_taker: TeamSquadRow | null
  recent_matches: TeamMatchRow[]
}

export const getTeamHistory = (teamId: number) =>
  api.get<TeamHistory>(`/events/teams/${teamId}/history/`).then(r => r.data)

export interface StructureSeries {
  id: number; name: string; level: string; teams: number; matches_played: number; matches_total: number; closed: boolean
  status: 'not_started' | 'running' | 'closed'; status_display: string; qualification_count: number
  leader: { team: number; team_name: string; points: number } | null
  qualified: Array<{ team: number; team_name: string; rank: number }>
  next_series: number | null; next_series_name: string | null
}
export interface TournamentStructure {
  district: { id: number; name: string } | null
  flow: Array<{ level: string; label: string; held_over: string; rule: string; qualifies: string }>
  top_n: number
  totals: { revenue_divisions: number; taluks: number; villages: number }
  divisions: Array<{
    id: number; name: string; taluk_count: number; villages: number; level: StructureSeries | null
    taluks: Array<{ id: number; name: string; villages: number; village_level: StructureSeries | null; taluk_level: StructureSeries | null }>
  }>
  district_level: StructureSeries | null
  champion: { team: number; team_name: string; rank: number } | null
}

export const getTournamentStructure = (eventId?: number) =>
  api.get<TournamentStructure>('/events/tournament-structure/', { params: { event: eventId } }).then(r => r.data)
