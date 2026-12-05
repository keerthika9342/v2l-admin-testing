import { Link } from 'react-router-dom'
import React, { useEffect, useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Trophy, Swords, Layers, Settings2, RefreshCw, Lock, Unlock, Trash2, Crown, MapPin } from 'lucide-react'
import { PlacesPanel } from './PlacesPanel'
import { PoolBestPlayers } from './PoolBestPlayers'
import { TeamHistoryView } from './TeamHistoryView'
import { districtTournamentGroups } from './districtTournamentGroups'
import { geoApi } from '../../api/geo'
import { getTournamentStructure } from '../../api/cricketLadder'
import { TournamentStructureCard } from './TournamentStructureCard'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Select'
import { getMatches, type EventItem, type MatchItem } from '../../api/games'
import {
  LADDER_LEVELS, createLadderMatch, createLadderSeries, deleteLadderSeries, finalizeLadder, getLadderChallenges, getLadderOverview,
  getRegistrations, getScopes, qualifyLadder, reviewRegistration, getLadderSeries, getLadderStandings, getLadderTopFour, recalculateLadder, updateLadderSeries,
  type LadderLevel, type LadderRow, type LadderSeriesInput, type LadderSeriesSettings,
} from '../../api/cricketLadder'

// Cricket: ONE tournament per game that holds the whole points ladder.
// Village -> Taluk -> Revenue Division -> District -> Zone -> Tamil Nadu State.
// Teams are placed by their leader's village; challenges, matches and promotion run on their own.

const DEFAULT_TARGETS: Record<LadderLevel, string> = {
  village: '10', taluk: '20', revenue_division: '30', district: '40', zone: '50', state: '60',
}

const errText = (e: any, fallback: string) => {
  const d = e?.response?.data
  if (!d) return fallback
  if (typeof d === 'string') return d
  if (d.detail) return String(d.detail)
  const first = Object.values(d)[0]
  return Array.isArray(first) ? String(first[0]) : String(first ?? fallback)
}

type Form = {
  name: string; description: string; overs: string; targets: Record<LadderLevel, string>
  topFour: string; ticketMode: 'unlimited' | 'limited'; ticketLimit: string; upset: string
  rematchDays: string; expiryHours: string; win: string; tie: string; noResult: string; loss: string
  prizeOn: boolean; prizeTitle: string; prizeDetails: string
  scopeLevel: LadderLevel | ''; placeId: string; qualCount: string
}

const blankForm = (): Form => ({
  name: '', description: '', overs: '5', targets: { ...DEFAULT_TARGETS }, topFour: '4',
  ticketMode: 'unlimited', ticketLimit: '3', upset: '2', rematchDays: '30', expiryHours: '72',
  win: '2', tie: '1', noResult: '1', loss: '0', prizeOn: false, prizeTitle: '', prizeDetails: '',
  scopeLevel: '', placeId: '', qualCount: '2',
})

const formFromSeries = (s: LadderSeriesSettings): Form => {
  const targets = { ...DEFAULT_TARGETS }
  s.level_rules.forEach(r => { targets[r.level] = String(r.target_points) })
  return {
    name: s.name, description: s.description ?? '', overs: s.overs ? String(s.overs) : '', targets,
    topFour: String(s.top_rank_cutoff), ticketMode: s.ticket_limit == null ? 'unlimited' : 'limited',
    ticketLimit: String(s.ticket_limit ?? 3), upset: String(s.upset_multiplier),
    rematchDays: String(s.rematch_cooldown_days), expiryHours: String(s.challenge_expiry_hours),
    win: String(s.points_for_win), tie: String(s.points_for_tie), noResult: String(s.points_for_no_result),
    loss: String(s.points_for_loss),
    prizeOn: !!s.prize_available, prizeTitle: s.prize_title ?? '', prizeDetails: s.prize_details ?? '',
    scopeLevel: s.hierarchy_level ?? '', placeId: s.hierarchy_level ? 'locked' : '', qualCount: String(s.qualification_count ?? 2),
  }
}

const toPayload = (f: Form, withScope = false): LadderSeriesInput => ({
  name: f.name.trim(),
  description: f.description.trim(),
  overs: f.overs ? Number(f.overs) : null,
  level_rules: LADDER_LEVELS.map(l => ({ level: l.value, target_points: Number(f.targets[l.value]) })),
  top_rank_cutoff: Number(f.topFour),
  ticket_limit: f.ticketMode === 'unlimited' ? null : Number(f.ticketLimit),
  upset_multiplier: Number(f.upset),
  rematch_cooldown_days: Number(f.rematchDays),
  challenge_expiry_hours: Number(f.expiryHours),
  points_for_win: Number(f.win), points_for_tie: Number(f.tie),
  points_for_no_result: Number(f.noResult), points_for_loss: Number(f.loss),
  prize_available: f.prizeOn,
  prize_title: f.prizeOn ? f.prizeTitle.trim() : '',
  prize_details: f.prizeOn ? f.prizeDetails.trim() : '',
  qualification_count: Number(f.qualCount) || 1,
  ...(withScope ? {
    hierarchy_level: f.scopeLevel,
    ...(f.scopeLevel ? { [f.scopeLevel === 'village' ? 'taluk' : f.scopeLevel]: Number(f.placeId) } : {}),
  } : {}),
})

const formError = (f: Form): string => {
  if (!f.name.trim()) return 'Give the tournament a name.'
  if (f.scopeLevel && !f.placeId) return 'Pick the area this tournament is for.'
  if (f.scopeLevel && !(Number(f.qualCount) >= 1)) return 'At least 1 team must qualify.'
  const t = LADDER_LEVELS.map(l => Number(f.targets[l.value]))
  if (!f.scopeLevel) {
    if (t.some(n => !Number.isInteger(n) || n < 1)) return 'Every level needs a whole-number target of at least 1.'
    for (let i = 1; i < t.length; i++) if (t[i] <= t[i - 1]) return 'Targets must increase level by level (points carry over).'
  }
  if (!(Number(f.topFour) >= 1)) return 'Top-N must be at least 1.'
  if (f.ticketMode === 'limited' && !(Number(f.ticketLimit) >= 0)) return 'Ticket limit must be 0 or more.'
  if (!(Number(f.upset) >= 1)) return 'The upset multiplier must be at least 1.'
  if (!(Number(f.rematchDays) >= 0)) return 'Rematch days must be 0 or more.'
  if (f.prizeOn && !f.prizeTitle.trim()) return 'Say what the prize / gift is, or switch the prize off.'
  return ''
}

const Stat: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
    <p className="text-xs text-gray-500">{label}</p>
    <p className="text-xl font-semibold text-gray-800">{value}</p>
  </div>
)

// ── level + place picker: every option comes from the Django geography tables ──
const AREA_LEVEL_OPTIONS: Array<{ value: LadderLevel; label: string; area: string }> = [
  { value: 'village', label: 'Village Level', area: 'Taluk' },
  { value: 'taluk', label: 'Taluk Level', area: 'Taluk' },
  { value: 'revenue_division', label: 'Revenue Division Level', area: 'Revenue Division' },
  { value: 'district', label: 'District Level', area: 'District' },
]

const ScopePicker: React.FC<{ form: Form; set: (p: Partial<Form>) => void }> = ({ form, set }) => {
  const lvl = form.scopeLevel
  const placeLevel: LadderLevel | '' = lvl === 'village' ? 'taluk' : lvl     // a Village Level tournament is held over a taluk
  const [district, setDistrict] = useState('')
  const needsDistrict = placeLevel === 'taluk' || placeLevel === 'revenue_division'
  const districts = useQuery({ queryKey: ['scopes', 'district'], queryFn: () => getScopes('district'), enabled: needsDistrict })
  const places = useQuery({
    queryKey: ['scopes', placeLevel, district],
    queryFn: () => getScopes(placeLevel as LadderLevel, { district: district ? Number(district) : undefined }),
    enabled: !!placeLevel && (!needsDistrict || !!district),
  })
  const info = AREA_LEVEL_OPTIONS.find(l => l.value === lvl)
  const levelOptions = [{ value: '', label: 'Whole Tamil Nadu ladder (all levels in one tournament)' },
    ...AREA_LEVEL_OPTIONS.map(l => ({ value: l.value, label: `${l.label} tournament` }))]
  const asOptions = (rows?: Array<{ id: number; name: string; parent: string }>) =>
    (rows ?? []).map(r => ({ value: r.id, label: r.parent ? `${r.name} — ${r.parent}` : r.name }))
  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
      <p className="text-sm font-semibold text-gray-800">Where does this tournament run?</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Tournament level" value={lvl} options={levelOptions}
          onChange={e => { setDistrict(''); set({ scopeLevel: e.target.value as LadderLevel | '', placeId: '' }) }} />
        {needsDistrict && (
          <Select label="District" value={district} placeholder="Choose district" options={asOptions(districts.data)}
            onChange={e => { setDistrict(e.target.value); set({ placeId: '' }) }} />
        )}
        {lvl && (
          <Select label={info?.area ?? 'Area'} value={form.placeId}
            placeholder={needsDistrict && !district ? 'Choose a district first' : places.isFetching ? 'Loading…' : 'Choose'}
            options={asOptions(places.data)} onChange={e => set({ placeId: e.target.value })} />
        )}
        {lvl && (
          <Input label="Teams that qualify for the next level" type="number" min={1} value={form.qualCount}
            onChange={e => set({ qualCount: e.target.value })} />
        )}
      </div>
      {lvl ? (
        <p className="text-xs text-gray-600">
          {lvl === 'village'
            ? 'Every village team of the chosen taluk can register and play every other village team of that taluk.'
            : `Teams of the chosen ${info?.area.toLowerCase()} can register.`}{' '}
          You approve the teams, create matches, then qualify the top {form.qualCount || 'N'}
          {lvl === 'district' ? ' — the District tournament crowns the winners.' : ' to the next level.'}
        </p>
      ) : (
        <p className="text-xs text-gray-600">One tournament that carries teams from Village up to Tamil Nadu State automatically by points.</p>
      )}
    </div>
  )
}

// ── create / edit form ────────────────────────────────────────────────────
const SettingsForm: React.FC<{
  form: Form; setForm: (f: Form) => void; onSubmit: () => void; submitting: boolean; submitLabel: string; onCancel?: () => void; showScope?: boolean
}> = ({ form, setForm, onSubmit, submitting, submitLabel, onCancel, showScope }) => {
  const err = formError(form)
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch })
  return (
    <div className="space-y-5">
      {showScope && <ScopePicker form={form} set={set} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Tournament name" value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Tamil Nadu Cricket Championship" />
        <Input label="Overs per match" type="number" min={1} value={form.overs} onChange={e => set({ overs: e.target.value })} />
      </div>
      <Input label="Description (optional)" value={form.description} onChange={e => set({ description: e.target.value })} />

      {!form.scopeLevel && <div>
        <p className="text-sm font-semibold text-gray-800">Points a team needs to leave each level</p>
        <p className="text-xs text-gray-500 mb-2">Points carry over, so each target is a running total (e.g. Village 10 → Taluk 20 → District 30…). A team reaching the target moves up automatically.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {LADDER_LEVELS.map(l => (
            <Input key={l.value} label={l.value === 'state' ? 'Tamil Nadu State (finish line)' : l.label} type="number" min={1}
              value={form.targets[l.value]} onChange={e => set({ targets: { ...form.targets, [l.value]: e.target.value } })} />
          ))}
        </div>
      </div>}

      <div>
        <p className="text-sm font-semibold text-gray-800">Challenges</p>
        <div className="grid gap-3 sm:grid-cols-4 mt-2">
          <Input label="Top-N (no ticket needed)" type="number" min={1} value={form.topFour} onChange={e => set({ topFour: e.target.value })} />
          <Input label="Double-points multiplier" type="number" min={1} value={form.upset} onChange={e => set({ upset: e.target.value })} />
          <Input label="Rematch lock (days)" type="number" min={0} value={form.rematchDays} onChange={e => set({ rematchDays: e.target.value })} />
          <Input label="Reply within (hours)" type="number" min={1} value={form.expiryHours} onChange={e => set({ expiryHours: e.target.value })} />
        </div>
        <div className="flex flex-wrap items-end gap-4 mt-3">
          <label className="text-sm text-gray-700 flex items-center gap-2">
            <input type="radio" checked={form.ticketMode === 'unlimited'} onChange={() => set({ ticketMode: 'unlimited' })} /> Unlimited tickets (testing)
          </label>
          <label className="text-sm text-gray-700 flex items-center gap-2">
            <input type="radio" checked={form.ticketMode === 'limited'} onChange={() => set({ ticketMode: 'limited' })} /> Limited tickets per team
          </label>
          {form.ticketMode === 'limited' && (
            <div className="w-32"><Input label="Tickets per team" type="number" min={0} value={form.ticketLimit} onChange={e => set({ ticketLimit: e.target.value })} /></div>
          )}
        </div>
        <p className="text-xs text-gray-500 mt-1">A ticket is spent only when a team outside the top {form.topFour || 4} challenges a top-{form.topFour || 4} team. It is refunded if the challenge is declined, withdrawn or expires.</p>
      </div>

      <div>
        <p className="text-sm font-semibold text-gray-800 mb-2">Points per result</p>
        <div className="grid gap-3 sm:grid-cols-4">
          <Input label="Win" type="number" min={0} value={form.win} onChange={e => set({ win: e.target.value })} />
          <Input label="Tie" type="number" min={0} value={form.tie} onChange={e => set({ tie: e.target.value })} />
          <Input label="No result" type="number" min={0} value={form.noResult} onChange={e => set({ noResult: e.target.value })} />
          <Input label="Loss" type="number" min={0} value={form.loss} onChange={e => set({ loss: e.target.value })} />
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold text-gray-800">Prize / gift</p>
        <label className="mt-2 flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.prizeOn} onChange={e => set({ prizeOn: e.target.checked })} />
          This tournament has a prize or gift
        </label>
        {form.prizeOn ? (
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <Input label="Prize / gift" value={form.prizeTitle} onChange={e => set({ prizeTitle: e.target.value })} placeholder="Winner trophy + cash prize" />
            <Input label="Details (who gets what)" value={form.prizeDetails} onChange={e => set({ prizeDetails: e.target.value })} placeholder="1st: trophy + Rs 50,000, 2nd: Rs 25,000…" />
          </div>
        ) : <p className="mt-1 text-xs text-gray-500">Players will see "No prize" for this tournament.</p>}
      </div>

      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="flex gap-2">
        <Button onClick={onSubmit} loading={submitting} disabled={!!err}>{submitLabel}</Button>
        {onCancel && <Button variant="secondary" onClick={onCancel}>Cancel</Button>}
      </div>
    </div>
  )
}

// "where am I" progress bar: Village > Taluk > Revenue Division > District
const LevelSteps: React.FC<{ level: string }> = ({ level }) => {
  const steps: Array<[string, string]> = [['village', 'Village'], ['taluk', 'Taluk'], ['revenue_division', 'Revenue Division'], ['district', 'District']]
  const idx = steps.findIndex(x => x[0] === level)
  if (idx < 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Tournament rounds">
      {steps.map(([k, label], i) => (
        <React.Fragment key={k}>
          <span className={`inline-flex items-center gap-1.5 rounded-full py-1 pl-1.5 pr-3 text-xs font-semibold ${i === idx ? 'bg-blue-600 text-white shadow' : i < idx ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
            <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${i === idx ? 'bg-white text-blue-600' : i < idx ? 'bg-green-600 text-white' : 'bg-gray-300 text-white'}`}>{i < idx ? '✓' : i + 1}</span>{label}
          </span>
          {i < steps.length - 1 && <span className="text-gray-300">›</span>}
        </React.Fragment>
      ))}
    </div>
  )
}

// ── standings table ───────────────────────────────────────────────────────
const StandingsTable: React.FC<{ rows: LadderRow[]; topN: number; qualifyLabel?: string; onTeam?: (teamId: number) => void; cutoff?: number; compact?: boolean }> = ({ rows, topN, qualifyLabel, onTeam, cutoff, compact }) => (
  <div className="overflow-x-auto rounded-xl border border-blue-100 bg-white shadow-sm">
    <table className="min-w-full text-sm">
      <thead className="bg-blue-50 text-xs font-semibold text-blue-900">
        <tr>
          <th className="px-2 py-2 text-left" title="Position">#</th><th className="px-2 py-2 text-left">Team</th>
          <th className="hidden px-2 py-2 text-left sm:table-cell">Village</th>
          <th className="px-2 py-2 text-center" title="Matches played">Played</th><th className="px-2 py-2 text-center" title="Matches won">Won</th>
          <th className="px-2 py-2 text-center" title="Matches lost">Lost</th>
          <th className="hidden px-2 py-2 text-center md:table-cell" title="Net run rate - separates teams on equal points">Run rate</th>
          <th className="px-2 py-2 text-center" title="Points earned">Points</th>
          {!compact && <><th className="px-2 py-2 text-center">To target</th><th className="px-2 py-2 text-center">Tickets used</th></>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, idx) => (
          <React.Fragment key={r.entry}>
          {cutoff != null && idx === cutoff && (
            <tr><td colSpan={compact ? 8 : 10} className="border-y-2 border-dashed border-blue-300 bg-blue-50 px-2 py-1 text-center text-xs font-semibold text-blue-700">▲ Qualification line — the teams above it move up to the next round</td></tr>
          )}
          <tr className={`border-t border-gray-100 hover:bg-blue-50/40 ${r.top_four ? 'bg-green-50/70' : ''}`}>
            <td className="px-2 py-1.5 font-medium">{r.rank}</td>
            <td className="px-2 py-1.5">
              {onTeam
                ? <button className="font-medium text-gray-800 hover:text-blue-600 hover:underline text-left" title="Open team history" onClick={() => onTeam(r.team)}>{r.team_name}</button>
                : <span className="font-medium text-gray-800">{r.team_name}</span>}
              {r.top_four && <span className="ml-2"><Badge label={qualifyLabel ?? `Top ${topN}`} variant="green" /></span>}
              {r.waiting_for_zone && <span className="ml-2"><Badge label="Waiting for a zone" variant="yellow" /></span>}
              <div className="text-xs text-gray-400">{r.team_leader_name}</div>
              {r.players && r.players.length > 0 && (
                <div className="mt-0.5 text-xs text-teal-700">
                  Players: {r.players.filter(p => p.role === 'Player').map(p => p.name + (p.is_leader ? ' (C)' : '')).join(', ')}
                </div>
              )}
            </td>
            <td className="hidden px-2 py-1.5 text-gray-600 sm:table-cell">{r.village}</td>
            <td className="px-2 py-1.5 text-center">{r.played}</td>
            <td className="px-2 py-1.5 text-center">{r.won}</td>
            <td className="px-2 py-1.5 text-center">{r.lost}</td>
            <td className="hidden px-2 py-1.5 text-center md:table-cell">{r.nrr.toFixed(3)}</td>
            <td className="px-2 py-1.5 text-center font-semibold">{r.points}</td>
            {!compact && <td className="px-2 py-1.5 text-center text-gray-500">{r.level === 'state' ? '—' : r.points_to_target}</td>}
            {!compact && <td className="px-2 py-1.5 text-center text-gray-500">{r.tickets.used}{r.tickets.unlimited ? '' : ` / ${r.tickets.limit}`}</td>}
          </tr>
          </React.Fragment>
        ))}
      </tbody>
    </table>
  </div>
)

// ── one tournament ────────────────────────────────────────────────────────
const LadderDetail: React.FC<{ event: EventItem; series: LadderSeriesSettings; onDeleted: () => void }> = ({ event, series, onDeleted }) => {
  const qc = useQueryClient()
  const sid = series.id
  const [tab, setTab] = useState<'overview' | 'registrations' | 'standings' | 'challenges' | 'matches' | 'top4' | 'places' | 'settings'>('overview')
  const [historyTeam, setHistoryTeam] = useState<number | null>(null)
  const [level, setLevel] = useState<LadderLevel>('village')
  const [form, setForm] = useState<Form>(formFromSeries(series))
  useEffect(() => setForm(formFromSeries(series)), [series])

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['ladder', sid] })
    qc.invalidateQueries({ queryKey: ['ladder-series', event.id] })
  }

  const overview = useQuery({ queryKey: ['ladder', sid, 'overview'], queryFn: () => getLadderOverview(sid) })
  const standings = useQuery({ queryKey: ['ladder', sid, 'standings', level], queryFn: () => getLadderStandings(sid, level), enabled: tab === 'standings' })
  const challenges = useQuery({ queryKey: ['ladder', sid, 'challenges'], queryFn: () => getLadderChallenges(sid), enabled: tab === 'challenges' })
  const matches = useQuery<MatchItem[]>({ queryKey: ['ladder', sid, 'matches'], queryFn: () => getMatches(event.id, undefined, undefined, sid, { limit: 200 }), enabled: tab === 'matches' })
  const isLevel = !!series.hierarchy_level
  const regs = useQuery({ queryKey: ['ladder', sid, 'regs'], queryFn: () => getRegistrations(sid), enabled: isLevel })
  const roster = useQuery({ queryKey: ['ladder', sid, 'roster'], queryFn: () => getLadderStandings(sid, series.hierarchy_level as LadderLevel),
    enabled: isLevel && (tab === 'matches' || tab === 'standings') })
  const reviewMut = useMutation({
    mutationFn: (v: { id: number; action: 'approve' | 'reject' }) => reviewRegistration(sid, v.id, v.action),
    onSuccess: (_d, v) => { toast.success(v.action === 'approve' ? 'Team approved.' : 'Registration rejected.'); refreshAll() },
    onError: e => toast.error(errText(e, 'Could not update the registration.')),
  })
  const [fx, setFx] = useState({ a: '', b: '', date: '', time: '', venue: '' })
  const matchMut = useMutation({
    mutationFn: () => createLadderMatch(sid, { team_a: Number(fx.a), team_b: Number(fx.b), date: fx.date || undefined, time: fx.time || undefined, venue: fx.venue || undefined }),
    onSuccess: () => { toast.success('Match created.'); setFx({ a: '', b: '', date: '', time: '', venue: '' }); refreshAll() },
    onError: e => toast.error(errText(e, 'Could not create the match.')),
  })
  const qualifyMut = useMutation({
    mutationFn: () => qualifyLadder(sid),
    onSuccess: r => {
      toast.success(r.next_series_name ? `${r.qualified.length} team(s) qualified for "${r.next_series_name}".` : 'Tournament closed.')
      refreshAll()
    },
    onError: e => toast.error(errText(e, 'Could not qualify the teams.')),
  })
  const top4 = useQuery({ queryKey: ['ladder', sid, 'top4'], queryFn: () => getLadderTopFour(sid), enabled: tab === 'top4' || tab === 'overview' })

  const saveMut = useMutation({
    mutationFn: () => updateLadderSeries(sid, toPayload(form)),
    onSuccess: () => { toast.success('Tournament settings saved.'); refreshAll() },
    onError: e => toast.error(errText(e, 'Could not save the settings.')),
  })
  const recalcMut = useMutation({
    mutationFn: () => recalculateLadder(sid),
    onSuccess: r => { toast.success(r.promoted ? `${r.promoted} team(s) moved up.` : 'Everything is already up to date.'); refreshAll() },
    onError: e => toast.error(errText(e, 'Could not recalculate.')),
  })
  const finalizeMut = useMutation({
    mutationFn: (reopen: boolean) => finalizeLadder(sid, reopen),
    onSuccess: r => { toast.success(r.finalized ? 'Tamil Nadu top four locked.' : 'Tournament reopened.'); refreshAll() },
    onError: e => toast.error(errText(e, 'Could not update the tournament.')),
  })
  const deleteMut = useMutation({
    mutationFn: () => deleteLadderSeries(sid),
    onSuccess: () => { toast.success('Tournament deleted.'); onDeleted() },
    onError: e => toast.error(errText(e, 'Could not delete (matches already exist).')),
  })

  const ov = overview.data
  const tabs: Array<[typeof tab, string, React.ReactNode]> = [
    ['overview', 'Overview', <Layers size={14} />],
    ...(isLevel ? [['registrations', `Registrations${series.pending_registrations ? ` (${series.pending_registrations})` : ''}`, <Layers size={14} />] as [typeof tab, string, React.ReactNode]] : []),
    ['standings', 'Standings', <Trophy size={14} />],
    ['challenges', 'Challenges', <Swords size={14} />], ['matches', 'Matches', <Swords size={14} />],
    ...(!isLevel ? [['top4', 'TN Top 4', <Crown size={14} />] as [typeof tab, string, React.ReactNode]] : []),
    ['places', 'Places & Players', <MapPin size={14} />], ['settings', 'Settings', <Settings2 size={14} />],
  ]
  const finalized = !!(ov?.finalized ?? series.finalized_at)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold text-gray-800">{series.name}</h3>
          <Link className="inline-flex items-center gap-2 my-2 rounded-lg bg-indigo-700 px-3 py-2 text-sm font-medium text-white" to={`/games/cricket/${event.id}/${sid}/map`}><MapPin size={16} />District flow map</Link>
          <p className="text-xs text-gray-500">{isLevel ? `${series.hierarchy_level_display} · ${series.place_name}` : 'Village → Taluk → Revenue Division → District → Zone → Tamil Nadu State'}</p>
          {isLevel && <div className="mt-2"><LevelSteps level={series.hierarchy_level} /></div>}
        </div>
        <div className="flex items-center gap-2">
          {finalized && <Badge label={isLevel && series.hierarchy_level !== 'state' ? (series.is_championship_final ? 'District Champion crowned' : `Qualified → ${series.next_series_name ?? 'next level'}`) : 'Top four locked'} variant="green" />}
          {isLevel && !finalized && (
            <Button size="sm" loading={qualifyMut.isPending}
              onClick={() => { if (window.confirm(`Close this tournament and send the top ${series.qualification_count} team(s) to the next level?`)) qualifyMut.mutate() }}>
              <Crown size={14} /> {series.hierarchy_level === 'district' ? `Crown top ${series.qualification_count}` : `Qualify top ${series.qualification_count}`}
            </Button>
          )}
          <Badge label={series.prize_available ? `Prize: ${series.prize_title}` : 'No prize'} variant={series.prize_available ? 'yellow' : 'gray'} />
          {!isLevel && <Button variant="secondary" size="sm" loading={recalcMut.isPending} onClick={() => recalcMut.mutate()}>
            <RefreshCw size={14} /> Recalculate
          </Button>}
          <Button variant="ghost" size="sm" title="Delete tournament"
            onClick={() => { if (window.confirm(`Delete "${series.name}"? Only possible before any match exists.`)) deleteMut.mutate() }}>
            <Trash2 size={14} />
          </Button>
        </div>
      </div>

      {historyTeam != null && <TeamHistoryView teamId={historyTeam} onBack={() => setHistoryTeam(null)} onOpenTeam={setHistoryTeam} />}
      {historyTeam == null && (<>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto border-b border-gray-200 px-1 pb-2 [scrollbar-width:thin]">
        {tabs.map(([key, label, icon]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`inline-flex shrink-0 items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border ${tab === key ? 'bg-blue-50 border-blue-400 text-blue-700' : 'border-transparent text-gray-600 hover:bg-gray-50'}`}>
            {icon}{label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        !ov ? <p className="text-sm text-gray-500">Loading…</p> : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat label="Teams on the ladder" value={ov.teams_total} />
              <Stat label="Challenges waiting" value={ov.challenges_pending} />
              <Stat label="Matches to play" value={ov.matches_open} />
              <Stat label="Matches finished" value={ov.matches_completed} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {ov.levels.map((l, i) => (
                <button key={l.level} onClick={() => { setLevel(l.level); setTab('standings') }}
                  className="text-left rounded-xl border border-gray-200 bg-white p-3 hover:border-blue-400">
                  <p className="text-[11px] uppercase tracking-wide text-gray-400">Level {i + 1}</p>
                  <p className="font-semibold text-gray-800">{l.label}</p>
                  <p className="text-xs text-gray-500">{l.level === 'state' ? 'Finish line' : `Target ${l.target_points} pts`}</p>
                  <p className="mt-1 text-sm font-medium text-blue-700">{l.teams} team{l.teams === 1 ? '' : 's'}</p>
                </button>
              ))}
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700 space-y-1">
              <p><b>Rules in force:</b></p>
              <p>• Top {ov.rules.top_four_size} of each pool challenge each other free; a team outside the top {ov.rules.top_four_size} needs a ticket to challenge one ({ov.rules.tickets_unlimited ? 'tickets are unlimited - testing mode' : `${ov.rules.ticket_limit} per team`}).</p>
              <p>• The challenged team accepts or declines. If a team outside the top {ov.rules.top_four_size} beats a top-{ov.rules.top_four_size} team it earns ×{ov.rules.upset_multiplier} points.</p>
              <p>• The same two teams can meet only once every {ov.rules.rematch_cooldown_days} days, whoever challenges.</p>
              <p>• Win {ov.rules.points_for_win} · Tie {ov.rules.points_for_tie} · No result {ov.rules.points_for_no_result} · Loss {ov.rules.points_for_loss}. Unanswered challenges lapse after {ov.rules.challenge_expiry_hours} h.</p>
            </div>
          </div>
        )
      )}

      {tab === 'registrations' && (
        regs.isLoading ? <p className="text-sm text-gray-500">Loading…</p> : (regs.data ?? []).length === 0
          ? <p className="text-sm text-gray-500 text-center py-8 border border-dashed border-gray-200 rounded-xl">No team has registered yet. Team leaders register from the app.</p>
          : (
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="min-w-full text-sm">
                <thead className="bg-blue-50 text-xs font-semibold text-blue-900"><tr>
                  <th className="px-2 py-1.5 text-left">Team</th><th className="px-2 py-1.5 text-left">Leader</th>
                  <th className="px-2 py-1.5 text-left">Tournament level</th><th className="px-2 py-1.5 text-left">District</th><th className="px-2 py-1.5 text-left">Revenue Division</th><th className="px-2 py-1.5 text-left">Taluk</th><th className="px-2 py-1.5 text-left">Village</th><th className="px-2 py-1.5 text-left">Status</th><th className="px-2 py-1.5" />
                </tr></thead>
                <tbody>
                  {regs.data!.map(r => (
                    <tr key={r.id} className="border-t border-gray-100">
                      <td className="px-2 py-1.5 font-medium">{r.team_name}{r.team_registration_status === 'incomplete' && <span className="ml-2"><Badge label="Incomplete registration" variant="yellow" /></span>}</td>
                      <td className="px-2 py-1.5">{r.leader}</td>
                      <td className="px-2 py-1.5">{r.location.tournament_level}</td>
                      <td className="px-2 py-1.5">{r.location.district}</td>
                      <td className="px-2 py-1.5">{r.location.revenue_division}</td>
                      <td className="px-2 py-1.5">{r.location.taluk}</td>
                      <td className="px-2 py-1.5">{r.location.village}</td>
                      <td className="px-2 py-1.5"><Badge label={r.status_display} variant={r.status === 'approved' ? 'green' : r.status === 'pending' ? 'yellow' : 'gray'} /></td>
                      <td className="px-2 py-1.5 text-right space-x-1">
                        {r.status === 'pending' && !finalized && <>
                          <Button size="sm" loading={reviewMut.isPending} disabled={r.team_registration_status === 'incomplete'} title={r.team_registration_status === 'incomplete' ? 'The team has not finished its registration (15 members + submit).' : undefined} onClick={() => reviewMut.mutate({ id: r.id, action: 'approve' })}>Approve</Button>
                          <Button size="sm" variant="secondary" onClick={() => reviewMut.mutate({ id: r.id, action: 'reject' })}>Reject</Button>
                        </>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
      )}

      {tab === 'standings' && (
        <div className="space-y-3">
          {isLevel && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
              <b>How to read this</b>
              <p>Every team plays every other team in its group and earns points for winning. When all matches are played, the <b>Top {series.qualification_count ?? 4}</b> teams move up to the next round automatically.</p>
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            {LADDER_LEVELS.filter(l => !isLevel || (l.value !== 'zone' && l.value !== 'state')).map(l => (
              <button key={l.value} onClick={() => setLevel(l.value)}
                className={`px-3 py-1 rounded-full text-xs font-medium border ${level === l.value ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
                {l.label}
              </button>
            ))}
          </div>
          {standings.isLoading ? <p className="text-sm text-gray-500">Loading…</p> : (
            (standings.data?.levels[0]?.pools ?? []).length === 0
              ? <p className="text-sm text-gray-500 text-center py-8 border border-dashed border-gray-200 rounded-xl">No teams at this level yet.</p>
              : standings.data!.levels[0].pools.map(p => (
                <div key={String(p.location_id)} className="space-y-1.5">
                  <p className="text-sm font-semibold text-gray-800">{p.location_name} <span className="text-xs font-normal text-gray-500">· {p.size} team{p.size === 1 ? '' : 's'} · target {standings.data!.levels[0].target_points} pts</span></p>
                  {isLevel && <p className="text-xs text-gray-500">{p.is_final ? 'The team at the top of this table is the District Champion' : `Top ${p.qualification_count ?? 4} teams qualify → ${p.next_series_name ?? p.next_level_display ?? 'next level'}${p.closed ? ' (finalized)' : ' — they move up automatically once every match is played (or when you press Qualify)'}`}</p>}
                  {isLevel && p.is_final && p.closed && p.teams[0] && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2 text-sm">
                      <span>🏆 District Champion: <b>{p.teams[0].team_name}</b> ({p.teams[0].village})</span>
                      <Button variant="secondary" size="sm" onClick={() => setHistoryTeam(p.teams[0].team)}>View team history</Button>
                    </div>
                  )}
                  <StandingsTable rows={p.teams} topN={standings.data!.top_four_size} onTeam={setHistoryTeam}
                    compact={isLevel} cutoff={isLevel && !p.is_final ? (p.qualification_count ?? 4) : undefined}
                    qualifyLabel={isLevel ? (p.is_final ? (p.closed ? 'Champion' : 'Leading') : p.closed ? 'Qualified' : 'Qualifying spot') : undefined} />
                  {isLevel && p.series != null && <PoolBestPlayers seriesId={sid} pool={p.series} onOpenTeam={setHistoryTeam} />}
                </div>
              ))
          )}
        </div>
      )}

      {tab === 'challenges' && (
        challenges.isLoading ? <p className="text-sm text-gray-500">Loading…</p> : (challenges.data ?? []).length === 0
          ? <p className="text-sm text-gray-500 text-center py-8 border border-dashed border-gray-200 rounded-xl">No challenges yet. Team leaders send them from the app.</p>
          : (
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="min-w-full text-sm">
                <thead className="bg-blue-50 text-xs font-semibold text-blue-900"><tr>
                  <th className="px-2 py-1.5 text-left">Challenger</th><th className="px-2 py-1.5 text-left">Opponent</th>
                  <th className="px-2 py-1.5 text-left">Level</th><th className="px-2 py-1.5 text-center">Ticket</th>
                  <th className="px-2 py-1.5 text-left">Status</th>
                </tr></thead>
                <tbody>
                  {challenges.data!.map(c => (
                    <tr key={c.id} className="border-t border-gray-100">
                      <td className="px-2 py-1.5">{c.challenger_team_name} <span className="text-xs text-gray-400">#{c.challenger_rank ?? '–'}</span></td>
                      <td className="px-2 py-1.5">{c.opponent_team_name} <span className="text-xs text-gray-400">#{c.opponent_rank ?? '–'}</span></td>
                      <td className="px-2 py-1.5">{c.ladder_level_display ?? c.ladder_level}</td>
                      <td className="px-2 py-1.5 text-center">{c.ticket_required ? (c.ticket_consumed ? 'Used' : 'Refunded') : 'Free'}</td>
                      <td className="px-2 py-1.5">
                        <Badge label={c.status === 'approved' ? 'Accepted' : c.status === 'pending' ? 'Waiting for reply' : (c.closed_reason || c.status)}
                          variant={c.status === 'approved' ? 'green' : c.status === 'pending' ? 'blue' : 'gray'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
      )}

      {tab === 'matches' && isLevel && !finalized && (
        <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
          <p className="text-sm font-semibold text-gray-800">Create a match between two approved teams</p>
          {(() => {
            const teams = (roster.data?.levels[0]?.pools ?? []).flatMap(p => p.teams).map(t => ({ value: t.team, label: t.team_name }))
            return (
              <div className="grid gap-3 sm:grid-cols-5">
                <Select label="Team A" value={fx.a} placeholder="Choose" options={teams} onChange={e => setFx({ ...fx, a: e.target.value })} />
                <Select label="Team B" value={fx.b} placeholder="Choose" options={teams.filter(t => String(t.value) !== fx.a)} onChange={e => setFx({ ...fx, b: e.target.value })} />
                <Input label="Date" type="date" value={fx.date} onChange={e => setFx({ ...fx, date: e.target.value })} />
                <Input label="Time" type="time" value={fx.time} onChange={e => setFx({ ...fx, time: e.target.value })} />
                <Input label="Venue" value={fx.venue} onChange={e => setFx({ ...fx, venue: e.target.value })} />
              </div>
            )
          })()}
          <Button size="sm" loading={matchMut.isPending} disabled={!fx.a || !fx.b} onClick={() => matchMut.mutate()}>Create match</Button>
          <p className="text-xs text-gray-500">Teams can also challenge each other from the app. Points are awarded when a match is completed.</p>
        </div>
      )}

      {tab === 'matches' && (
        matches.isLoading ? <p className="text-sm text-gray-500">Loading…</p> : (matches.data ?? []).length === 0
          ? <p className="text-sm text-gray-500 text-center py-8 border border-dashed border-gray-200 rounded-xl">No matches yet — one is created the moment a challenge is accepted.</p>
          : (
            <div className="space-y-2">
              {matches.data!.map(m => (
                <div key={m.id} className="rounded-xl border border-gray-200 bg-white p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-gray-800">{m.team_a_name} <span className="text-gray-400">vs</span> {m.team_b_name}</p>
                    <p className="text-xs text-gray-500">{m.date} {m.time} · {m.venue}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {m.ladder_level_display && <Badge label={m.ladder_level_display} variant="purple" />}
                    {m.ladder_upset && <Badge label="Upset · double points" variant="yellow" />}
                    <Badge label={m.status} variant={m.status === 'completed' ? 'green' : m.status === 'live' ? 'red' : 'blue'} />
                    {m.status === 'completed' && <span className="text-sm text-gray-700">{m.team_a_score ?? '-'} : {m.team_b_score ?? '-'}</span>}
                  </div>
                </div>
              ))}
            </div>
          )
      )}

      {tab === 'top4' && (
        top4.isLoading ? <p className="text-sm text-gray-500">Loading…</p> : (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">The best teams at Tamil Nadu State level. {top4.data?.teams_at_state ?? 0} team(s) have reached the final level.</p>
            {top4.data && top4.data.top_four.length > 0
              ? <StandingsTable rows={top4.data.top_four} topN={top4.data.top_four_size} />
              : <p className="text-sm text-gray-500 text-center py-8 border border-dashed border-gray-200 rounded-xl">No team has reached the State level yet.</p>}
            {top4.data && top4.data.others.length > 0 && (
              <><p className="text-xs text-gray-500">Other State-level teams</p><StandingsTable rows={top4.data.others} topN={top4.data.top_four_size} /></>
            )}
            <div className="flex gap-2">
              {top4.data?.finalized
                ? <Button variant="secondary" onClick={() => finalizeMut.mutate(true)} loading={finalizeMut.isPending}><Unlock size={14} /> Reopen</Button>
                : <Button onClick={() => { if (window.confirm('Lock the Tamil Nadu top four? No further challenges will be accepted.')) finalizeMut.mutate(false) }}
                    loading={finalizeMut.isPending} disabled={(top4.data?.top_four.length ?? 0) < (top4.data?.top_four_size ?? 4)}>
                    <Lock size={14} /> Lock the top four
                  </Button>}
            </div>
          </div>
        )
      )}

      {tab === 'places' && <PlacesPanel seriesId={sid} />}

      {tab === 'settings' && (
        <SettingsForm form={form} setForm={setForm} onSubmit={() => saveMut.mutate()} submitting={saveMut.isPending} submitLabel="Save settings" />
      )}
      </>)}
    </div>
  )
}

// ── entry point for a Cricket game ────────────────────────────────────────
// Created tournaments are listed as cards. Click a card to open it. Tournaments run one after another:
// a new one can be created once the running one has its Tamil Nadu top four locked.
const TournamentCard: React.FC<{ s: LadderSeriesSettings; onOpen: () => void }> = ({ s, onOpen }) => {
  const done = !!s.finalized_at
  const sum = s.ladder_summary
  return (
    <button onClick={onOpen}
      className="cricket-record text-left rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-blue-300 hover:shadow">
      <div className="flex items-start justify-between gap-2">
        <h4 className="font-semibold text-gray-800">{s.name}</h4>
        <Badge label={done ? (s.is_championship_final ? 'Champion crowned' : s.hierarchy_level && s.hierarchy_level !== 'state' ? 'Qualified' : 'Finished') : 'In progress'} variant={done ? 'green' : 'blue'} />
      </div>
      <p className="mt-1 text-xs font-medium text-blue-700">
        {s.hierarchy_level ? `${s.hierarchy_level_display} · ${s.place_name}` : 'Whole Tamil Nadu ladder'}
        {!!s.pending_registrations && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">{s.pending_registrations} awaiting approval</span>}
      </p>
      {s.description && <p className="mt-1 line-clamp-2 text-xs text-gray-500">{s.description}</p>}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div><p className="text-lg font-semibold text-gray-800">{s.teams_count ?? sum?.teams_total ?? 0}</p><p className="text-[11px] text-gray-500">Teams</p></div>
        <div><p className="text-lg font-semibold text-gray-800">{sum?.matches_total ?? 0}</p><p className="text-[11px] text-gray-500">Matches</p></div>
        <div><p className="text-lg font-semibold text-gray-800">{sum?.challenges_pending ?? 0}</p><p className="text-[11px] text-gray-500">Open challenges</p></div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge label={s.prize_available ? `Prize: ${s.prize_title}` : 'No prize'} variant={s.prize_available ? 'yellow' : 'gray'} />
        <span className="text-[11px] text-gray-500">{s.overs ? `${s.overs} overs` : ''}{s.created_at ? ` · created ${new Date(s.created_at).toLocaleDateString()}` : ''}</span>
      </div>
    </button>
  )
}

export const CricketLadderPanel: React.FC<{ event: EventItem; onDeepChange?: (deep: boolean) => void }> = ({ event, onDeepChange }) => {
  const qc = useQueryClient()
  const { data: list = [], isLoading, isError, refetch } = useQuery({ queryKey: ['ladder-series', event.id], queryFn: () => getLadderSeries(event.id) })
  const [openId, setOpenId] = useState<number | null>(null)
  const [districtKey, setDistrictKey] = useState<string | null>(null)
  const geo = useQuery({queryKey: ['cricket-directory-geography'], queryFn: () => Promise.all([
    geoApi.getEveryDistrict(), geoApi.getEveryDivision(), geoApi.getEveryTaluk()
  ]), enabled: list.length > 0})
  const structure = useQuery({queryKey: ['ladder', 'structure', event.id], queryFn: () => getTournamentStructure(event.id), enabled: list.length > 0})
  const groups = useMemo(() => districtTournamentGroups(list, geo.data?.[0].data ?? [], geo.data?.[1].data ?? [],
    geo.data?.[2].data ?? [], structure.data), [list, geo.data, structure.data])
  const selected = groups.find(group => group.key === districtKey)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<Form>(blankForm())

  const opened = useMemo(() => list.find(s => s.id === openId) ?? null, [list, openId])

  useEffect(() => { onDeepChange?.(!!opened || creating || !!selected) }, [opened, creating, selected, onDeepChange])

  const createMut = useMutation({
    mutationFn: () => createLadderSeries({ event: event.id, ...toPayload(form, true) }),
    onSuccess: (created) => {
      toast.success('Tournament created. Teams can register from the app.')
      qc.invalidateQueries({ queryKey: ['ladder-series', event.id] })
      setOpenId(created.id); setCreating(false); setForm(blankForm())
    },
    onError: e => toast.error(errText(e, 'Could not create the tournament.')),
  })

  if (isLoading) return <p className="text-sm text-gray-500 py-8 text-center">Loading…</p>

  if (isError) return <p role="alert">Could not load tournaments. <button onClick={() => refetch()}>Retry</button></p>

  if (creating || list.length === 0) {
    return (
      <div className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-800">{list.length ? 'Create the next cricket tournament' : 'Create the cricket tournament'}</h3>
          <p className="text-sm text-gray-500">
            Create a tournament for one place at any level — Village, Taluk, Revenue Division, District, Zone or Tamil Nadu State —
            or the classic all-in-one ladder. Any number of tournaments can run at the same time. Choose below whether it has a prize or gift.
          </p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <SettingsForm showScope form={form} setForm={setForm} onSubmit={() => createMut.mutate()} submitting={createMut.isPending}
            submitLabel="Create tournament" onCancel={list.length ? () => setCreating(false) : undefined} />
        </div>
      </div>
    )
  }

  if (opened) {
    return (
      <div className="space-y-3">
        <button onClick={() => setOpenId(null)} className="text-sm text-blue-600 hover:underline">← {selected?.name || 'All tournaments'}</button>
        <LadderDetail key={opened.id} event={event} series={opened}
          onDeleted={() => { setOpenId(null); qc.invalidateQueries({ queryKey: ['ladder-series', event.id] }) }} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold text-gray-800">Tournaments ({list.length})</h3>
          <p className="text-xs text-gray-500">
            {list.filter(s => !s.finalized_at).length} running · {list.filter(s => s.finalized_at).length} finished. Create as many as you need — one per place and level.
          </p>
        </div>
        <Button size="sm"
          onClick={() => { setForm(blankForm()); setCreating(true) }}>
          + New tournament
        </Button>
      </div>
      {geo.isError && <p role="alert">District geography could not be loaded. <button className="text-blue-700 underline" onClick={() => geo.refetch()}>Retry</button></p>}
      {geo.isPending || structure.isPending ? <p role="status">Loading districts…</p> : selected ? <>
        <button className="text-sm font-medium text-blue-700 hover:underline" onClick={() => setDistrictKey(null)}>← All districts</button>
        <h3 className="text-xl font-bold">{selected.name}</h3>
        {String(structure.data?.district?.id) === selected.key && <TournamentStructureCard eventId={event.id} onOpen={setOpenId}/>}
        {(['district', 'revenue_division', 'taluk', 'village', 'zone', 'state', ''] as const).map(level => {
          const rows = selected.rows.filter(s => s.hierarchy_level === level)
          if (!rows.length) return null
          const label = LADDER_LEVELS.find(l => l.value === level)?.label || 'All levels'
          return <section key={level} className="space-y-2"><h4 className="font-semibold">{label} tournaments ({rows.length})</h4>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{rows.map(s => <TournamentCard key={s.id} s={s} onOpen={() => setOpenId(s.id)}/>)}</div></section>
        })}
      </> : <section aria-label="Tournament districts" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map(group => <button key={group.key} onClick={() => setDistrictKey(group.key)}
          className="cricket-district flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-colors hover:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500">
          <span className="cricket-district-icon"><MapPin size={21} aria-hidden="true"/></span><span className="flex-1"><strong>{group.name}</strong>
            <span className="block text-sm text-slate-600">{group.rows.length} {group.rows.length === 1 ? 'tournament' : 'tournaments'}</span></span>
          <span aria-hidden="true">→</span></button>)}
      </section>}
    </div>
  )
}
