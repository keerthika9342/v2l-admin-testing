import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Trophy } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { getTeamHistory, type TeamJourneyRow, type TeamMatchRow, type TeamRecord } from '../../api/cricketLadder'

// A team's complete history from /events/teams/<id>/history/ - real completed matches, nothing typed in.

const fmtDate = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const statusVariant = (s: TeamJourneyRow['status']) => s === 'champion' ? 'yellow' : s === 'qualified' ? 'green' : s === 'running' ? 'blue' : 'gray'

const dot = (j: TeamJourneyRow) => !j.reached ? 'bg-gray-300 ring-gray-300' : j.status === 'champion' ? 'bg-yellow-500 ring-yellow-500' : j.status === 'qualified' ? 'bg-green-600 ring-green-600' : j.status === 'running' ? 'bg-blue-600 ring-blue-600' : 'bg-gray-500 ring-gray-500'

const Tile: React.FC<{ label: string; value: React.ReactNode; sub?: string; tone?: string }> = ({ label, value, sub, tone = 'text-gray-800' }) => (
  <div className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
    <div className="text-[11px] font-bold tracking-wide text-gray-500">{label}</div>
    <div className={`text-2xl font-bold leading-tight ${tone}`}>{value}</div>
    {sub && <div className="text-xs text-gray-400">{sub}</div>}
  </div>
)

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="space-y-1.5"><h4 className="text-sm font-semibold text-gray-800">{title}</h4>{children}</div>
)

const resultLine = (m: TeamMatchRow, me: string) =>
  m.result_text ? (/^won/i.test(m.result_text) ? `${m.result === 'won' ? me : m.opponent} ${m.result_text.charAt(0).toLowerCase()}${m.result_text.slice(1)}` : m.result_text) : ''

const Stage: React.FC<{ j: TeamJourneyRow; me: string; last: boolean; onTeam: (id: number) => void }> = ({ j, me, last, onTeam }) => {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex gap-3">
      <div className="flex w-5 shrink-0 flex-col items-center">
        <span className={`mt-1.5 h-3 w-3 rounded-full ring-2 ring-offset-2 ${dot(j)}`} />
        {!last && <span className={`my-1 w-0.5 flex-1 ${j.reached ? 'bg-gray-300' : 'bg-gray-200'}`} />}
      </div>
      <div className={`mb-3 flex-1 rounded-xl border px-3 py-2.5 ${j.reached ? 'border-gray-200 bg-white' : 'border-dashed border-gray-300 bg-gray-50 opacity-75'}`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[180px] flex-1">
            <div className="text-[11px] font-bold tracking-wide text-gray-500">LEVEL {j.order}{j.is_start ? ' · STARTED HERE' : ''}</div>
            <div className="font-semibold text-gray-800">{j.level_display}</div>
            {j.reached && <div className="text-xs text-gray-500">{j.series_name}</div>}
          </div>
          <Badge label={j.status_display} variant={statusVariant(j.status)} />
        </div>
        {!j.reached && <p className="mt-1 text-sm text-gray-500">{j.note}</p>}
        {j.reached && (
          <>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
              <Badge label={j.entry_display ?? ''} variant={j.entry_type === 'direct' ? 'purple' : 'blue'} />
              {j.entered_from && <span>Finished #{j.entered_from.rank} in {j.entered_from.series_name} · {fmtDate(j.entered_from.qualified_at)}</span>}
              {j.entry_type === 'direct' && <span>{j.registration ? `Registration ${j.registration.status} · ${fmtDate(j.registration.submitted_at)}` : 'No qualification from a lower level'}</span>}
            </div>
            <p className="mt-2 text-sm text-gray-700">
              {j.rank ? <b>#{j.rank} of {j.teams} · </b> : null}{j.played} played · {j.won}W {j.lost}L{j.tied ? ` ${j.tied}T` : ''} · {j.points} pts · {j.total_runs} runs · avg {j.average_score}{j.highest_score ? ` · high ${j.highest_score.score}` : ''}
            </p>
            {j.qualified_to && <p className="mt-1 text-sm font-medium text-green-700">➜ Qualified for {j.qualified_to.series_name} (finished #{j.qualified_to.rank}){j.qualified_to.qualified_at ? ` · ${fmtDate(j.qualified_to.qualified_at)}` : ''}</p>}
            {!j.qualified_to && j.status === 'finished' && <p className="mt-1 text-sm text-gray-500">Did not qualify for the next level.</p>}
            {j.in_qualifying_position && <p className="mt-1 text-sm text-blue-600">Currently in a qualifying position - moves up when the admin finalizes this level.</p>}
            {!!j.matches?.length && (
              <>
                <button className="mt-1 text-xs text-blue-600 underline" onClick={() => setOpen(o => !o)}>{open ? 'Hide' : 'Show'} {j.matches.length} matches</button>
                {open && <div className="mt-1">{j.matches.map((m: TeamMatchRow) => (
                  <div key={m.match} className="flex flex-wrap items-center gap-2 border-t border-gray-100 py-1.5 text-sm">
                    <Badge label={m.result === 'won' ? 'W' : m.result === 'lost' ? 'L' : 'T'} variant={m.result === 'won' ? 'green' : m.result === 'lost' ? 'red' : 'gray'} />
                    <div className="min-w-[140px] flex-1">vs <button className="text-blue-600 underline" onClick={() => onTeam(m.opponent_id)}>{m.opponent}</button>
                      <span className="ml-2 text-xs text-gray-400">{fmtDate(m.date)}{m.result_text ? ` · ${resultLine(m, me)}` : ''}</span></div>
                    <span className="font-semibold">{m.own_score ?? '-'} – {m.opponent_score ?? '-'}</span>
                  </div>))}</div>}
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}

const RecordRow: React.FC<{ label: string; r: TeamRecord }> = ({ label, r }) => (
  <tr className="border-t border-gray-100">
    <td className="px-2 py-1.5 font-medium">{label}</td>
    {[r.played, r.won, r.lost, `${r.win_percentage}%`, r.total_runs, r.average_score, r.highest_score?.score ?? '-'].map((v, i) => <td key={i} className="px-2 py-1.5 text-center">{v}</td>)}
  </tr>
)

export const TeamHistoryView: React.FC<{ teamId: number; onBack: () => void; onOpenTeam: (id: number) => void }> = ({ teamId, onBack, onOpenTeam }) => {
  const q = useQuery({ queryKey: ['team-history', teamId], queryFn: () => getTeamHistory(teamId) })
  const h = q.data
  const back = <Button variant="secondary" size="sm" onClick={onBack}><ArrowLeft size={14} /> Back</Button>
  if (q.isLoading) return <div className="space-y-3">{back}<p className="text-sm text-gray-500">Loading…</p></div>
  if (q.isError || !h) {
    const status = (q.error as any)?.response?.status
    return <div className="space-y-3">{back}<p className="text-sm text-red-600">{status === 404 ? ((q.error as any)?.response?.data?.code === 'team_not_found' ? 'This team does not exist.' : 'The team history service was not found on the server (404). Make sure the backend has the /api/events/teams/<id>/history/ route and is restarted.') : `Could not load this team's history${status ? ` (server error ${status})` : ' (cannot reach the server)'}.`}</p></div>
  }
  const s = h.summary, t = h.team
  const place = [t.village, t.taluk && `${t.taluk} Taluk`, t.revenue_division, t.district && `${t.district} District`].filter(Boolean).join(' · ')

  return (
    <div className="space-y-5">
      {back}
      <div className={`rounded-2xl border p-4 ${t.is_champion ? 'border-yellow-300 bg-gradient-to-br from-yellow-50 to-amber-50' : 'border-gray-200 bg-white'}`}>
        <div className="flex flex-wrap items-center gap-3">
          {t.is_champion && <Trophy size={36} className="text-yellow-600" />}
          <div className="flex-1 min-w-[200px]">
            <h3 className="text-xl font-bold text-gray-800">{t.name}</h3>
            <p className="text-sm text-gray-500">{place}</p>
            <p className="text-sm text-gray-500">Captain: {t.captain}</p>
          </div>
          {t.is_champion && <Badge label="District Champion" variant="yellow" />}
        </div>
        {t.description && <p className="mt-2 text-sm text-gray-600">{t.description}</p>}
      </div>

      {s.played === 0 ? <p className="text-sm text-gray-500 text-center py-6 border border-dashed border-gray-200 rounded-xl">This team has not completed a match yet.</p> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile label="MATCHES PLAYED" value={s.played} />
          <Tile label="WINS" value={s.won} tone="text-green-700" />
          <Tile label="LOSSES" value={s.lost} tone="text-red-700" sub={s.tied ? `${s.tied} tied` : undefined} />
          <Tile label="WIN %" value={`${s.win_percentage}%`} tone="text-blue-700" />
          <Tile label="TOTAL RUNS" value={s.total_runs} sub={`${s.runs_conceded} conceded`} />
          <Tile label="AVERAGE SCORE" value={s.average_score} sub={`${s.average_conceded} conceded`} />
          <Tile label="HIGHEST SCORE" value={s.highest_score?.score ?? '-'} sub={s.highest_score ? `vs ${s.highest_score.against}` : undefined} />
          <Tile label="LOWEST SCORE" value={s.lowest_score?.score ?? '-'} sub={s.lowest_score ? `vs ${s.lowest_score.against}` : undefined} />
        </div>
      )}

      {h.achievements.length > 0 && (
        <Section title="Tournament achievements">
          <div className="space-y-1.5">
            {h.achievements.map((a, i) => (
              <div key={i} className={`rounded-lg border px-3 py-2 ${a.icon === 'trophy' ? 'border-yellow-300 bg-yellow-50' : 'border-gray-200'}`}>
                <div className="text-sm font-medium text-gray-800">{a.icon === 'trophy' ? '🏆 ' : a.icon === 'qualified' ? '✅ ' : a.icon === 'unbeaten' ? '💪 ' : a.icon === 'bat' || a.icon === 'win' ? '🏏 ' : '⭐ '}{a.title}</div>
                <div className="text-xs text-gray-500">{a.detail}</div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {h.path.started_level && (
        <Section title="Journey - level by level">
          <div className="mb-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-900">
            Started at the <b>{h.path.started_level_display}</b> ({h.path.entered_directly ? 'Direct Entry' : 'qualified'}). {h.path.qualifications} qualification{h.path.qualifications === 1 ? '' : 's'} on the way; now at the <b>{h.path.current_level_display}</b> - {h.path.current_status}.
          </div>
          <div>{h.journey.map((j, i) => <Stage key={j.level} j={j} me={t.name} last={i === h.journey.length - 1} onTeam={onOpenTeam} />)}</div>
        </Section>
      )}

      {(h.best.biggest_win || h.best.best_batting || h.best.best_bowling) && (
        <Section title="Best performances">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {h.best.best_batting && <Tile label="BEST BATTING" value={`${h.best.best_batting.runs}${h.best.best_batting.not_out ? '*' : ''}`} sub={`${h.best.best_batting.name} · ${h.best.best_batting.balls} balls vs ${h.best.best_batting.against}`} />}
            {h.best.best_bowling && <Tile label="BEST BOWLING" value={`${h.best.best_bowling.wickets}/${h.best.best_bowling.runs}`} sub={`${h.best.best_bowling.name} vs ${h.best.best_bowling.against}`} />}
            {h.best.biggest_win && <Tile label="BIGGEST WIN" value={`by ${h.best.biggest_win.margin} runs`} sub={`${h.best.biggest_win.score}-${h.best.biggest_win.against_score} vs ${h.best.biggest_win.against}`} />}
          </div>
        </Section>
      )}

      {Object.keys(h.by_level).length > 0 && (
        <Section title="Record by level">
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr><th className="px-2 py-1.5 text-left">Level</th>{['P', 'W', 'L', 'Win %', 'Runs', 'Avg', 'High'].map(c => <th key={c} className="px-2 py-1.5 text-center">{c}</th>)}</tr>
              </thead>
              <tbody>
                {Object.entries(h.by_level).map(([k, r]) => <RecordRow key={k} label={r.level_display ?? k} r={r} />)}
                <RecordRow label="All levels" r={s} />
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {(h.top_scorer || h.top_wicket_taker) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {h.top_scorer && <Tile label="TOP RUN SCORER" value={h.top_scorer.name} sub={`${h.top_scorer.runs} runs · highest ${h.top_scorer.highest} · SR ${h.top_scorer.strike_rate.toFixed(0)}`} />}
          {h.top_wicket_taker && <Tile label="TOP WICKET TAKER" value={h.top_wicket_taker.name} sub={`${h.top_wicket_taker.wickets} wickets${h.top_wicket_taker.economy != null ? ` · economy ${h.top_wicket_taker.economy.toFixed(1)}` : ''}`} />}
        </div>
      )}

      {h.squad.length > 0 && (
        <Section title="Squad figures">
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr><th className="px-2 py-1.5 text-left">Player</th>{['Mat', 'Runs', 'HS', 'SR', 'Wkts', 'Econ'].map(c => <th key={c} className="px-2 py-1.5 text-center">{c}</th>)}</tr>
              </thead>
              <tbody>
                {h.squad.map(p => (
                  <tr key={p.player_id} className="border-t border-gray-100">
                    <td className="px-2 py-1.5"><span className="font-medium">{p.name}</span>{p.is_captain ? ' (C)' : ''} <span className="text-xs text-gray-400">{p.position}</span></td>
                    {[p.matches, p.runs, p.highest, p.strike_rate ? p.strike_rate.toFixed(0) : '-', p.wickets, p.economy != null ? p.economy.toFixed(1) : '-'].map((v, i) => <td key={i} className="px-2 py-1.5 text-center">{v}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {h.recent_matches.length > 0 && (
        <Section title="Recent results">
          <div className="space-y-1.5">
            {h.recent_matches.map(m => (
              <div key={m.match} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 px-3 py-2">
                <Badge label={m.result === 'won' ? 'Won' : m.result === 'lost' ? 'Lost' : 'Tied'} variant={m.result === 'won' ? 'green' : m.result === 'lost' ? 'red' : 'gray'} />
                <div className="flex-1 min-w-[160px]">
                  <div className="text-sm font-medium text-gray-800">vs <button className="text-blue-600 underline" onClick={() => onOpenTeam(m.opponent_id)}>{m.opponent}</button></div>
                  <div className="text-xs text-gray-500">{m.level_display} · {fmtDate(m.date)}{m.result_text ? ` · ${m.result_text}` : ''}</div>
                </div>
                <div className="text-sm font-semibold text-gray-800">{m.own_score ?? '-'} – {m.opponent_score ?? '-'}</div>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}
