import React, { useEffect, useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import {
  getTournamentSeries, createTournamentSeries, updateTournamentBanner, deleteTournamentSeries, addMatchesToTournament,
  getTournaments, deleteTournament, getMatches, getTeams, getPointsTable,
  type EventItem, type TournamentSeriesItem, type TournamentItem, type MatchItem, type TeamItem, type PointsTableRow,
} from '../../api/games'
import { CricketLadderPanel } from './CricketLadderPanel'
import { Plus, Trash2, Trophy, BarChart3, Swords, Users } from 'lucide-react'

// ══════════════════════════════════════════════════════════════════════════
// Tournaments for one NON-cricket game (Football, Volleyball...). Cricket has its own
// points-ladder panel (CricketLadderPanel) and never reaches this fixture-slot flow.
//
//   list    → every tournament created for the game ("demo check", ...)
//   create  → name + description + how many matches (8 / 10 / any — optional)
//   detail  → click a tournament: its match slots, and ITS OWN points table
//
// A "Tournament" here is a TournamentSeries on the backend and its matches
// are the fixtures inside it. Users on the app see the same list under the
// game, open a tournament, and join or challenge into an open match.
// ══════════════════════════════════════════════════════════════════════════

const QUICK_COUNTS = [8, 10]
const TOURNAMENT_LEVELS = ['District Level', 'Sub-District Level', 'College Level', 'Local Level']
const MAX_MATCHES = 50

// ── Tournament image helpers ────────────────────────────────────────────
const MAX_IMAGE_MB = 10
const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif'

/** Returns an error message when the picked file can't be used as the tournament image. */
function imageProblem(file: File): string | null {
  const okType = /^image\/(jpeg|png|webp|gif)$/i.test(file.type) || /\.(jpe?g|png|webp|gif)$/i.test(file.name)
  if (!okType) return 'Please choose a JPG, PNG, WEBP or GIF image.'
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return `That image is ${(file.size / 1048576).toFixed(1)} MB — please keep it under ${MAX_IMAGE_MB} MB.`
  return null
}

/** Reads the most useful message out of a failed upload response. */
function uploadError(e: any, fallback: string): string {
  if (e?.response?.status === 413) return 'The image is too large for the server — try a smaller one.'
  const d = e?.response?.data
  const pick = (v: any) => (Array.isArray(v) ? v[0] : typeof v === 'string' ? v : null)
  return pick(d?.banner) || pick(d?.detail) || (e?.response ? fallback : 'Could not reach the server — check your connection and try again.')
}


// `null` = matches that were created before tournaments existed (they have
// no tournament); shown as one read-only-ish group so nothing disappears.
type SeriesId = number | null

type View = { kind: 'list' } | { kind: 'create' } | { kind: 'detail'; seriesId: SeriesId }

const slotBadge = (t: TournamentItem) => {
  switch (t.slot_status) {
    case 'live': return <Badge label="LIVE" variant="red" />
    case 'completed': return <Badge label="Completed" variant="green" />
    case 'scheduled': return <Badge label="Scheduled" variant="blue" />
    case 'challenge_pending': return <Badge label="Challenge pending" variant="yellow" />
    case 'waiting': return <Badge label="Waiting for opponent" variant="yellow" />
    default: return <Badge label="Open" variant="gray" />
  }
}

const slotSubtitle = (t: TournamentItem) => {
  if (t.registered_teams_count === 2) return `${t.team_a_name} vs ${t.team_b_name}`
  if (t.registered_teams_count === 1) return `${t.team_a_name ?? t.team_b_name} joined · waiting for an opponent`
  if (t.slot_status === 'challenge_pending') return 'A team has sent a challenge for this match'
  return 'No teams yet — users can join or challenge from the app'
}

export const TournamentsPanel: React.FC<{
  event: EventItem
  onDeepChange?: (deep: boolean) => void
}> = ({ event, onDeepChange }) =>
  event.event_type === 'Cricket'
    ? <CricketLadderPanel event={event} onDeepChange={onDeepChange} />
    : <FixtureTournamentsPanel event={event} onDeepChange={onDeepChange} />

const FixtureTournamentsPanel: React.FC<{
  event: EventItem
  // Lets the parent hide its own extras (e.g. the Semi Final / Final tiles)
  // while a tournament is open or being created.
  onDeepChange?: (deep: boolean) => void
}> = ({ event, onDeepChange }) => {
  const qc = useQueryClient()
  const [view, setViewState] = useState<View>({ kind: 'list' })
  const setView = (v: View) => { setViewState(v); onDeepChange?.(v.kind !== 'list') }

  const [bannerFile, setBannerFile] = useState<File | null>(null)
  const [bannerError, setBannerError] = useState('')
  const bannerPreview = useMemo(() => (bannerFile ? URL.createObjectURL(bannerFile) : null), [bannerFile])
  useEffect(() => () => { if (bannerPreview) URL.revokeObjectURL(bannerPreview) }, [bannerPreview])
  const blankForm = { name: '', description: '', matchCount: '', overs: '', level: '' }
  const [form, setForm] = useState(blankForm)

  const seriesKey = ['tournament-series', event.id, 'initial_match']
  const { data: seriesList = [], isLoading } = useQuery<TournamentSeriesItem[]>({
    queryKey: seriesKey,
    queryFn: () => getTournamentSeries(event.id, 'initial_match'),
  })

  // Matches created before tournaments existed (no tournament attached).
  const { data: initialSlots = [] } = useQuery<TournamentItem[]>({
    queryKey: ['tournaments', event.id, 'initial_match', 'all'],
    queryFn: () => getTournaments(event.id, 'initial_match'),
  })
  const ungrouped = useMemo(() => initialSlots.filter(t => t.series == null), [initialSlots])

  const createMut = useMutation({
    mutationFn: () => {
      const n = form.matchCount.trim() === '' ? 0 : Number(form.matchCount)
      return createTournamentSeries({
        event: event.id, stage: 'initial_match', name: form.name.trim(), description: form.description.trim(),
        ...(n > 0 ? { match_count: n } : {}),
        ...(form.overs.trim() ? { overs: Number(form.overs) } : {}),
        ...(form.level ? { tournament_level: form.level } : {}),
        banner: bannerFile,
      })
    },
    onSuccess: s => {
      toast.success(s.fixture_count > 0
        ? `"${s.name}" created with ${s.fixture_count} matches — it now shows on the user app.`
        : `"${s.name}" created — add its matches whenever you're ready.`)
      qc.invalidateQueries({ queryKey: seriesKey })
      qc.invalidateQueries({ queryKey: ['tournaments', event.id] })
      setForm(blankForm)
      setBannerFile(null)
      setBannerError('')
      setView({ kind: 'detail', seriesId: s.id })
    },
    onError: (e: any) => {
      const d = e.response?.data
      toast.error(d?.detail || d?.match_count?.[0] || d?.overs?.[0] || d?.tournament_level?.[0] || d?.name?.[0] || uploadError(e, 'Could not create the tournament.'))
    },
  })

  const countNum = form.matchCount.trim() === '' ? null : Number(form.matchCount)
  const oversNum = form.overs.trim() === '' ? null : Number(form.overs)
  const oversInvalid = oversNum != null && (!Number.isInteger(oversNum) || oversNum < 1 || oversNum > 100)
  const countInvalid = countNum != null && (!Number.isInteger(countNum) || countNum < 0 || countNum > MAX_MATCHES)

  // ── Create ────────────────────────────────────────────────────────────
  if (view.kind === 'create') {
    return (
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-800">Create Tournament — {event.event_type}</h2>
          <button onClick={() => setView({ kind: 'list' })} className="text-xs text-blue-600 hover:underline">← Back</button>
        </div>
        <div className="border border-gray-200 rounded-xl p-4 max-w-lg">
          <div className="flex flex-col gap-4">
            <Input label="Tournament Name" placeholder="e.g. demo check"
              value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Description (optional)</label>
              <textarea
                rows={3} placeholder="Enter tournament description..."
                value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Tournament image (optional)</label>
              <input type="file" accept={IMAGE_ACCEPT}
                onChange={e => {
                  const f = e.target.files?.[0] ?? null
                  e.target.value = ''
                  if (!f) return
                  const problem = imageProblem(f)
                  setBannerError(problem ?? '')
                  setBannerFile(problem ? null : f)
                }} className="text-sm" />
              {bannerPreview && (
                <div className="mt-1 flex items-center gap-3">
                  <img src={bannerPreview} alt="Selected" className="h-20 w-36 object-cover rounded-lg border border-gray-200" />
                  <div className="text-xs text-gray-500">
                    <p className="truncate max-w-[16rem]">{bannerFile?.name}</p>
                    <button type="button" onClick={() => setBannerFile(null)} className="text-red-600 hover:underline">Remove</button>
                  </div>
                </div>
              )}
              {bannerError && <span className="text-xs text-red-600">{bannerError}</span>}
              <span className="text-xs text-gray-400">Shown on the tournament card in the admin and user apps. JPG, PNG, WEBP or GIF, up to {MAX_IMAGE_MB} MB.</span>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-gray-700">Number of matches (optional)</label>
              <div className="flex flex-wrap items-center gap-2">
                {QUICK_COUNTS.map(n => (
                  <button
                    key={n} type="button"
                    onClick={() => setForm({ ...form, matchCount: String(n) })}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors
                      ${form.matchCount === String(n) ? 'bg-indigo-50 border-indigo-400 text-indigo-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
                  >
                    {n} matches
                  </button>
                ))}
                <input
                  type="number" min={0} max={MAX_MATCHES} placeholder="Other"
                  value={form.matchCount} onChange={e => setForm({ ...form, matchCount: e.target.value })}
                  className="w-24 border border-gray-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                {form.matchCount !== '' && (
                  <button type="button" onClick={() => setForm({ ...form, matchCount: '' })} className="text-xs text-gray-500 hover:underline">
                    Clear
                  </button>
                )}
              </div>
              <span className="text-xs text-gray-400">
                {countInvalid
                  ? `Enter a whole number from 0 to ${MAX_MATCHES}.`
                  : countNum
                    ? `${countNum} empty matches will be created. Users join them or challenge a team from the app.`
                    : 'Leave blank to create the tournament now and add matches later.'}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-gray-700">Match format (applies to every match)</label>
              <div className="flex flex-wrap gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">Overs per innings</span>
                  <div className="flex gap-1.5">
                    {[5, 10, 20].map(n => (
                      <button key={n} type="button" onClick={() => setForm({ ...form, overs: String(n) })}
                        className={`px-2.5 py-1.5 rounded-lg text-sm border ${form.overs === String(n) ? 'bg-indigo-50 border-indigo-400 text-indigo-700' : 'border-gray-200 text-gray-600'}`}>{n}</button>
                    ))}
                    <input type="number" min={1} max={100} placeholder="Other" value={form.overs}
                      onChange={e => setForm({ ...form, overs: e.target.value })}
                      className="w-20 border border-gray-300 rounded-lg px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">Live-score level label (legacy)</span>
                  <select value={form.level} onChange={e => setForm({ ...form, level: e.target.value })}
                    className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white">
                    <option value="">Scorer chooses</option>
                    {TOURNAMENT_LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
              </div>
              <span className="text-xs text-red-500">{oversInvalid ? 'Overs must be a whole number from 1 to 100.' : ''}</span>
              <span className="text-xs text-gray-400">Players per side follow the squad rule: 11 players + 4 subs. Overs are locked in at live-score start. The legacy live-score label does not control Tamil Nadu hierarchy progression.</span>
            </div>

          </div>
          <div className="flex justify-end gap-2 mt-5">
            <Button variant="secondary" onClick={() => setView({ kind: 'list' })}>Cancel</Button>
            <Button loading={createMut.isPending} disabled={!form.name.trim() || countInvalid || oversInvalid} onClick={() => createMut.mutate()}>
              Create Tournament
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // ── Detail ────────────────────────────────────────────────────────────
  if (view.kind === 'detail') {
    const series = view.seriesId == null ? null : seriesList.find(s => s.id === view.seriesId) ?? null
    // A deleted/unknown tournament — fall back to the list.
    if (view.seriesId != null && !series && !isLoading) {
      return (
        <div>
          <button onClick={() => setView({ kind: 'list' })} className="text-xs text-blue-600 hover:underline">← Back to tournaments</button>
          <p className="text-sm text-gray-500 py-8 text-center">This tournament no longer exists.</p>
        </div>
      )
    }
    return (
      <TournamentDetail
        event={event}
        series={series}
        onBack={() => setView({ kind: 'list' })}
        onDeleted={() => setView({ kind: 'list' })}
      />
    )
  }

  // ── List ──────────────────────────────────────────────────────────────
  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="font-semibold text-gray-800">Tournaments</h3>
          <p className="text-xs text-gray-500">Click a tournament to see its matches and points table.</p>
        </div>
        <Button onClick={() => { setForm(blankForm); setView({ kind: 'create' }) }}>
          <Plus size={16} /> Create Tournament
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-gray-500 text-center py-8">Loading…</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {seriesList.map(s => (
            <button
              key={s.id}
              type="button"
              onClick={() => setView({ kind: 'detail', seriesId: s.id })}
              className="flex flex-col items-start gap-2 rounded-2xl border border-gray-200 bg-white p-5 text-left hover:border-indigo-400 hover:shadow-md transition-all"
            >
              {s.banner_url ? (
                <img src={s.banner_url} alt={s.name} className="w-full h-32 object-cover rounded-xl" />
              ) : (
                <div className="w-full h-32 rounded-xl bg-gradient-to-br from-indigo-500 to-slate-800 flex items-center justify-center">
                  <Trophy size={34} className="text-white/90" />
                </div>
              )}
              <div className="w-full flex items-center justify-between gap-2">
                <span className="font-semibold text-gray-800">{s.name}</span>
              </div>
              {s.description && <span className="text-xs text-gray-500 line-clamp-2">{s.description}</span>}
              <div className="flex flex-wrap gap-1.5 mt-1">
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                  {s.fixture_count} match{s.fixture_count !== 1 ? 'es' : ''}
                </span>
                {s.fixture_count > 0 && (
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${(s.open_slots ?? 0) > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                    {s.open_slots ?? 0} open
                  </span>
                )}
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                  {s.teams_count ?? 0} team{(s.teams_count ?? 0) !== 1 ? 's' : ''}
                </span>
              </div>
            </button>
          ))}

          {ungrouped.length > 0 && (
            <button
              type="button"
              onClick={() => setView({ kind: 'detail', seriesId: null })}
              className="flex flex-col items-start gap-2 rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-5 text-left hover:border-indigo-400 hover:shadow-md transition-all"
            >
              <div className="w-11 h-11 rounded-xl bg-gray-100 flex items-center justify-center">
                <Swords size={22} className="text-gray-500" />
              </div>
              <span className="font-semibold text-gray-800">Ungrouped matches</span>
              <span className="text-xs text-gray-500">Matches created before tournaments existed.</span>
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                {ungrouped.length} match{ungrouped.length !== 1 ? 'es' : ''}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => { setForm(blankForm); setView({ kind: 'create' }) }}
            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-gray-300 bg-white p-5 text-center text-gray-500 hover:border-indigo-400 hover:text-indigo-600 transition-all min-h-[140px]"
          >
            <Plus size={20} />
            <span className="text-sm font-medium">Create Tournament</span>
          </button>
        </div>
      )}
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════
// One tournament: its matches and its points table.
// `series === null` is the "ungrouped" bucket for matches that predate
// tournaments.
// ══════════════════════════════════════════════════════════════════════════
const TournamentDetail: React.FC<{
  event: EventItem
  series: TournamentSeriesItem | null
  onBack: () => void
  onDeleted: () => void
}> = ({ event, series, onBack, onDeleted }) => {
  const qc = useQueryClient()
  const [tab, setTab] = useState<'matches' | 'points'>('matches')
  const [openSlotId, setOpenSlotId] = useState<number | null>(null)
  const [addCount, setAddCount] = useState('1')

  const sid = series?.id ?? null
  const slotsKey = ['tournament-slots', event.id, sid]
  const matchesKey = ['tournament-matches-all', event.id, sid]

  const { data: allSlots = [], isLoading: slotsLoading } = useQuery<TournamentItem[]>({
    queryKey: slotsKey,
    queryFn: () => getTournaments(event.id, 'initial_match', sid ?? undefined),
  })
  // `series` filter is ignored by the API when undefined, so the ungrouped
  // bucket (series === null) has to be cut out client-side.
  const slots = useMemo(
    () => allSlots.filter(t => (sid == null ? t.series == null : t.series === sid)).sort((a, b) => a.id - b.id),
    [allSlots, sid],
  )

  const { data: matches = [] } = useQuery<MatchItem[]>({
    queryKey: matchesKey,
    queryFn: () => getMatches(event.id, 'initial_match', undefined, sid ?? undefined),
  })
  const matchBySlot = useMemo(() => {
    const m = new Map<number, MatchItem>()
    matches.forEach(x => { if (x.tournament != null && x.status !== 'cancelled') m.set(x.tournament, x) })
    return m
  }, [matches])

  const { data: teams = [] } = useQuery<TeamItem[]>({
    queryKey: ['tournament-teams', event.id],
    queryFn: () => getTeams(event.id),
  })

  const { data: points = [], isLoading: pointsLoading } = useQuery<PointsTableRow[]>({
    queryKey: ['points-table', event.id, 'initial_match', sid, 'tournament-detail'],
    queryFn: () => getPointsTable(event.id, 'initial_match', sid ?? undefined).then(r => r.results),
    enabled: tab === 'points',
  })

  const refresh = () => {
    qc.invalidateQueries({ queryKey: slotsKey })
    qc.invalidateQueries({ queryKey: matchesKey })
    qc.invalidateQueries({ queryKey: ['tournament-series', event.id] })
    qc.invalidateQueries({ queryKey: ['tournaments', event.id] })
  }

  const addMut = useMutation({
    mutationFn: (n: number) => addMatchesToTournament(series!.id, n),
    onSuccess: r => { toast.success(`${r.created} match${r.created !== 1 ? 'es' : ''} added.`); setAddCount('1'); refresh() },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not add matches.'),
  })

  const removeSlotMut = useMutation({
    mutationFn: (id: number) => deleteTournament(id),
    onSuccess: () => { toast.success('Match removed.'); refresh() },
    onError: (e: any) => toast.error(e.response?.data?.detail || e.response?.data?.[0] || 'Could not remove this match.'),
  })

  const deleteSeriesMut = useMutation({
    mutationFn: () => deleteTournamentSeries(series!.id),
    onSuccess: () => { toast.success('Tournament deleted.'); refresh(); onDeleted() },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not delete the tournament.'),
  })

  const teamById = (id: number) => teams.find(t => t.id === id)
  const name = series?.name ?? 'Ungrouped matches'
  const addN = Number(addCount)
  const addInvalid = !Number.isInteger(addN) || addN < 1 || addN + slots.length > MAX_MATCHES

  const filled = slots.filter(t => t.slot_status !== 'open' && t.slot_status != null).length

  const roster = (teamId: number | null | undefined, fallbackName?: string | null) => {
    const team = teamId ? teamById(teamId) : undefined
    return (
      <div key={teamId ?? fallbackName} className="border border-gray-100 rounded-lg p-3">
        <p className="font-medium text-gray-800 mb-1">{team?.name ?? fallbackName ?? '—'}</p>
        {team && (
          <p className="text-xs text-gray-500 mb-2">
            {team.registration_status === 'incomplete' ? '[Incomplete registration] ' : ''}Leader: {team.team_leader_name}{team.has_separate_manager ? ` · Manager: ${team.manager?.name}` : ''}{team.sponsors?.length ? ` · Sponsors: ${team.sponsors.map(x => x.name).join(', ')}` : ''} · {team.current_members}/{team.max_members} members · W {team.wins} L {team.losses}
          </p>
        )}
        {team?.members && (() => {
          const ok = team.members.filter(m => m.status === 'accepted')
          const ump = ok.find(m => m.member_type === 'umpire')
          const men = ok.find(m => m.member_type === 'mentor')
          return (
            <div className="grid grid-cols-1 gap-1 mb-2 bg-indigo-50/60 border border-indigo-100 rounded-lg p-2 text-xs">
              <span><span className="text-gray-500">Umpire:</span> <b className="text-gray-800">{ump?.user_name ?? 'Not assigned'}</b></span>
              <span><span className="text-gray-500">Score Card Mentor:</span> <b className="text-gray-800">{men?.user_name ?? 'Not assigned'}</b></span>
            </div>
          )
        })()}
        {!team?.members || team.members.length === 0 ? (
          <p className="text-xs text-gray-400">No roster info available.</p>
        ) : (
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {team.members.map(mem => (
              <div key={mem.id} className="flex items-center justify-between text-xs">
                <span className="text-gray-700">{mem.user_name}</span>
                <span className="text-gray-400">
                  {mem.member_type_display}{mem.position ? ` · ${mem.position}` : ''} · {mem.status_display}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <button onClick={onBack} className="text-xs text-blue-600 hover:underline">← Back to tournaments</button>
        {series && (
          <button
            onClick={() => {
              if (window.confirm(`Delete the tournament "${series.name}" and all of its matches? This cannot be undone.`)) deleteSeriesMut.mutate()
            }}
            disabled={deleteSeriesMut.isPending}
            className="flex items-center gap-1 text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
          >
            <Trash2 size={13} /> Delete tournament
          </button>
        )}
      </div>

      <div className="mb-4">
        {series?.banner_url && <img src={series.banner_url} alt={name} className="w-full max-h-48 object-cover rounded-xl mb-3" />}
        <div className="flex items-center gap-2 flex-wrap">
          <Trophy size={20} className="text-indigo-600" />
          <h2 className="text-lg font-semibold text-gray-800">{name}</h2>
          {series && (
            <label className="text-xs text-blue-600 hover:underline cursor-pointer ml-2">
              {series.banner_url ? 'Change image' : 'Add image'}
              <input type="file" accept={IMAGE_ACCEPT} className="hidden"
                onChange={async e => {
                  const input = e.target
                  const f = input.files?.[0]
                  input.value = ''   // so choosing the same file again still fires
                  if (!f) return
                  const problem = imageProblem(f)
                  if (problem) { toast.error(problem); return }
                  const t = toast.loading('Uploading image…')
                  try {
                    await updateTournamentBanner(series.id, f)
                    toast.success('Image updated.', { id: t })
                    refresh(); qc.invalidateQueries({ queryKey: ['tournament-series', event.id] })
                  } catch (err: any) {
                    toast.error(uploadError(err, 'Could not upload the image.'), { id: t })
                  }
                }} />
            </label>
          )}
        </div>
        {series?.description && <p className="text-sm text-gray-500 mt-1">{series.description}</p>}
        <p className="text-xs text-gray-500 mt-1">
          {slots.length} match{slots.length !== 1 ? 'es' : ''} · {filled} with teams · {series?.teams_count ?? '—'} team{series?.teams_count === 1 ? '' : 's'}
        </p>
      </div>

      <div className="flex gap-1 mb-5 bg-gray-100 p-1 rounded-lg w-fit">
        {([['matches', 'Matches', Swords], ['points', 'Points Table', BarChart3]] as const).map(([key, label, Icon]) => (
          <button
            key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-colors
              ${tab === key ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {tab === 'matches' && (
        <div>
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <h3 className="font-semibold text-gray-800">Initial Match</h3>
            <Badge variant="blue" label={`${slots.length} match${slots.length !== 1 ? 'es' : ''}`} />
            {series?.overs ? <Badge variant="gray" label={`${series.overs} overs`} /> : null}
            {series?.tournament_level ? <Badge variant="gray" label={`${series.tournament_level}`} /> : null}
          </div>
          {slotsLoading ? (
            <p className="text-sm text-gray-500 text-center py-8">Loading…</p>
          ) : slots.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8 border border-dashed border-gray-200 rounded-xl">
              No matches in this tournament yet{series ? ' — add some below.' : '.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {slots.map(t => {
                const m = matchBySlot.get(t.id)
                const hasTeams = (t.registered_teams_count ?? 0) > 0
                const expanded = openSlotId === t.id
                return (
                  <div key={t.id} className={`rounded-xl border bg-white p-4 ${expanded ? 'border-indigo-300 sm:col-span-2' : 'border-gray-200'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        disabled={!hasTeams && !m}
                        onClick={() => setOpenSlotId(expanded ? null : t.id)}
                        className="text-left flex-1 min-w-0 disabled:cursor-default"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-gray-800">{t.name}</span>
                          {slotBadge(t)}
                        </div>
                        <p className="text-xs text-gray-500 mt-1">{slotSubtitle(t)}</p>
                        {m?.cricket?.result_text && <p className="text-xs font-medium text-emerald-700 mt-1">{m.cricket.result_text}</p>}
                        {m && (m.status === 'live' || m.status === 'completed') && !m.cricket?.active && (
                          <p className="text-xs font-semibold text-gray-700 mt-1">Score: {m.team_a_score ?? '–'} — {m.team_b_score ?? '–'}</p>
                        )}
                        {m?.cricket?.active && m.cricket.innings && (
                          <div className="mt-1 space-y-0.5">
                            {Object.values(m.cricket.innings).map((inn, i) => (
                              <p key={i} className="text-xs text-gray-600">
                                {inn.batting_team === m.team_a ? m.team_a_name : m.team_b_name} — {inn.score_string} ({inn.overs_display} ov)
                              </p>
                            ))}
                          </div>
                        )}
                      </button>
                      {series && !hasTeams && !m && t.slot_status !== 'challenge_pending' && (
                        <button
                          title="Remove this match"
                          onClick={() => { if (window.confirm(`Remove ${t.name}?`)) removeSlotMut.mutate(t.id) }}
                          className="p-1 text-gray-300 hover:text-red-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>

                    {expanded && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                        {roster(t.team_a, t.team_a_name)}
                        {t.team_b ? roster(t.team_b, t.team_b_name) : (
                          <div className="border border-dashed border-gray-200 rounded-lg p-3 flex items-center gap-2 text-xs text-gray-400">
                            <Users size={14} /> Waiting for an opponent
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {series && (
            <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-gray-100">
              <span className="text-sm text-gray-600">Add more matches:</span>
              <input
                type="number" min={1} max={MAX_MATCHES} value={addCount} onChange={e => setAddCount(e.target.value)}
                className="w-20 border border-gray-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <Button variant="secondary" loading={addMut.isPending} disabled={addInvalid} onClick={() => addMut.mutate(addN)}>
                <Plus size={14} /> Add
              </Button>
              {addN + slots.length > MAX_MATCHES && (
                <span className="text-xs text-red-500">A tournament can have at most {MAX_MATCHES} matches.</span>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'points' && (
        pointsLoading ? (
          <p className="text-sm text-gray-500 text-center py-8">Loading…</p>
        ) : points.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8 border border-dashed border-gray-200 rounded-xl">
            No teams in this tournament yet — the points table fills in as teams join matches and results come in.
          </p>
        ) : (
          <div className="overflow-x-auto">
            {series == null && (
              <p className="text-xs text-gray-400 mb-2">Combined table for every Initial Match of this game.</p>
            )}
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-1.5 px-2">#</th>
                  <th className="py-1.5 px-2">Team</th>
                  <th className="py-1.5 px-2 text-center">P</th>
                  <th className="py-1.5 px-2 text-center">W</th>
                  <th className="py-1.5 px-2 text-center">L</th>
                  <th className="py-1.5 px-2 text-center">T</th>
                  <th className="py-1.5 px-2 text-center">NR</th>
                  <th className="py-1.5 px-2 text-center">Pts</th>
                </tr>
              </thead>
              <tbody>
                {points.map(row => {
                  // Top 4 qualify for the Semi Final — only meaningful once
                  // there are 4 teams and results in.
                  const qualified = row.qualified && row.played > 0 && points.length >= 4
                  return (
                    <tr key={row.team} className={`border-b border-gray-100 ${qualified ? 'bg-emerald-50' : ''}`}>
                      <td className="py-1.5 px-2">{row.rank}</td>
                      <td className="py-1.5 px-2 font-medium text-gray-800">
                        {row.team_name}
                        {qualified && <span className="ml-2 text-xs font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">Qualified</span>}
                        {!qualified && row.provisional_qualifier && <span className="ml-2 text-xs font-semibold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">Provisional</span>}
                      </td>
                      <td className="py-1.5 px-2 text-center">{row.played}</td>
                      <td className="py-1.5 px-2 text-center">{row.won}</td>
                      <td className="py-1.5 px-2 text-center">{row.lost}</td>
                      <td className="py-1.5 px-2 text-center">{row.tied ?? 0}</td>
                      <td className="py-1.5 px-2 text-center">{row.nr ?? 0}</td>
                      <td className="py-1.5 px-2 text-center font-semibold">{row.points}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  )
}
