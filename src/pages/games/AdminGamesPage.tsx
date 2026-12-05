import React, { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import {
  getEvents, createEvent, deleteEvent,
  getTeams, getChallenges, approveChallenge, rejectChallenge,
  acceptChallengeAsOpponent, declineChallengeAsOpponent,
  getTournaments, createTournament, getTournamentSeries, createTournamentSeries,
  getMatches, goLiveMatch, updateMatchScore, completeMatch, updateMatchStage, getPointsTable, advanceToSemiFinal, advanceToFinal,
  type EventItem, type TeamItem, type ChallengeRequestItem, type TournamentItem, type TournamentSeriesItem, type TournamentStage,
  type MatchItem, type PointsTableRow,
} from '../../api/games'
import { Plus, Trash2, CheckCircle, XCircle, Users, Trophy, Radio, Flag, BarChart3 } from 'lucide-react'
import { TournamentsPanel } from './TournamentsPanel'

const fmt = (d: string) => {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const challengeStatusBadge = (s: string) => {
  const map: Record<string, 'green' | 'yellow' | 'red'> = { approved: 'green', pending: 'yellow', rejected: 'red' }
  return <Badge label={s} variant={map[s] ?? 'gray'} />
}

const opponentStatusBadge = (s: string) => {
  const map: Record<string, 'green' | 'yellow' | 'red'> = { accepted: 'green', pending: 'yellow', declined: 'red' }
  const label = s === 'accepted' ? 'Opponent accepted' : s === 'declined' ? 'Opponent declined' : 'Awaiting opponent'
  return <Badge label={label} variant={map[s] ?? 'gray'} />
}

type Tab = 'events' | 'challenges' | 'matches'

// Sport picker shown as its own step before the rest of the Create Game
// form — "Other" drops through to a free-text field on the details step
// so a sport outside this list can still be typed in, same as before.
const SPORT_TILES: { name: string; emoji: string }[] = [
  { name: 'Cricket', emoji: '🏏' },
  { name: 'Football', emoji: '⚽' },
  { name: 'Volleyball', emoji: '🏐' },
  { name: 'Basketball', emoji: '🏀' },
  { name: 'Badminton', emoji: '🏸' },
  { name: 'Tennis', emoji: '🎾' },
  { name: 'Other', emoji: '➕' },
]
const sportEmoji = (sport: string) => SPORT_TILES.find(s => s.name === sport)?.emoji ?? '🏆'

// Same tile-picker pattern as sports: a tournament belongs to a stage —
// Initial Match, Semi Final, or Final — picked before the details form.
const STAGE_TILES: { key: TournamentStage; label: string; icon: typeof Flag; description: string }[] = [
  { key: 'initial_match', label: 'Initial Match', icon: Flag, description: 'League stage — every team plays; the points table decides who advances.' },
  { key: 'semi_final',    label: 'Semi Final',    icon: Users, description: 'Top 4 from the Initial Match points table battle it out.' },
  { key: 'final',         label: 'Final',         icon: Trophy, description: 'The two Semi Final winners play for the title.' },
]
const stageLabel = (stage: TournamentStage | null) => STAGE_TILES.find(s => s.key === stage)?.label ?? ''

const emptyForm = { name: '', event_type: '', max_participants: '', description: '' }
const emptyTourForm = {
  name: '', date: '', time: '', venue: '',
  registration_open_date: '', registration_close_date: '', max_teams: '8', description: '',
}

export const AdminGamesPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>('events')
  const tabs: { key: Tab; label: string }[] = [
    { key: 'events', label: 'Events' },
    { key: 'challenges', label: 'Challenge Approvals' },
    { key: 'matches', label: 'Match Schedule' },
  ]

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">Events & Tournaments</h1>
      </div>

      <div className="flex gap-1 mb-6 bg-gray-100 p-1 rounded-lg w-fit">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors
              ${tab === t.key ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'events' && <EventsTab />}
      {tab === 'challenges' && <ChallengesTab />}
      {tab === 'matches' && <MatchesTab />}
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════
// EVENTS — create + list. Each event row also has a "Create Tournament"
// action so admins can add a tournament under that event right from here.
// ══════════════════════════════════════════════════════════════════════════
// Three stage cards for one event — Cricket (or any sport) drills straight
// into these from the sport grid, each showing how many matches exist for
// that stage so far. Clicking one opens the Points Table for that stage.
export const StageCardsRow: React.FC<{
  event: EventItem
  onOpenStage: (stage: TournamentStage) => void
  // Which stage cards to show. Initial Match is no longer one of them —
  // it's replaced by the Tournaments list (see TournamentsPanel), where
  // each tournament holds its own matches and points table.
  stages?: TournamentStage[]
}> = ({ event, onOpenStage, stages }) => {
  const { data: matches = [] } = useQuery<MatchItem[]>({
    queryKey: ['event-matches-by-stage', event.id],
    queryFn: () => getMatches(event.id),
  })

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
      {STAGE_TILES.filter(s => !stages || stages.includes(s.key)).map(s => {
        const count = matches.filter(m => m.stage === s.key).length
        return (
          <button
            key={s.key}
            onClick={() => onOpenStage(s.key)}
            className="flex flex-col items-start gap-2 rounded-2xl border border-gray-200 bg-white p-5 text-left hover:border-indigo-400 hover:shadow-md transition-all"
          >
            <div className="w-11 h-11 rounded-xl bg-indigo-50 flex items-center justify-center">
              <s.icon size={22} className="text-indigo-600" />
            </div>
            <span className="font-semibold text-gray-800">{s.label}</span>
            <span className="text-xs text-gray-500">{s.description}</span>
            <span className={`text-xs font-medium mt-1 px-2 py-0.5 rounded-full ${count > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
              {count > 0 ? `${count} match${count !== 1 ? 'es' : ''} created` : 'No matches yet'}
            </span>
          </button>
        )
      })}
    </div>
  )
}

const EventsTab: React.FC = () => {
  const qc = useQueryClient()
  const [createOpen, setCreateOpen] = useState(false)
  // Create Game is a two-step flow: pick a sport first (a tappable game
  // grid — Cricket, Football, etc.), then the rest of the details.
  const [createStep, setCreateStep] = useState<'sport' | 'details'>('sport')
  const [form, setForm] = useState(emptyForm)
  const [bannerFile, setBannerFile] = useState<File | null>(null)
  const [rosterEvent, setRosterEvent] = useState<EventItem | null>(null)
  const [tourEvent, setTourEvent] = useState<EventItem | null>(null)
  const [tourStage, setTourStage] = useState<TournamentStage | null>(null)
  const [tourForm, setTourForm] = useState(emptyTourForm)
  // Creating a fixture is now 2 real, separate entities: first a named
  // Tournament Series (e.g. "IPL" — just name + description, its own
  // backend record), then the actual dated fixtures created inside it.
  // null = browsing series cards for the current stage.
  const [selectedSeries, setSelectedSeries] = useState<TournamentSeriesItem | null>(null)
  const [creatingSeries, setCreatingSeries] = useState(false)
  const [seriesForm, setSeriesForm] = useState({ name: '', description: '' })
  const [creatingFixture, setCreatingFixture] = useState(false)
  const [tourBanner, setTourBanner] = useState<File | null>(null)
  // Browsing is sport-first: a grid of sport cards, click one to move
  // inside and see (and manage) just that sport's events + tournaments.
  const [selectedSport, setSelectedSport] = useState<string | null>(null)
  const [activeEventId, setActiveEventId] = useState<number | null>(null)
  // True while a tournament is open / being created, so the Semi Final and
  // Final tiles below the tournaments list get out of the way.
  const [, setTournamentOpen] = useState(false)
  const [ptEvent, setPtEvent] = useState<EventItem | null>(null)
  const [ptStage, setPtStage] = useState<TournamentStage>('initial_match')
  // Which Tournament Series' Semi Final/Final auto-assign flow is active
  // (e.g. "IPL") — required now, since standings/qualification/Semi Final
  // are all scoped per series, not per event+stage alone.
  const [ptSeries, setPtSeries] = useState<TournamentSeriesItem | null>(null)
  // "End Initial Match" asks for the Semi Final date/venue before creating
  // those 2 matches — not silently auto-assigned.
  const [advanceForm, setAdvanceForm] = useState<{ open: boolean; date: string; time: string; venue: string }>({
    open: false, date: '', time: '16:00', venue: '',
  })
  // "End Semi Final" — same pattern, but drives the 2-step Qualifier 2 →
  // Final progression instead.
  const [advanceFinalForm, setAdvanceFinalForm] = useState<{ open: boolean; date: string; time: string; venue: string }>({
    open: false, date: '', time: '16:00', venue: '',
  })
  // Viewing one created tournament fixture's matches + each team's full
  // roster — opened from the "Existing tournaments" list.
  const [viewTournament, setViewTournament] = useState<TournamentItem | null>(null)
  // Card-then-inside pattern for Semi Final 1 / Semi Final 2, same as the
  // stage cards themselves — clicking one reveals just that match's setup
  // or details, nothing else, until "← Back" is clicked.
  const [selectedSemiSlot, setSelectedSemiSlot] = useState<1 | 2 | 'progress' | null>(null)

  const { data: events = [], isLoading } = useQuery<EventItem[]>({
    queryKey: ['admin-events'],
    queryFn: getEvents,
  })

  const { data: teams = [] } = useQuery<TeamItem[]>({
    queryKey: ['admin-teams', rosterEvent?.id],
    queryFn: () => getTeams(rosterEvent!.id),
    enabled: !!rosterEvent,
  })

  // Tournament Series cards for whichever stage is open (e.g. "IPL").
  const { data: seriesList = [] } = useQuery<TournamentSeriesItem[]>({
    queryKey: ['tournament-series', tourEvent?.id, tourStage],
    queryFn: () => getTournamentSeries(tourEvent!.id, tourStage!),
    enabled: !!tourEvent && !!tourStage,
  })

  const { data: tournaments = [] } = useQuery<TournamentItem[]>({
    queryKey: ['tournaments', tourEvent?.id, tourStage, selectedSeries?.id],
    queryFn: () => getTournaments(tourEvent!.id, tourStage!, selectedSeries!.id),
    enabled: !!tourEvent && !!tourStage && !!selectedSeries,
  })

  // Unfiltered by stage — just so the stage-picker cards below can show
  // "already created" vs "not created yet" before you click into one.
  const { data: allTournamentsForEvent = [] } = useQuery<TournamentItem[]>({
    queryKey: ['tournaments', tourEvent?.id, 'all'],
    queryFn: () => getTournaments(tourEvent!.id),
    enabled: !!tourEvent,
  })

  const { data: pointsTable = [], isLoading: pointsLoading } = useQuery<PointsTableRow[]>({
    queryKey: ['points-table', ptEvent?.id, ptStage, ptSeries?.id],
    queryFn: () => getPointsTable(ptEvent!.id, ptStage, ptSeries?.id).then(r => r.results),
    enabled: !!ptEvent,
  })

  // Which Initial Match series feeds this Semi Final series' qualifiers —
  // there's no direct link between the two in the data model, so this
  // matches by name convention ("IPL" Semi Final series -> "IPL" Initial
  // Match series), same as the seeder names them.
  const { data: initialMatchSeriesList = [] } = useQuery<TournamentSeriesItem[]>({
    queryKey: ['tournament-series', ptEvent?.id, 'initial_match'],
    queryFn: () => getTournamentSeries(ptEvent!.id, 'initial_match'),
    enabled: !!ptEvent && ptStage === 'semi_final' && !!ptSeries,
  })
  const initialMatchSeriesForPt = ptSeries
    ? initialMatchSeriesList.find(s => s.name === ptSeries.name.replace(/ — Semi Final$/, ''))
    : undefined

  // Who's actually in the Semi Final — the top 4 from the Initial Match
  // points table — shown as the "4 team battle" even before any Semi
  // Final match has been played yet (so the pointsTable above is empty).
  const { data: initialQualifiers = [] } = useQuery<PointsTableRow[]>({
    queryKey: ['points-table', ptEvent?.id, 'initial_match', 'qualifiers', initialMatchSeriesForPt?.id],
    queryFn: () => getPointsTable(ptEvent!.id, 'initial_match', initialMatchSeriesForPt!.id).then(r => r.results.filter(row => row.qualified)),
    enabled: !!ptEvent && ptStage === 'semi_final' && !!initialMatchSeriesForPt,
  })

  const createMut = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('name', form.name)
      fd.append('event_type', form.event_type)
      fd.append('max_participants', form.max_participants)
      fd.append('description', form.description)
      // Event model still requires these under the hood — filled with sane
      // defaults so the create form only asks what's specified.
      const today = new Date().toISOString().slice(0, 10)
      fd.append('event_date', today)
      fd.append('event_time', '09:00')
      fd.append('venue', 'TBD')
      fd.append('registration_start_date', today)
      fd.append('registration_end_date', today)
      fd.append('max_teams', form.max_participants || '10')
      if (bannerFile) fd.append('banner', bannerFile)
      return createEvent(fd)
    },
    onSuccess: (created: any) => {
      if (created?.id) setActiveEventId(created.id)
      toast.success('Game created — it now shows on the user app.')
      qc.invalidateQueries({ queryKey: ['admin-events'] })
      setCreateOpen(false)
      setCreateStep('sport')
      setForm(emptyForm)
      setBannerFile(null)
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || JSON.stringify(e.response?.data) || 'Could not create event.'),
  })

  const openCreate = () => {
    // Opened from inside a sport card, it's already known — skip straight
    // to the details step. Opened from the top-level sport grid, ask first.
    const known = selectedSport && selectedSport !== 'Other'
    setForm({ ...emptyForm, event_type: known ? selectedSport! : '' })
    setBannerFile(null)
    setCreateStep(known ? 'details' : 'sport')
    setCreateOpen(true)
  }
  const closeCreate = () => { setCreateOpen(false); setCreateStep('sport') }
  const pickSport = (sport: string) => {
    // One game per sport — if it exists, go into it (tournaments are created there).
    if (sport !== 'Other' && events.some(e => (e.event_type || '').toLowerCase() === sport.toLowerCase())) {
      toast(`${sport} already exists — create tournaments inside it.`)
      setCreateOpen(false); setCreateStep('sport'); setSelectedSport(sport); setActiveEventId(null)
      return
    }
    setForm({ ...form, event_type: sport === 'Other' ? '' : sport })
    setCreateStep('details')
  }

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteEvent(id),
    onSuccess: () => { toast.success('Event deleted.'); qc.invalidateQueries({ queryKey: ['admin-events'] }) },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not delete event.'),
  })

  const closeTournament = () => {
    setTourEvent(null); setTourStage(null); setViewTournament(null)
    setSelectedSeries(null); setCreatingSeries(false); setCreatingFixture(false)
  }
  // Every stage now goes through the same series-card flow first — click
  // the stage card, see series cards (e.g. "IPL"), click one to go
  // inside. What "inside" means differs: Initial Match shows that
  // series' fixture cards (created manually); Semi Final/Final jump
  // straight into the auto-assign view (see selectSeries below) since
  // those matches are always auto-assigned from results, never manually
  // created — the series there is just the grouping label.
  const openStageDirect = (e: EventItem, stage: TournamentStage) => {
    setSelectedSemiSlot(null)
    setViewTournament(null)
    setSelectedSeries(null)
    setCreatingSeries(false)
    setCreatingFixture(false)
    setPtSeries(null)
    setTourEvent(e)
    setTourStage(stage)
    setTourForm(f => ({ ...f, max_teams: '2' }))
  }

  // Clicking a series card: Initial Match shows that series' fixture
  // cards; Semi Final/Final jump straight into the existing auto-assign
  // view (Points Table modal's semi_final/final content), carrying the
  // series name along just as a label — the auto-assign endpoints don't
  // take a series, since those matches are always auto-assigned from
  // results, not picked from a specific series.
  const selectSeries = (series: TournamentSeriesItem) => {
    if (tourStage === 'semi_final' || tourStage === 'final') {
      setPtEvent(tourEvent)
      setPtStage(tourStage)
      setPtSeries(series)
      return
    }
    setSelectedSeries(series)
  }

  const { data: viewTournamentMatches = [] } = useQuery<MatchItem[]>({
    queryKey: ['tournament-matches', viewTournament?.id],
    queryFn: () => getMatches(viewTournament!.event, undefined, viewTournament!.id),
    enabled: !!viewTournament,
  })
  const { data: viewTournamentTeams = [] } = useQuery<TeamItem[]>({
    queryKey: ['tournament-teams', viewTournament?.event],
    queryFn: () => getTeams(viewTournament!.event),
    enabled: !!viewTournament,
  })
  const teamWithRoster = (id: number) => viewTournamentTeams.find(t => t.id === id)

  const createTourMut = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('event', String(tourEvent!.id))
      // Initial Match tournaments are created flat, one at a time, with no
      // Tournament Series grouping — only append `series` when one is
      // actually selected (Semi Final/Final still go through a series).
      if (selectedSeries) fd.append('series', String(selectedSeries.id))
      fd.append('stage', tourStage!)
      if (tourStage === 'initial_match') {
        // Admin only enters a name + optional description for an Initial
        // Match tournament — no Team 1/Team 2, no match/live-score details.
        // Everything else the model still needs gets a sane default
        // server-side (see backend TournamentSerializer.validate).
        fd.append('name', tourForm.name)
        fd.append('description', tourForm.description)
        fd.append('max_teams', '2')
      } else {
        Object.entries(tourForm).forEach(([k, v]) => fd.append(k, v))
        if (tourBanner) fd.append('banner', tourBanner)
      }
      return createTournament(fd)
    },
    onSuccess: () => {
      toast.success(tourStage === 'initial_match' ? `"${tourForm.name}" created — now live on the User app.` : `Fixture created in ${selectedSeries?.name}.`)
      qc.invalidateQueries({ queryKey: ['tournaments', tourEvent?.id, tourStage, selectedSeries?.id] })
      qc.invalidateQueries({ queryKey: ['tournaments', tourEvent?.id, 'all'] })
      qc.invalidateQueries({ queryKey: ['tournament-series', tourEvent?.id, tourStage] })
      setTourForm(emptyTourForm)
      setTourBanner(null)
      setCreatingFixture(false)
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not create tournament.'),
  })

  // Step 1 — a named Tournament Series (e.g. "IPL"), a real backend record
  // on its own, created before any dated fixtures go inside it.
  const createSeriesMut = useMutation({
    mutationFn: () => createTournamentSeries({
      event: tourEvent!.id, stage: tourStage!, name: seriesForm.name, description: seriesForm.description,
    }),
    onSuccess: series => {
      toast.success(`"${series.name}" created.`)
      qc.invalidateQueries({ queryKey: ['tournament-series', tourEvent?.id, tourStage] })
      setSeriesForm({ name: '', description: '' })
      setCreatingSeries(false)
      setSelectedSeries(series)
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not create the tournament series.'),
  })

  // "End Initial Match" — takes the points-table top 4 and creates the 2
  // Semi Final matches (Quarter 1 = rank1 v rank4, Quarter 2 = rank2 v
  // rank3) using the date/venue the admin picked. Idempotent on the
  // backend, so re-clicking is harmless.
  const advanceMut = useMutation({
    mutationFn: () => advanceToSemiFinal(ptEvent!.id, {
      series: ptSeries?.id,
      date: advanceForm.date || undefined,
      time: advanceForm.time || undefined,
      venue: advanceForm.venue || undefined,
    }),
    onSuccess: res => {
      toast.success(res.detail)
      qc.invalidateQueries({ queryKey: ['points-table', ptEvent?.id] })
      qc.invalidateQueries({ queryKey: ['semi-matches', ptEvent?.id, ptSeries?.id] })
      setAdvanceForm({ open: false, date: '', time: '16:00', venue: '' })
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not set up the Semi Final.'),
  })

  // Same problem one stage over: the Final tab's series (e.g. "IPL —
  // Final") is a different record from the Semi Final tab's series ("IPL
  // — Semi Final") that actually holds the SF1/SF2/Qualifier 2 matches —
  // resolve to that one by the same name convention, for whichever tab
  // is open, since semiMatches/finalMatches always need the real one.
  const { data: semiFinalSeriesList = [] } = useQuery<TournamentSeriesItem[]>({
    queryKey: ['tournament-series', ptEvent?.id, 'semi_final'],
    queryFn: () => getTournamentSeries(ptEvent!.id, 'semi_final'),
    enabled: !!ptEvent && ptStage === 'final' && !!ptSeries,
  })
  const bracketSeries = ptStage === 'semi_final' ? ptSeries
    : ptSeries ? semiFinalSeriesList.find(s => s.name === `${ptSeries.name.replace(/ — Final$/, '')} — Semi Final`)
    : undefined

  // Raw Semi Final-stage matches (not points-table rows) — needed to know
  // each match's actual winner/loser for the Qualifier 2 → Final flow.
  // Ordered by creation: [0]=Semi Final 1, [1]=Semi Final 2, [2]=Qualifier 2
  // (once created).
  const { data: semiMatches = [] } = useQuery<MatchItem[]>({
    queryKey: ['semi-matches', ptEvent?.id, bracketSeries?.id],
    queryFn: () => getMatches(ptEvent!.id, 'semi_final', undefined, bracketSeries?.id).then(rows => [...rows].sort((a, b) => a.id - b.id)),
    enabled: !!ptEvent && (ptStage === 'semi_final' || ptStage === 'final') && !!bracketSeries,
  })
  const { data: finalMatches = [] } = useQuery<MatchItem[]>({
    queryKey: ['final-matches', ptEvent?.id, bracketSeries?.id],
    queryFn: () => getMatches(ptEvent!.id, 'final', undefined, bracketSeries?.id),
    enabled: !!ptEvent && (ptStage === 'semi_final' || ptStage === 'final') && !!bracketSeries,
  })
  // Full team rosters for whichever event the Points Table modal is open
  // on — used to show player details inside a Semi Final / Final card.
  const { data: ptEventTeams = [] } = useQuery<TeamItem[]>({
    queryKey: ['pt-event-teams', ptEvent?.id],
    queryFn: () => getTeams(ptEvent!.id),
    enabled: !!ptEvent && (ptStage === 'semi_final' || ptStage === 'final'),
  })
  const rosterFor = (teamId: number) => ptEventTeams.find(t => t.id === teamId)
  // A team's Initial Match points-table line (how they qualified) — looked
  // up by id since a completed Semi Final match doesn't carry it directly.
  const qualifierStats = (teamId: number) => initialQualifiers.find(q => q.team === teamId)
  const matchWinner = (m: MatchItem) => {
    if (m.status !== 'completed') return null
    const winnerId = m.cricket?.winner_team
    if (winnerId === m.team_a) return { id: m.team_a, name: m.team_a_name }
    if (winnerId === m.team_b) return { id: m.team_b, name: m.team_b_name }
    if (m.team_a_score != null && m.team_b_score != null && m.team_a_score !== m.team_b_score) {
      return m.team_a_score > m.team_b_score ? { id: m.team_a, name: m.team_a_name } : { id: m.team_b, name: m.team_b_name }
    }
    return null
  }
  const [sf1, sf2, qualifier2] = semiMatches
  const sf1Winner = sf1 ? matchWinner(sf1) : null
  const sf2Winner = sf2 ? matchWinner(sf2) : null
  const qualifier2Winner = qualifier2 ? matchWinner(qualifier2) : null

  // Shared rich match card — result/score plus both teams' full rosters —
  // used for the Semi Final cards, Qualifier 2, and the Final so all of
  // them show the same level of detail once a match exists.
  const MatchDetailCard: React.FC<{ m: MatchItem; label: string }> = ({ m, label }) => (
    <div className="space-y-4">
      <div className="border border-gray-200 rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="font-semibold text-gray-800">{label}</p>
          <Badge label={m.status} variant={m.status === 'completed' ? 'blue' : m.status === 'live' ? 'red' : 'gray'} />
        </div>
        <p className="text-sm font-medium text-gray-800">{m.team_a_name} vs {m.team_b_name}</p>
        <p className="text-xs text-gray-500 mt-1">{fmt(m.date)} · {m.time} · {m.venue}</p>
        {m.cricket?.result_text && (
          <p className="text-sm font-medium text-emerald-700 mt-2">{m.cricket.result_text}</p>
        )}
        {m.cricket?.innings && Object.keys(m.cricket.innings).length > 0 && (
          <div className="mt-2 space-y-0.5">
            {Object.values(m.cricket.innings).map((inn, i) => (
              <p key={i} className="text-xs text-gray-600">
                {inn.batting_team === m.team_a ? m.team_a_name : m.team_b_name}
                {' — '}{inn.score_string} ({inn.overs_display} ov)
              </p>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[m.team_a, m.team_b].map(teamId => {
          const stats = qualifierStats(teamId)
          const team = rosterFor(teamId)
          return (
            <div key={teamId} className="border border-gray-100 rounded-lg p-3">
              <p className="font-medium text-gray-800 mb-1">{team?.name ?? (teamId === m.team_a ? m.team_a_name : m.team_b_name)}</p>
              {stats && (
                <p className="text-xs text-gray-500 mb-2">
                  Initial Match: #{stats.rank} · P{stats.played} W{stats.won} L{stats.lost}
                  {stats.nrr != null ? ` · NRR ${stats.nrr > 0 ? '+' : ''}${stats.nrr.toFixed(3)}` : ''} · {stats.points} pts
                </p>
              )}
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
        })}
      </div>
    </div>
  )

  // Drives the "End Semi Final" section of the Points Table modal.
  const finalPhase: 'final_set' | 'need_semis' | 'awaiting_semis' | 'ready_for_qualifier2'
    | 'awaiting_qualifier2' | 'ready_for_final' =
    finalMatches.length > 0 ? 'final_set'
    : semiMatches.length < 2 ? 'need_semis'
    : !sf1Winner || !sf2Winner ? 'awaiting_semis'
    : semiMatches.length === 2 ? 'ready_for_qualifier2'
    : !qualifier2Winner ? 'awaiting_qualifier2'
    : 'ready_for_final'

  // "End Semi Final" — IPL-style: Semi Final 1 winner goes straight to the
  // Final; Semi Final 1 loser plays Semi Final 2 winner in "Qualifier 2"
  // for the other Final spot. Same call is reused for both steps — the
  // backend figures out which step comes next.
  const advanceFinalMut = useMutation({
    mutationFn: () => advanceToFinal(ptEvent!.id, {
      series: bracketSeries?.id,
      date: advanceFinalForm.date || undefined,
      time: advanceFinalForm.time || undefined,
      venue: advanceFinalForm.venue || undefined,
    }),
    onSuccess: res => {
      toast.success(res.detail)
      qc.invalidateQueries({ queryKey: ['semi-matches', ptEvent?.id, bracketSeries?.id] })
      qc.invalidateQueries({ queryKey: ['final-matches', ptEvent?.id, bracketSeries?.id] })
      setAdvanceFinalForm({ open: false, date: '', time: '16:00', venue: '' })
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not advance to the Final.'),
  })

  const sportGroups = useMemo(() => {
    const map = new Map<string, EventItem[]>()
    events.forEach(e => {
      const key = e.event_type || 'Other'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(e)
    })
    return Array.from(map.entries()).map(([sport, evts]) => ({ sport, events: evts }))
  }, [events])

  const sportEvents = selectedSport ? events.filter(e => (e.event_type || 'Other') === selectedSport) : events
  // A sport can hold several games (e.g. two "Cricket" games). The one the
  // admin picked is shown; by default the newest one.
  const activeEvent = sportEvents.find(e => e.id === activeEventId) ?? [...sportEvents].sort((a, b) => a.id - b.id)[0]
  const visibleEvents = activeEvent ? [activeEvent] : []

  // The Qualifier 2 / Final progression content — reused both as its own
  // card-click view under the Semi Final tab, and directly under the
  // Final tab.
  const finalPhaseContent = (
    <div>
      {finalPhase === 'awaiting_semis' && (
        <p className="text-xs text-gray-500">
          Both Semi Final matches need a result before advancing — complete them from the Match Schedule tab.
        </p>
      )}

      {finalPhase === 'ready_for_qualifier2' && (
        <div>
          <div className="border border-indigo-100 bg-indigo-50 rounded-lg p-3 mb-3">
            <p className="text-xs font-semibold text-gray-500 mb-1">{sf1Winner?.name} — through to the Final</p>
            <p className="text-xs font-semibold text-gray-500 mt-2 mb-1">Qualifier 2 (auto-assigned)</p>
            <p className="text-sm font-medium text-gray-800">
              {sf1?.team_a === sf1Winner?.id ? sf1?.team_b_name : sf1?.team_a_name} (Semi Final 1 runner-up)
            </p>
            <p className="text-xs text-gray-400 my-0.5">vs</p>
            <p className="text-sm font-medium text-gray-800">{sf2Winner?.name} (Semi Final 2 winner)</p>
          </div>
          {!advanceFinalForm.open ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-gray-500">Pick when and where Qualifier 2 will be played.</p>
              <Button
                variant="secondary"
                onClick={() => setAdvanceFinalForm(f => ({ ...f, open: true, venue: f.venue || ptEvent?.venue || '' }))}
              >
                End Semi Final
              </Button>
            </div>
          ) : (
            <div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                <Input label="Date" type="date" value={advanceFinalForm.date} onChange={e => setAdvanceFinalForm(f => ({ ...f, date: e.target.value }))} />
                <Input label="Time" type="time" value={advanceFinalForm.time} onChange={e => setAdvanceFinalForm(f => ({ ...f, time: e.target.value }))} />
                <Input label="Venue" placeholder="Enter venue name" value={advanceFinalForm.venue} onChange={e => setAdvanceFinalForm(f => ({ ...f, venue: e.target.value }))} />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setAdvanceFinalForm(f => ({ ...f, open: false }))}>Cancel</Button>
                <Button loading={advanceFinalMut.isPending} disabled={!advanceFinalForm.date || !advanceFinalForm.venue} onClick={() => advanceFinalMut.mutate()}>
                  Confirm — Create Qualifier 2
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {(finalPhase === 'awaiting_qualifier2' || finalPhase === 'ready_for_final') && qualifier2 && (
        <div className="mb-3">
          <MatchDetailCard m={qualifier2} label="Qualifier 2" />
        </div>
      )}

      {finalPhase === 'awaiting_qualifier2' && (
        <p className="text-xs text-gray-500">Needs a result (from the Match Schedule tab) before the Final can be set up.</p>
      )}

      {finalPhase === 'ready_for_final' && (
        !advanceFinalForm.open ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-gray-500">
              {sf1Winner?.name} vs {qualifier2Winner?.name} — ready for the Final.
            </p>
            <Button
              variant="secondary"
              onClick={() => setAdvanceFinalForm(f => ({ ...f, open: true, venue: f.venue || ptEvent?.venue || '' }))}
            >
              Create Final
            </Button>
          </div>
        ) : (
          <div>
            <p className="text-xs font-medium text-gray-700 mb-2">Pick when and where the Final will be played:</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
              <Input label="Date" type="date" value={advanceFinalForm.date} onChange={e => setAdvanceFinalForm(f => ({ ...f, date: e.target.value }))} />
              <Input label="Time" type="time" value={advanceFinalForm.time} onChange={e => setAdvanceFinalForm(f => ({ ...f, time: e.target.value }))} />
              <Input label="Venue" placeholder="Enter venue name" value={advanceFinalForm.venue} onChange={e => setAdvanceFinalForm(f => ({ ...f, venue: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAdvanceFinalForm(f => ({ ...f, open: false }))}>Cancel</Button>
              <Button loading={advanceFinalMut.isPending} disabled={!advanceFinalForm.date || !advanceFinalForm.venue} onClick={() => advanceFinalMut.mutate()}>
                Confirm — Create Final
              </Button>
            </div>
          </div>
        )
      )}

      {finalPhase === 'final_set' && finalMatches[0] && (
        <MatchDetailCard m={finalMatches[0]} label="Final" />
      )}
    </div>
  )

  const anyPageActive = createOpen || !!rosterEvent || !!tourEvent || !!ptEvent

  return (
    <div className={selectedSport === 'Cricket' ? 'cricket-ui' : undefined}>
      {!anyPageActive && (
        <>
          <div className="flex items-center justify-between mb-4">
            {selectedSport ? (
              <button onClick={() => { setSelectedSport(null); setTournamentOpen(false) }} className="text-sm font-medium text-blue-600 hover:underline flex items-center gap-1">
                ← All Sports
              </button>
            ) : <span />}
            {!selectedSport && <Button onClick={openCreate}><Plus size={16} /> Create Game</Button>}
          </div>

          {!selectedSport ? (
            // Top level: one card per sport — click to move inside.
            sportGroups.length === 0 && !isLoading ? (
              <div className="text-center py-12 border border-dashed border-gray-200 rounded-xl">
                <p className="text-sm text-gray-500">No games yet — create one to get started.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {sportGroups.map(g => {
                  const openCount = g.events.filter(e => e.status === 'open').length
                  return (
                    <button
                      key={g.sport}
                      onClick={() => setSelectedSport(g.sport)}
                      className="flex flex-col items-start gap-2 rounded-2xl border border-gray-200 bg-white p-5 text-left hover:border-blue-400 hover:shadow-md transition-all"
                    >
                      <span className="text-3xl">{sportEmoji(g.sport)}</span>
                      <span className="font-semibold text-gray-800">{g.sport}</span>
                      <span className="text-xs text-gray-500">
                        {g.events.length} game{g.events.length !== 1 ? 's' : ''} · {openCount} open
                      </span>
                    </button>
                  )
                })}
              </div>
            )
          ) : (
            // Inside a sport — just the Initial Match / Semi Final / Final
            // cards, scoped to the sport's event. Clicking a card goes straight
            // into that stage's fixture list/creation form.
            <>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{sportEmoji(selectedSport)}</span>
                  <h2 className="text-lg font-semibold text-gray-800">{selectedSport}</h2>
                </div>
                {visibleEvents[0] && (
                  <div className="flex items-center gap-1">
                    <button
                      title="View registered teams"
                      onClick={() => setRosterEvent(visibleEvents[0])}
                      className="p-1.5 text-gray-400 hover:text-blue-600"
                    >
                      <Users size={16} />
                    </button>
                    <button
                      title="Delete this game"
                      onClick={() => { if (window.confirm(`Delete "${visibleEvents[0].name}"? This cannot be undone.`)) deleteMut.mutate(visibleEvents[0].id) }}
                      className="p-1.5 text-gray-400 hover:text-red-600"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                )}
              </div>
              {sportEvents.length > 1 && (
                <div className="mb-4">
                  <p className="text-xs text-gray-500 mb-1.5">{sportEvents.length} {selectedSport} games found. The user app opens the first one — delete the extras (trash icon) to keep a single {selectedSport} game:</p>
                  <div className="flex flex-wrap gap-2">
                    {[...sportEvents].sort((a, b) => a.id - b.id).map(e => (
                      <button
                        key={e.id}
                        onClick={() => { setActiveEventId(e.id); setTournamentOpen(false) }}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors
                          ${e.id === activeEvent?.id ? 'bg-indigo-50 border-indigo-400 text-indigo-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
                      >
                        {e.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {visibleEvents[0] && (
                <>
                  {/* Tournaments — create one (with its 8/10/any number of
                      matches), click it to see its matches + points table. */}
                  <TournamentsPanel key={visibleEvents[0].id} event={visibleEvents[0]} onDeepChange={setTournamentOpen} />

                </>
              )}
            </>
          )}
        </>
      )}

      {/* Create Game — step 1 picks the sport, step 2 asks the rest. */}
      {createOpen && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-800">
              {createStep === 'sport' ? 'Choose a Game' : `Create ${form.event_type || 'Game'} Game`}
            </h2>
            <button onClick={closeCreate} className="text-xs text-blue-600 hover:underline">← Back</button>
          </div>
        {createStep === 'sport' ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            {SPORT_TILES.map(sport => (
              <button
                key={sport.name}
                type="button"
                onClick={() => pickSport(sport.name)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-gray-200 py-4 px-2 text-sm font-medium text-gray-700 hover:border-blue-400 hover:bg-blue-50 transition-colors"
              >
                <span className="text-2xl">{sport.emoji}</span>
                {sport.name}
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 max-w-lg">
              {form.event_type ? (
                <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                  <span className="text-sm font-medium text-gray-700">
                    Sport: <span className="font-semibold">{sportEmoji(form.event_type)} {form.event_type}</span>
                  </span>
                  <button type="button" onClick={() => setCreateStep('sport')} className="text-xs text-blue-600 hover:underline">
                    Change
                  </button>
                </div>
              ) : (
                <Input label="Sport" placeholder="Type the sport name"
                  value={form.event_type} onChange={e => setForm({ ...form, event_type: e.target.value })} />
              )}
              <Input label="Game Name" placeholder={`e.g. ${form.event_type || 'Sport'} Championship 2026`}
                value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              <div className="flex flex-col gap-1">
                <Input label="Maximum Teams" type="number" min={1} placeholder="e.g. 10"
                  value={form.max_participants} onChange={e => setForm({ ...form, max_participants: e.target.value })} />
                <span className="text-xs text-gray-400">How many teams can register for this game. Leave blank for 10.</span>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Banner</label>
                <input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  onChange={e => setBannerFile(e.target.files?.[0] ?? null)} className="text-sm" />
                <span className="text-xs text-gray-400">Optional · JPG, PNG or JPEG</span>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Description (optional)</label>
                <textarea
                  rows={3} placeholder="A short note about this game..."
                  value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
            <div className="flex justify-between gap-2 mt-5">
              <Button variant="secondary" onClick={() => setCreateStep('sport')}>← Back</Button>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={closeCreate}>Cancel</Button>
                <Button
                  loading={createMut.isPending}
                  disabled={!form.name || !form.event_type}
                  onClick={() => createMut.mutate()}
                >
                  Create Game
                </Button>
              </div>
            </div>
          </>
        )}
        </div>
      )}

      {/* Roster */}
      {rosterEvent && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-800">Registered Teams — {rosterEvent.name}</h2>
            <button onClick={() => setRosterEvent(null)} className="text-xs text-blue-600 hover:underline">← Back</button>
          </div>
        {teams.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-6">No teams registered yet.</p>
        ) : (
          <div className="space-y-2">
            {teams.map(t => (
              <div key={t.id} className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2">
                <div>
                  <p className="font-medium text-gray-800">{t.name}</p>
                  <p className="text-xs text-gray-500">{t.registration_status === 'incomplete' ? '[Incomplete registration] ' : ''}Leader: {t.team_leader_name}{t.has_separate_manager ? ` · Manager: ${t.manager?.name}` : ''}{t.sponsors?.length ? ` · Sponsors: ${t.sponsors.map(x => x.name).join(', ')}` : ''} · {t.current_members}/{t.max_members} players</p>
                </div>
                <div className="text-right text-xs text-gray-600">
                  <p>W {t.wins} · L {t.losses}</p>
                  <p>{t.status_label}</p>
                </div>
              </div>
            ))}
          </div>
        )}
        </div>
      )}

      {/* Points Table — Played/Won/Lost/Points/NRR for whichever stage is
          selected, IPL-style. Top 4 in Initial Match are flagged qualified. */}
      {ptEvent && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-800">
              {ptSeries ? `${ptSeries.name} — ${stageLabel(ptStage)}` : stageLabel(ptStage)} — {ptEvent.name} ({ptEvent.event_type})
            </h2>
            <button
              onClick={() => { setPtEvent(null); setPtSeries(null); setAdvanceForm({ open: false, date: '', time: '16:00', venue: '' }); setSelectedSemiSlot(null) }}
              className="text-xs text-blue-600 hover:underline"
            >
              ← Back
            </button>
          </div>
        <div className="flex gap-2 mb-4">
          {STAGE_TILES.map(s => (
            <button
              key={s.key}
              onClick={() => {
                setPtEvent(null); setPtSeries(null); setSelectedSemiSlot(null)
                // Initial Match now lives in the Tournaments list, not a stage flow.
                if (s.key === 'initial_match') closeTournament()
                else openStageDirect(ptEvent, s.key)
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors
                ${ptStage === s.key ? 'bg-indigo-50 border-indigo-400 text-indigo-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
            >
              <s.icon size={15} /> {s.label}
            </button>
          ))}
        </div>

        {ptStage === 'semi_final' && initialQualifiers.length < 4 && semiMatches.length === 0 && (
          <p className="text-xs text-gray-500 mb-4">
            Waiting for the Initial Match points table to have 4 qualified teams before the Semi Final can be set up.
          </p>
        )}

        {ptStage === 'semi_final' && (initialQualifiers.length === 4 || semiMatches.length > 0) && (
          <div className="mb-4">
            {selectedSemiSlot === null ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[1, 2].map(slot => {
                  const m = slot === 1 ? sf1 : sf2
                  const teamA = m ? m.team_a_name : (slot === 1 ? initialQualifiers[0]?.team_name : initialQualifiers[1]?.team_name)
                  const teamB = m ? m.team_b_name : (slot === 1 ? initialQualifiers[3]?.team_name : initialQualifiers[2]?.team_name)
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setSelectedSemiSlot(slot as 1 | 2)}
                      className="flex flex-col items-start gap-1 rounded-xl border border-gray-200 bg-white p-4 text-left hover:border-indigo-400 hover:shadow-md transition-all"
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-semibold text-gray-800">Semi Final {slot}</span>
                        {m ? (
                          <Badge label={m.status} variant={m.status === 'completed' ? 'blue' : m.status === 'live' ? 'red' : 'gray'} />
                        ) : (
                          <span className="text-xs font-medium text-gray-400">Not set up yet</span>
                        )}
                      </div>
                      <span className="text-sm text-gray-600">{teamA ?? 'TBD'} vs {teamB ?? 'TBD'}</span>
                    </button>
                  )
                })}
                {finalPhase !== 'need_semis' && (
                  <button
                    type="button"
                    onClick={() => setSelectedSemiSlot('progress')}
                    className="flex flex-col items-start gap-1 rounded-xl border border-gray-200 bg-white p-4 text-left hover:border-indigo-400 hover:shadow-md transition-all sm:col-span-2"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-semibold text-gray-800">
                        {finalPhase === 'final_set' ? 'Final' : finalPhase === 'ready_for_final' || finalPhase === 'awaiting_qualifier2' ? 'Qualifier 2' : 'Advance to Final'}
                      </span>
                      <span className="text-xs font-medium text-gray-400">
                        {finalPhase === 'awaiting_semis' ? 'Waiting on results' : 'View'}
                      </span>
                    </div>
                    <span className="text-sm text-gray-600">
                      {finalPhase === 'final_set' && finalMatches[0] ? `${finalMatches[0].team_a_name} vs ${finalMatches[0].team_b_name}`
                        : finalPhase === 'awaiting_qualifier2' || finalPhase === 'ready_for_final' ? `${qualifier2?.team_a_name} vs ${qualifier2?.team_b_name}`
                        : finalPhase === 'ready_for_qualifier2' ? 'Set up who plays for the second Final spot'
                        : 'Waiting for both Semi Final results'}
                    </span>
                  </button>
                )}
              </div>
            ) : selectedSemiSlot === 'progress' ? (
              <div>
                <button type="button" onClick={() => setSelectedSemiSlot(null)} className="text-xs text-blue-600 hover:underline mb-3">
                  ← Back to Semi Final 1 & 2
                </button>
                {finalPhaseContent}
              </div>
            ) : (
              <div>
                <button type="button" onClick={() => setSelectedSemiSlot(null)} className="text-xs text-blue-600 hover:underline mb-3">
                  ← Back to Semi Final 1 & 2
                </button>

                {(() => {
                  const m = selectedSemiSlot === 1 ? sf1 : sf2
                  const teamA = m ? m.team_a_name : (selectedSemiSlot === 1 ? initialQualifiers[0]?.team_name : initialQualifiers[1]?.team_name)
                  const teamB = m ? m.team_b_name : (selectedSemiSlot === 1 ? initialQualifiers[3]?.team_name : initialQualifiers[2]?.team_name)

                  if (m) {
                    // Already created — show the full picture: result,
                    // each team's how-they-qualified summary, and rosters.
                    return <MatchDetailCard m={m} label={`Semi Final ${selectedSemiSlot}`} />
                  }

                  // Not created yet — auto-assigned pairing + the venue/date/
                  // time form. Both Semi Final matches are always created
                  // together in one step (see EventAdvanceToSemiFinalView),
                  // so confirming from either card sets up both.
                  return (
                    <div className="border border-indigo-200 bg-indigo-50 rounded-lg p-4">
                      <p className="text-xs font-semibold text-indigo-700 mb-2">Semi Final {selectedSemiSlot} (auto-assigned)</p>
                      <p className="text-sm font-medium text-gray-800">{teamA ?? 'TBD'}</p>
                      <p className="text-xs text-gray-400 my-0.5">vs</p>
                      <p className="text-sm font-medium text-gray-800 mb-3">{teamB ?? 'TBD'}</p>
                      <p className="text-xs text-gray-500 mb-3">
                        Semi Final 1 and Semi Final 2 are set up together, in one step — confirming here creates both matches.
                      </p>

                      {!advanceForm.open ? (
                        <Button
                          variant="secondary"
                          onClick={() => setAdvanceForm(f => ({ ...f, open: true, venue: f.venue || ptEvent?.venue || '' }))}
                        >
                          Set Up Semi Final
                        </Button>
                      ) : (
                        <div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                            <Input label="Date" type="date" value={advanceForm.date} onChange={e => setAdvanceForm(f => ({ ...f, date: e.target.value }))} />
                            <Input label="Time" type="time" value={advanceForm.time} onChange={e => setAdvanceForm(f => ({ ...f, time: e.target.value }))} />
                            <Input label="Venue" placeholder="Enter venue name" value={advanceForm.venue} onChange={e => setAdvanceForm(f => ({ ...f, venue: e.target.value }))} />
                          </div>
                          <div className="flex justify-end gap-2">
                            <Button variant="secondary" onClick={() => setAdvanceForm(f => ({ ...f, open: false }))}>Cancel</Button>
                            <Button
                              loading={advanceMut.isPending}
                              disabled={!advanceForm.date || !advanceForm.venue}
                              onClick={() => advanceMut.mutate()}
                            >
                              Confirm — Create Both Matches
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })()}
              </div>
            )}
          </div>
        )}

        {ptStage === 'initial_match' && (
          pointsLoading ? (
            <p className="text-sm text-gray-500 text-center py-8">Loading…</p>
          ) : pointsTable.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8">No completed {stageLabel(ptStage).toLowerCase()} matches yet.</p>
          ) : (
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-1.5 px-2">#</th>
                  <th className="py-1.5 px-2">Team</th>
                  <th className="py-1.5 px-2 text-center">P</th>
                  <th className="py-1.5 px-2 text-center">W</th>
                  <th className="py-1.5 px-2 text-center">L</th>
                  {ptEvent?.event_type === 'Cricket' && <th className="py-1.5 px-2 text-center">NRR</th>}
                  <th className="py-1.5 px-2 text-center">Pts</th>
                </tr>
              </thead>
              <tbody>
                {pointsTable.map(row => (
                  <tr key={row.team} className={`border-b border-gray-100 ${row.qualified ? 'bg-emerald-50' : ''}`}>
                    <td className="py-1.5 px-2">{row.rank}</td>
                    <td className="py-1.5 px-2 font-medium text-gray-800">
                      {row.team_name}
                      {row.qualified && <span className="ml-2 text-xs font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">Qualified</span>}
                    </td>
                    <td className="py-1.5 px-2 text-center">{row.played}</td>
                    <td className="py-1.5 px-2 text-center">{row.won}</td>
                    <td className="py-1.5 px-2 text-center">{row.lost}</td>
                    {ptEvent?.event_type === 'Cricket' && (
                      <td className="py-1.5 px-2 text-center">{row.nrr != null ? `${row.nrr > 0 ? '+' : ''}${row.nrr.toFixed(3)}` : '—'}</td>
                    )}
                    <td className="py-1.5 px-2 text-center font-semibold">{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )
        )}
        {ptStage === 'final' && finalPhase !== 'need_semis' && (
          <div className="mt-4 border-t border-gray-100 pt-4">
            {finalPhaseContent}
          </div>
        )}
        </div>
      )}

      {/* Create Tournament (under a specific event) — step 1 picks the
          stage (Initial Match / Semi Final / Final), step 2 is the same
          venue/date/time details form as before, scoped to that stage. */}
      {tourEvent && !ptEvent && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-800">
              {!tourStage ? `Create Tournament — ${tourEvent.event_type}` : `Create Tournament — ${tourEvent.event_type} · ${stageLabel(tourStage)}`}
            </h2>
            <button onClick={closeTournament} className="text-xs text-blue-600 hover:underline">← Back</button>
          </div>
        {!tourStage ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {STAGE_TILES.map(s => {
              const existing = allTournamentsForEvent.filter(t => t.stage === s.key)
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    setTourStage(s.key)
                    setViewTournament(null)
                    // Initial Match fixtures are always a single 1-vs-1
                    // matchup — lock this to 2 instead of the general 8
                    // default. Backend also enforces this server-side.
                    if (s.key === 'initial_match') setTourForm(f => ({ ...f, max_teams: '2' }))
                  }}
                  className="flex flex-col items-start gap-2 rounded-2xl border border-gray-200 bg-white p-5 text-left hover:border-indigo-400 hover:shadow-md transition-all"
                >
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 flex items-center justify-center">
                    <s.icon size={22} className="text-indigo-600" />
                  </div>
                  <span className="font-semibold text-gray-800">{s.label}</span>
                  <span className="text-xs text-gray-500">{s.description}</span>
                  <span className={`text-xs font-medium mt-1 px-2 py-0.5 rounded-full ${existing.length > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                    {existing.length > 0 ? `${existing.length} tournament${existing.length !== 1 ? 's' : ''} created` : 'Not created yet'}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => {
                  if (viewTournament) { setViewTournament(null); return }
                  if (creatingFixture) { setCreatingFixture(false); return }
                  if (tourStage === 'initial_match') { setTourStage(null); return }
                  if (selectedSeries) { setSelectedSeries(null); return }
                  if (creatingSeries) { setCreatingSeries(false); return }
                  setTourStage(null)
                }}
                className="text-xs text-blue-600 hover:underline"
              >
                ← Back to {
                  tourStage === 'initial_match'
                    ? (viewTournament || creatingFixture ? 'Initial Match tournaments' : 'stages')
                  : viewTournament || creatingFixture ? `${selectedSeries?.name} fixtures`
                  : selectedSeries || creatingSeries ? `${stageLabel(tourStage)} series`
                  : 'stages'
                }
              </button>
              {selectedSeries && !viewTournament && !creatingFixture && (
                <button
                  type="button"
                  onClick={() => { setPtEvent(tourEvent); setPtStage(tourStage); setPtSeries(selectedSeries) }}
                  className="flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                >
                  <BarChart3 size={14} /> Points Table{tourStage === 'initial_match' ? ' / End Match' : ''}
                </button>
              )}
            </div>

            {viewTournament ? (
              <div className="space-y-4">
                <div>
                  <p className="font-semibold text-gray-800">{viewTournament.name}</p>
                  {viewTournament.description && <p className="text-xs text-gray-500 mt-0.5">{viewTournament.description}</p>}
                  {viewTournament.stage === 'initial_match' ? (
                    <p className="text-xs text-gray-500 mt-1">
                      {viewTournament.registered_teams_count === 2
                        ? `${viewTournament.team_a_name} vs ${viewTournament.team_b_name}`
                        : viewTournament.registered_teams_count === 1
                        ? `${viewTournament.team_a_name} registered · waiting for a second team`
                        : 'No teams registered yet — waiting for users to register from the User app.'}
                    </p>
                  ) : (
                    <p className="text-xs text-gray-500">
                      {fmt(viewTournament.date)} · {viewTournament.time} · {viewTournament.venue} · Max {viewTournament.max_teams} teams
                    </p>
                  )}
                </div>

                {viewTournamentMatches.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-6 border border-dashed border-gray-200 rounded-xl">
                    No match has been set up for this fixture yet.
                  </p>
                ) : (
                  viewTournamentMatches.map(m => (
                    <div key={m.id} className="border border-gray-200 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <span className="font-semibold text-gray-800">{m.team_a_name} vs {m.team_b_name}</span>
                        <Badge label={m.status} variant={m.status === 'completed' ? 'blue' : m.status === 'live' ? 'red' : 'gray'} />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {[m.team_a, m.team_b].map(teamId => {
                          const team = teamWithRoster(teamId)
                          return (
                            <div key={teamId} className="border border-gray-100 rounded-lg p-3">
                              <p className="font-medium text-gray-800 mb-1">{team?.name ?? '—'}</p>
                              {team && (
                                <p className="text-xs text-gray-500 mb-2">
                                  {team.registration_status === 'incomplete' ? '[Incomplete registration] ' : ''}Leader: {team.team_leader_name}{team.has_separate_manager ? ` · Manager: ${team.manager?.name}` : ''}{team.sponsors?.length ? ` · Sponsors: ${team.sponsors.map(x => x.name).join(', ')}` : ''} · {team.current_members}/{team.max_members} members · W {team.wins} L {team.losses}
                                </p>
                              )}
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
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : creatingFixture && tourStage === 'initial_match' ? (
              // Initial Match "Create New" — only a name and an optional
              // description. No Team 1/Team 2, no match/live-score details:
              // teams register themselves later from the User app.
              <div className="border border-gray-200 rounded-xl p-4 max-w-md">
                <div className="flex flex-col gap-4">
                  <Input label="Tournament/Match Name" placeholder="e.g. T22"
                    value={tourForm.name} onChange={e => setTourForm({ ...tourForm, name: e.target.value })} />
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-medium text-gray-700">Description (optional)</label>
                    <textarea
                      rows={3} placeholder="Enter a description..."
                      value={tourForm.description} onChange={e => setTourForm({ ...tourForm, description: e.target.value })}
                      className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 mt-4">
                  <Button variant="secondary" onClick={() => { setCreatingFixture(false); setTourForm(emptyTourForm) }}>Cancel</Button>
                  <Button loading={createTourMut.isPending} disabled={!tourForm.name} onClick={() => createTourMut.mutate()}>
                    Create New
                  </Button>
                </div>
              </div>
            ) : creatingFixture ? (
              // The full fixture form — creates a Tournament row inside
              // whichever series is selected.
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Tournament Name" placeholder="Enter tournament name" className="sm:col-span-2"
                    value={tourForm.name} onChange={e => setTourForm({ ...tourForm, name: e.target.value })} />
                  <Input label="Date" type="date"
                    value={tourForm.date} onChange={e => setTourForm({ ...tourForm, date: e.target.value })} />
                  <Input label="Time" type="time"
                    value={tourForm.time} onChange={e => setTourForm({ ...tourForm, time: e.target.value })} />
                  <Input label="Venue" placeholder="Enter venue name" className="sm:col-span-2"
                    value={tourForm.venue} onChange={e => setTourForm({ ...tourForm, venue: e.target.value })} />
                  <Input label="Registration Open Date" type="date"
                    value={tourForm.registration_open_date} onChange={e => setTourForm({ ...tourForm, registration_open_date: e.target.value })} />
                  <Input label="Registration Close Date" type="date"
                    value={tourForm.registration_close_date} onChange={e => setTourForm({ ...tourForm, registration_close_date: e.target.value })} />
                  <div className="flex flex-col gap-1">
                    <Input label="Maximum Teams" type="number" min={1}
                      value={tourForm.max_teams}
                      onChange={e => setTourForm({ ...tourForm, max_teams: e.target.value })}
                      disabled={tourStage === 'initial_match'} />
                    {tourStage === 'initial_match' && (
                      <span className="text-xs text-gray-400">Initial Match fixtures are always 2 teams.</span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-medium text-gray-700">Banner</label>
                    <input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                      onChange={e => setTourBanner(e.target.files?.[0] ?? null)} className="text-sm" />
                    <span className="text-xs text-gray-400">Supports: JPG, PNG, JPEG</span>
                  </div>
                  <div className="sm:col-span-2 flex flex-col gap-1">
                    <label className="text-sm font-medium text-gray-700">Description</label>
                    <textarea
                      rows={3} placeholder="Enter tournament description..."
                      value={tourForm.description} onChange={e => setTourForm({ ...tourForm, description: e.target.value })}
                      className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 mt-5">
                  <Button variant="secondary" onClick={() => setCreatingFixture(false)}>Cancel</Button>
                  <Button
                    loading={createTourMut.isPending}
                    disabled={!tourForm.name || !tourForm.date || !tourForm.time || !tourForm.venue}
                    onClick={() => createTourMut.mutate()}
                  >
                    Create Tournament
                  </Button>
                </div>
              </>
            ) : tourStage === 'initial_match' ? (
              // Initial Match — flat list of tournaments (T20, T22, IPL,
              // Match 1, ...), each one its own single 1-vs-1 fixture. No
              // Tournament Series grouping here.
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {allTournamentsForEvent.filter(t => t.stage === 'initial_match').map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setViewTournament(t)}
                    className="flex flex-col items-start gap-1 rounded-xl border border-gray-200 bg-white p-4 text-left hover:border-indigo-400 hover:shadow-md transition-all"
                  >
                    <span className="font-medium text-gray-800">{t.name}</span>
                    <span className="text-xs text-gray-500">
                      {t.registered_teams_count === 2 ? `${t.team_a_name} vs ${t.team_b_name}`
                        : t.registered_teams_count === 1 ? `${t.team_a_name} · waiting for opponent`
                        : 'Waiting for teams to register'}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => { setTourForm(emptyTourForm); setCreatingFixture(true) }}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-gray-300 bg-white p-4 text-center text-gray-500 hover:border-indigo-400 hover:text-indigo-600 transition-all"
                >
                  <Plus size={18} />
                  <span className="text-sm font-medium">Create New</span>
                </button>
              </div>
            ) : selectedSeries ? (
              // Inside a series — its own fixture cards, plus a card to
              // start creating a new one.
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {tournaments.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setViewTournament(t)}
                    className="flex flex-col items-start gap-1 rounded-xl border border-gray-200 bg-white p-4 text-left hover:border-indigo-400 hover:shadow-md transition-all"
                  >
                    <span className="font-medium text-gray-800">{t.name}</span>
                    <span className="text-xs text-gray-500">{fmt(t.date)} · {t.venue} · Max {t.max_teams} teams</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCreatingFixture(true)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-gray-300 bg-white p-4 text-center text-gray-500 hover:border-indigo-400 hover:text-indigo-600 transition-all"
                >
                  <Plus size={18} />
                  <span className="text-sm font-medium">Create New Fixture</span>
                </button>
              </div>
            ) : creatingSeries ? (
              // Just enough to name the series: name + description.
              <div className="border border-gray-200 rounded-xl p-4 max-w-md">
                <div className="flex flex-col gap-4">
                  <Input label="Tournament Name" placeholder="Enter tournament name"
                    value={seriesForm.name} onChange={e => setSeriesForm({ ...seriesForm, name: e.target.value })} />
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-medium text-gray-700">Description</label>
                    <textarea
                      rows={3} placeholder="Enter tournament description..."
                      value={seriesForm.description} onChange={e => setSeriesForm({ ...seriesForm, description: e.target.value })}
                      className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 mt-4">
                  <Button variant="secondary" onClick={() => setCreatingSeries(false)}>Cancel</Button>
                  <Button loading={createSeriesMut.isPending} disabled={!seriesForm.name} onClick={() => createSeriesMut.mutate()}>
                    Create
                  </Button>
                </div>
              </div>
            ) : (
              // Top level for this stage — the series cards (e.g. "IPL"),
              // plus a card to start creating a new one.
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {seriesList.map(s => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectSeries(s)}
                    className="flex flex-col items-start gap-1 rounded-xl border border-gray-200 bg-white p-4 text-left hover:border-indigo-400 hover:shadow-md transition-all"
                  >
                    <span className="font-medium text-gray-800">{s.name}</span>
                    <span className="text-xs text-gray-500">
                      {s.fixture_count} fixture{s.fixture_count !== 1 ? 's' : ''}{s.description ? ` · ${s.description}` : ''}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCreatingSeries(true)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-gray-300 bg-white p-4 text-center text-gray-500 hover:border-indigo-400 hover:text-indigo-600 transition-all"
                >
                  <Plus size={18} />
                  <span className="text-sm font-medium">Create New</span>
                </button>
              </div>
            )}
          </>
        )}
        </div>
      )}
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════
// CHALLENGES — final admin approval, only actionable once the opponent
// team's leader has already accepted the challenge.
// ══════════════════════════════════════════════════════════════════════════
const ChallengesTab: React.FC = () => {
  const qc = useQueryClient()
  const [subTab, setSubTab] = useState<'needs_approval' | 'awaiting_opponent' | 'approved' | 'rejected'>('needs_approval')
  const [notes, setNotes] = useState<Record<number, string>>({})

  const { data: challenges = [], isLoading } = useQuery<ChallengeRequestItem[]>({
    queryKey: ['admin-challenges'],
    queryFn: getChallenges,
  })

  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: number; decision: 'approve' | 'reject' }) =>
      decision === 'approve' ? approveChallenge(id, notes[id]) : rejectChallenge(id, notes[id]),
    onSuccess: (_d, vars) => {
      toast.success(vars.decision === 'approve' ? 'Challenge approved — match scheduled.' : 'Challenge rejected.')
      qc.invalidateQueries({ queryKey: ['admin-challenges'] })
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not update the request.'),
  })

  // Admins are allowed to accept/decline on the opponent's behalf too — handy
  // when the opponent's leader hasn't responded, or for quick testing.
  const decideAsOpponent = useMutation({
    mutationFn: ({ id, decision }: { id: number; decision: 'accept' | 'decline' }) =>
      decision === 'accept' ? acceptChallengeAsOpponent(id) : declineChallengeAsOpponent(id),
    onSuccess: (_d, vars) => {
      toast.success(vars.decision === 'accept' ? 'Accepted on the opponent\'s behalf — now awaiting your final approval.' : 'Declined on the opponent\'s behalf.')
      qc.invalidateQueries({ queryKey: ['admin-challenges'] })
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not update the request.'),
  })

  const needsApproval = challenges.filter(c => c.status === 'pending' && c.opponent_status === 'accepted')
  const awaitingOpponent = challenges.filter(c => c.status === 'pending' && c.opponent_status === 'pending')
  const approved = challenges.filter(c => c.status === 'approved')
  const rejected = challenges.filter(c => c.status === 'rejected')

  const list = subTab === 'needs_approval' ? needsApproval
    : subTab === 'awaiting_opponent' ? awaitingOpponent
    : subTab === 'approved' ? approved
    : rejected

  const subTabs: { key: typeof subTab; label: string; count: number }[] = [
    { key: 'needs_approval', label: 'Needs Your Approval', count: needsApproval.length },
    { key: 'awaiting_opponent', label: 'Awaiting Opponent', count: awaitingOpponent.length },
    { key: 'approved', label: 'Approved', count: approved.length },
    { key: 'rejected', label: 'Rejected', count: rejected.length },
  ]

  if (isLoading) return <p className="text-sm text-gray-500 py-8 text-center">Loading…</p>

  return (
    <div>
      <div className="flex gap-1 mb-4 bg-gray-100 p-1 rounded-lg w-fit flex-wrap">
        {subTabs.map(t => (
          <button key={t.key} onClick={() => setSubTab(t.key)}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors
              ${subTab === t.key ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
            {t.label} ({t.count})
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="text-sm text-gray-500 text-center py-8">Nothing here.</p>
      ) : (
        <div className="space-y-3">
          {list.map(c => (
            <div key={c.id} className="border border-gray-200 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-gray-800">{c.challenger_team_name}</span>
                  <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded">VS</span>
                  <span className="font-semibold text-gray-800">{c.opponent_team_name}</span>
                </div>
                <div className="flex gap-2">
                  {opponentStatusBadge(c.opponent_status)}
                  {challengeStatusBadge(c.status)}
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {c.event_name} · Requested by {c.team_leader_name} · {new Date(c.request_time).toLocaleString()}
              </p>
              {c.message && <p className="text-sm text-gray-600 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 mt-2">"{c.message}"</p>}

              {subTab === 'needs_approval' && (
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <Input
                    placeholder="Admin note (optional)" className="flex-1 min-w-[200px]"
                    value={notes[c.id] ?? ''} onChange={e => setNotes({ ...notes, [c.id]: e.target.value })}
                  />
                  <Button
                    variant="primary" size="sm" disabled={decide.isPending}
                    onClick={() => decide.mutate({ id: c.id, decision: 'approve' })}
                  >
                    <CheckCircle size={14} /> Approve
                  </Button>
                  <Button
                    variant="danger" size="sm" disabled={decide.isPending}
                    onClick={() => decide.mutate({ id: c.id, decision: 'reject' })}
                  >
                    <XCircle size={14} /> Reject
                  </Button>
                </div>
              )}

              {subTab === 'awaiting_opponent' && (
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <p className="text-xs text-gray-500 flex-1 min-w-[200px]">
                    Waiting on {c.opponent_team_name}'s leader to respond — or accept/decline on their behalf below.
                  </p>
                  <Button
                    variant="primary" size="sm" disabled={decideAsOpponent.isPending}
                    onClick={() => decideAsOpponent.mutate({ id: c.id, decision: 'accept' })}
                  >
                    <CheckCircle size={14} /> Accept for Opponent
                  </Button>
                  <Button
                    variant="danger" size="sm" disabled={decideAsOpponent.isPending}
                    onClick={() => decideAsOpponent.mutate({ id: c.id, decision: 'decline' })}
                  >
                    <XCircle size={14} /> Decline for Opponent
                  </Button>
                </div>
              )}
              {c.admin_note && subTab !== 'needs_approval' && (
                <p className="text-xs text-gray-500 mt-2"><strong>Admin note:</strong> {c.admin_note}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════
// MATCHES — auto-created when a challenge is approved (both teams have
// accepted). Scheduled -> Live (Live Score entry unlocked) -> Completed
// (drops off here, moves to Past Rankings on the user app).
// ══════════════════════════════════════════════════════════════════════════
const matchStatusBadge = (s: string) => {
  const map: Record<string, 'green' | 'yellow' | 'red' | 'blue' | 'gray'> = {
    scheduled: 'blue', live: 'red', completed: 'green', cancelled: 'gray',
  }
  return <Badge label={s === 'live' ? 'LIVE' : s} variant={map[s] ?? 'gray'} />
}

const MatchesTab: React.FC = () => {
  const qc = useQueryClient()
  const [subTab, setSubTab] = useState<'scheduled' | 'live' | 'completed'>('scheduled')
  const [scoreModal, setScoreModal] = useState<MatchItem | null>(null)
  const [scoreA, setScoreA] = useState('')
  const [scoreB, setScoreB] = useState('')

  const { data: matches = [], isLoading } = useQuery<MatchItem[]>({
    queryKey: ['admin-matches'],
    queryFn: () => getMatches(),
  })

  const openScoreModal = (m: MatchItem) => {
    setScoreModal(m)
    setScoreA(m.team_a_score != null ? String(m.team_a_score) : '')
    setScoreB(m.team_b_score != null ? String(m.team_b_score) : '')
  }

  const goLiveMut = useMutation({
    mutationFn: (id: number) => goLiveMatch(id),
    onSuccess: () => { toast.success('Match is now live.'); qc.invalidateQueries({ queryKey: ['admin-matches'] }) },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not start the match.'),
  })

  const updateScoreMut = useMutation({
    mutationFn: () => updateMatchScore(scoreModal!.id, {
      team_a_score: scoreA === '' ? null : Number(scoreA),
      team_b_score: scoreB === '' ? null : Number(scoreB),
    }),
    onSuccess: () => {
      toast.success('Score updated.')
      qc.invalidateQueries({ queryKey: ['admin-matches'] })
      setScoreModal(null)
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not update the score.'),
  })

  const completeMut = useMutation({
    mutationFn: (m: MatchItem) => completeMatch(m.id, {
      team_a_score: scoreA === '' ? null : Number(scoreA),
      team_b_score: scoreB === '' ? null : Number(scoreB),
    }),
    onSuccess: () => {
      toast.success('Match completed — moved to Past Rankings.')
      qc.invalidateQueries({ queryKey: ['admin-matches'] })
      setScoreModal(null)
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not complete the match.'),
  })

  const stageMut = useMutation({
    mutationFn: ({ id, stage }: { id: number; stage: TournamentStage }) => updateMatchStage(id, stage),
    onSuccess: (_d, vars) => {
      toast.success(`Moved to ${stageLabel(vars.stage)}.`)
      qc.invalidateQueries({ queryKey: ['admin-matches'] })
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Could not move this match.'),
  })

  const scheduled = matches.filter(m => m.status === 'scheduled')
  const live = matches.filter(m => m.status === 'live')
  const completed = matches.filter(m => m.status === 'completed')

  const list = subTab === 'scheduled' ? scheduled : subTab === 'live' ? live : completed

  const subTabs: { key: typeof subTab; label: string; count: number }[] = [
    { key: 'scheduled', label: 'Scheduled', count: scheduled.length },
    { key: 'live', label: 'Live', count: live.length },
    { key: 'completed', label: 'Completed', count: completed.length },
  ]

  if (isLoading) return <p className="text-sm text-gray-500 py-8 text-center">Loading…</p>

  return (
    <div>
      {!scoreModal && (
      <>
      <div className="flex gap-1 mb-4 bg-gray-100 p-1 rounded-lg w-fit flex-wrap">
        {subTabs.map(t => (
          <button key={t.key} onClick={() => setSubTab(t.key)}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors
              ${subTab === t.key ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'}`}>
            {t.label} ({t.count})
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="text-sm text-gray-500 text-center py-8">Nothing here.</p>
      ) : (
        <div className="space-y-3">
          {list.map(m => (
            <div key={m.id} className="border border-gray-200 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-gray-800">{m.team_a_name}</span>
                  <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded">VS</span>
                  <span className="font-semibold text-gray-800">{m.team_b_name}</span>
                </div>
                {matchStatusBadge(m.status)}
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {m.event_name} · {fmt(m.date)} · {m.time} · {m.venue}
              </p>
              <div className="flex items-center gap-1.5 mt-2">
                <span className="text-xs text-gray-500">Stage:</span>
                <select
                  value={m.stage}
                  disabled={stageMut.isPending}
                  onChange={e => stageMut.mutate({ id: m.id, stage: e.target.value as TournamentStage })}
                  className="text-xs font-medium border border-gray-200 rounded-md px-1.5 py-0.5 text-indigo-700 bg-indigo-50 outline-none focus:ring-1 focus:ring-indigo-400"
                >
                  {STAGE_TILES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </div>
              {(m.status === 'live' || m.status === 'completed') && (
                m.cricket?.active ? (
                  <div className="mt-2 space-y-0.5">
                    {['1', '2'].map(k => m.cricket?.innings?.[k] && (
                      <p key={k} className="text-sm font-semibold text-gray-700">
                        {m.cricket.innings![k].batting_team === m.team_a ? m.team_a_name : m.team_b_name}
                        {' '}{m.cricket.innings![k].score_string}
                      </p>
                    ))}
                    {m.cricket.current_innings === 2 && m.cricket.target != null && (
                      <p className="text-xs text-gray-500">Target {m.cricket.target}</p>
                    )}
                    {m.cricket.result_text && <p className="text-xs text-emerald-600 font-medium">{m.cricket.result_text}</p>}
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-gray-700 mt-2">
                    Score: {m.team_a_score ?? '–'} — {m.team_b_score ?? '–'}
                  </p>
                )
              )}

              <div className="flex flex-wrap items-center gap-2 mt-3">
                {m.status === 'scheduled' && (
                  <Button size="sm" variant="danger" disabled={goLiveMut.isPending} onClick={() => goLiveMut.mutate(m.id)}>
                    <Radio size={14} /> Go Live
                  </Button>
                )}
                {m.status === 'live' && (
                  <Button size="sm" variant="primary" onClick={() => openScoreModal(m)}>
                    <Radio size={14} /> Live Score
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      </>
      )}

      {scoreModal && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-800">Live Score — {scoreModal.team_a_name} vs {scoreModal.team_b_name}</h2>
            <button onClick={() => setScoreModal(null)} className="text-xs text-blue-600 hover:underline">← Back</button>
          </div>
          <div className="space-y-4">
            {scoreModal.cricket?.active && (
              <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                Ball-by-ball cricket scoring for this match is done from the event app's Live Score page
                (Team Challenge → match → Live Score). The totals below are a manual override/correction only.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">{scoreModal.team_a_name}</label>
                <Input type="number" min={0} value={scoreA} onChange={e => setScoreA(e.target.value)} placeholder="0" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">{scoreModal.team_b_name}</label>
                <Input type="number" min={0} value={scoreB} onChange={e => setScoreB(e.target.value)} placeholder="0" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={updateScoreMut.isPending} onClick={() => updateScoreMut.mutate()}>
                Update Score
              </Button>
              <Button variant="primary" disabled={completeMut.isPending} onClick={() => completeMut.mutate(scoreModal)}>
                <Flag size={14} /> Mark Completed
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
