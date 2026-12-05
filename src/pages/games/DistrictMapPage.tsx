import { useDeferredValue, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Trophy, Layers, MapPin, ChevronRight, Search } from 'lucide-react'
import api from '../../api/axios'
import { geoApi } from '../../api/geo'
import { getEvent, getMapMatches, type MatchItem } from '../../api/games'
import { getLadderPlaces, getLadderStandings, type LadderSeriesSettings } from '../../api/cricketLadder'
import { useAuthStore } from '../../store/authStore'
import { TeamHistoryView } from './TeamHistoryView'

import './districtMap.css'
import './cricketTheme.css'

interface Place { id: number; name: string }
const ordered = (rows: Place[]) => [...rows].sort((a, b) => a.name.localeCompare(b.name))
const link = 'text-sm font-medium text-indigo-700 hover:underline'

function LoadError({ retry }: { retry: () => void }) {
  return <p role="alert" className="p-3 text-sm">Could not load records. <button className={link} onClick={retry}>Try again</button></p>
}

export function DistrictMapPage() {
  const role = useAuthStore(s => s.user?.role)
  const { eventId, seriesId, villageId } = useParams()
  if (role !== 'admin' && role !== 'super_admin') return <Navigate to="/login" replace />
  if (![eventId, seriesId, ...(villageId ? [villageId] : [])].every(id => /^[1-9]\d*$/.test(id ?? '')))
    return <Link to="/games">Return to Games</Link>
  return <MapContent key={eventId + '/' + seriesId} event={Number(eventId)} series={Number(seriesId)} village={Number(villageId) || 0} />
}

function MapContent({ event, series, village }: { event: number; series: number; village: number }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const requestedView = params.get('view')
  const view = requestedView && ['division', 'taluk', 'village'].includes(requestedView) ? requestedView : 'district'
  const focus = Number(params.get('focus'))
  const context = useQuery({ queryKey: ['district-map', event, series], queryFn: async () => {
    const [game, tournament] = await Promise.all([getEvent(event), api.get<LadderSeriesSettings>(`/events/tournament-series/${series}/`)])
    if (game.event_type !== 'Cricket' || tournament.data.event !== event || !tournament.data.ladder_enabled) return null
    return tournament.data
  } })
  const districts = useQuery({ queryKey: ['map-districts'], queryFn: async () => ordered((await geoApi.getEveryDistrict()).data), enabled: !!context.data })
  const district = districts.data?.find(d => d.id === Number(params.get('district')))
  const base = `/games/cricket/${event}/${series}/map`
  const divisions = useQuery({ queryKey: ['map-divisions', district?.id], enabled: !!district,
    queryFn: async () => ordered((await geoApi.getAllRevenueDivisions(district!.id)).data) })
  if (context.isError || districts.isError) return <LoadError retry={() => { void (context.isError ? context.refetch() : districts.refetch()) }} />
  if (context.isSuccess && !context.data) return <p>This cricket tournament is unavailable. <Link className={link} to="/games">Games</Link></p>
  if (!districts.data || !context.data) return <p role="status">Loading district map…</p>
  const division = divisions.data?.find(d => d.id === Number(params.get('division')))
  const taluk = Number(params.get('taluk'))
  const mapParams = new URLSearchParams(params)
  mapParams.delete('division')
  mapParams.delete('taluk')
  const closeVillage = () => {
    if (location.state?.fromDistrictMap) navigate(-1)
    else navigate(base + '?' + mapParams, {replace: true})
  }
  const chooseView = (next: string, id?: number) => {
    const values = new URLSearchParams(mapParams)
    values.set('view', next)
    if (id) values.set('focus', String(id))
    else values.delete('focus')
    setParams(values)
  }
  return <main className="cricket-ui mx-auto max-w-6xl space-y-4">
    <Link className={link} to="/games">← Games</Link>
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-sm text-slate-600">{context.data.name}</p><h1 className="text-2xl font-bold">District cricket flow map</h1></div>
      {<label className="grid gap-1 text-sm font-medium">District
        <select className="rounded-lg border bg-white px-3 py-2" value={district?.id ?? ''} onChange={e => setParams(e.target.value ? { district: e.target.value, view } : {})}>
          <option value="">Select district</option>{districts.data.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select></label>}
    </header>
    {district && <div className="atlas-controls"><div role="group" aria-label="Map view">
      <button aria-pressed={view === 'district'} onClick={() => chooseView('district')}>District view</button>
      <button aria-pressed={view === 'division'} onClick={() => chooseView('division')}>Revenue division view</button>
      <button aria-pressed={view === 'taluk'} onClick={() => chooseView('taluk')}>Taluk view</button>
      <button aria-pressed={view === 'village'} onClick={() => chooseView('village')}>Village view</button></div>
      {view === 'division' && divisions.data && <label>Revenue division <select value={focus} onChange={e => chooseView('division', Number(e.target.value))}>
        <option value={0}>All revenue divisions</option>{divisions.data.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select></label>}
      {view === 'taluk' && divisions.data && <TalukPicker divisions={divisions.data} focus={focus} onSelect={id => chooseView('taluk', id)}/>}
    </div>}
    {!district ? <p>{village ? 'Choose a district on the map to open a village.' : districts.data.length ? 'Choose a district to see its tournament hierarchy.' : 'No districts are available.'}</p>
      : divisions.isError ? <LoadError retry={divisions.refetch} />
      : <section className="district-atlas" key={district.id} aria-label={district.name + ' cricket hierarchy'}>
        <div className="atlas-root"><span className="atlas-trophy"><Trophy size={23}/></span>
          <div><small>District level</small><h2>{district.name}</h2></div></div>
        {divisions.isPending ? <p role="status">Loading divisions…</p> : !divisions.data?.length ? <p>No revenue divisions recorded.</p> :
          <DistrictBranches district={district} view={view} divisionFocus={view === 'division' ? focus : 0} onDivision={id => chooseView('division', id)} focus={view === 'taluk' ? focus : 0} onFocus={id => chooseView('taluk', id)} divisions={divisions.data} villageUrl={(d, t, v) =>
            base + '/' + v + '?' + new URLSearchParams({...Object.fromEntries(mapParams), division: String(d), taluk: String(t)})} />}
      </section>}
    {!!village && <VillagePopup onClose={closeVillage}>
      {divisions.isPending && district ? <p>Loading location…</p> : divisions.isError ? <LoadError retry={divisions.refetch}/> :
        district && division && taluk ? <VillageRoute {...{event, series, village, taluk, district, division}}/> : <p>This village path is unavailable.</p>}
    </VillagePopup>}
  </main>
}

function talukQuery(division: number) {
  return {queryKey: ['map-taluks', division], queryFn: async () => ordered((await geoApi.getAllTaluks(division)).data)}
}
function useTaluks(division: number) { return useQuery(talukQuery(division)) }

function TalukPicker({divisions, focus, onSelect}: {divisions: Place[]; focus: number; onSelect: (id: number) => void}) {
  const groups = useQueries({queries: divisions.map(d => talukQuery(d.id))})
  return <label>Taluk <select value={focus} onChange={e => onSelect(Number(e.target.value))}>
    <option value={0}>All taluks</option>
    {divisions.map((d, i) => <optgroup key={d.id} label={d.name}>{groups[i].data?.map(t =>
      <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}
  </select></label>
}

function VillagePopup({onClose, children}: {onClose: () => void; children: React.ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="atlas-popup" aria-labelledby="village-popup-title"
    onCancel={e => { e.preventDefault(); onClose() }}>
    <header><h2 id="village-popup-title">Village details</h2><button autoFocus onClick={onClose}>Close</button></header>
    <div className="atlas-popup-body">{children}</div>
  </dialog>
}
function villageQuery(taluk: number) {
  return {queryKey: ['map-villages', taluk], enabled: !!taluk, queryFn: async () => ordered((await geoApi.getAllVillages(taluk)).data)}
}
function useVillages(taluk: number) { return useQuery(villageQuery(taluk)) }
type VillageUrl = (division: number, taluk: number, village: number) => string

type ScopeProps = {focus: number; onFocus: (id: number) => void}

type MapProps = ScopeProps & {
  divisions: Place[]; district: Place; view: string; divisionFocus: number
  villageUrl: VillageUrl; onDivision: (id: number) => void
}

function DistrictBranches({divisions, district, view, divisionFocus, villageUrl, onDivision, ...scope}: MapProps) {
  const [search, setSearch] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const term = useDeferredValue(search.trim().toLocaleLowerCase())
  const visible = divisions.filter(d => !divisionFocus || d.id === divisionFocus)
  return <>
    <div className="atlas-finder" role="search">
      <Search size={18} aria-hidden="true"/>
      <input ref={input} aria-label="Search revenue divisions, taluks and villages" placeholder="Search divisions, taluks or villages" value={search}
        onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setSearch('') }}/>
      {search && <button onClick={() => {setSearch(''); input.current?.focus()}} aria-label="Clear search">Clear</button>}
    </div>
    {term || view === 'village' ? <PlaceResults divisions={visible} district={district} term={term} villagesOnly={view === 'village'}
      villageUrl={villageUrl} onDivision={id => {setSearch(''); onDivision(id)}} focus={scope.focus} onFocus={id => {setSearch(''); scope.onFocus(id)}}/> :
      <div className={'atlas-divisions' + (visible.length > 3 ? ' atlas-stack' : '')}>
        {visible.map(d => <DivisionBranch {...scope} onDivision={onDivision} key={d.id} division={d} search="" villageUrl={villageUrl}/>)}
      </div>}
  </>
}

function PlaceResults({divisions, district, term, villagesOnly, villageUrl, onDivision, focus, onFocus}: {
  divisions: Place[]; district: Place; term: string; villagesOnly: boolean; villageUrl: VillageUrl; onDivision: (id: number) => void
} & ScopeProps) {
  const groups = useQueries({queries: divisions.map(d => talukQuery(d.id))})
  const branches = divisions.flatMap((division, i) => (groups[i].data ?? [])
    .filter(t => !focus || focus === t.id).map(taluk => ({division, taluk})))
  const villages = useQueries({queries: branches.map(b => villageQuery(b.taluk.id))})
  const matches = (name: string) => name.toLocaleLowerCase().includes(term)
  const results: {key: string; name: string; path: string; href?: string; select?: () => void}[] = []
  if (!villagesOnly && !focus) {
    for (const d of divisions.filter(d => matches(d.name))) {
      results.push({key: 'd'+d.id, name: d.name, path: district.name + ' · Revenue division', select: () => onDivision(d.id)})
    }
  }
  branches.forEach(({division, taluk}, i) => {
    const path = district.name + ' / ' + division.name
    if (!villagesOnly && matches(taluk.name)) results.push({key: 't'+taluk.id, name: taluk.name, path: path + ' · Taluk', select: () => onFocus(taluk.id)})
    for (const v of villages[i].data ?? []) {
      if (matches(v.name) || (villagesOnly && (matches(taluk.name) || matches(division.name)))) {
        results.push({key: 'v'+v.id, name: v.name, path: path + ' / ' + taluk.name + ' · Village', href: villageUrl(division.id, taluk.id, v.id)})
      }
    }
  })
  const queries = [...groups, ...villages]
  const failed = queries.filter(q => q.isError)
  const loading = queries.some(q => q.isPending)
  const [limit, setLimit] = useState(60)
  return <section className="atlas-results" aria-label="Place results">
    <p role="status">{loading ? 'Loading places…' : results.length ? results.length + (results.length === 1 ? ' place' : ' places') : failed.length ? 'Some places could not be loaded.' : 'No matching places.'}</p>
    {!!failed.length && <LoadError retry={() => failed.forEach(q => void q.refetch())}/>}
    <ul>{results.slice(0, limit).map(r => {
      const label = <><strong>{r.name}</strong><small>{r.path}</small></>
      return <li key={r.key}>{r.href ? <Link to={r.href} state={{fromDistrictMap:true}} aria-haspopup="dialog">{label}</Link> :
        <button onClick={r.select}>{label}</button>}</li>
    })}</ul>
    {results.length > limit && <button className={link} onClick={() => setLimit(limit + 60)}>Show more places</button>}
  </section>
}
function DivisionBranch({division, search, villageUrl, focus, onFocus, onDivision}: {onDivision: (id: number) => void; division: Place; search: string; villageUrl: VillageUrl} & ScopeProps) {
  const taluks = useTaluks(division.id)
  const shown = taluks.data?.filter(t => !focus || t.id === focus)
  if (focus && shown && !shown.length) return null
  return <section className="atlas-division">
    <header className="atlas-division-head"><Layers size={20} aria-hidden="true"/><div><small>Revenue division</small><h3><button className="hover:underline" onClick={() => onDivision(division.id)}>{division.name}</button></h3></div>
      {taluks.data && <span>{taluks.data.length} taluks</span>}</header>
    {taluks.isError ? <LoadError retry={taluks.refetch}/> : taluks.isPending ? <p role="status">Loading taluks…</p> : !taluks.data.length ? <p>No taluks recorded.</p> :
      <div className="atlas-taluks">{shown?.map(t => <TalukBranch onFocus={onFocus} key={t.id} taluk={t} search={search} villageUrl={v => villageUrl(division.id, t.id, v)} />)}</div>}
  </section>
}
function TalukBranch({taluk, search, villageUrl, onFocus}: {onFocus: (id: number) => void; taluk: Place; search: string; villageUrl: (id: number) => string}) {
  const villages = useVillages(taluk.id)
  const shown = villages.data?.filter(v => v.name.toLocaleLowerCase().includes(search))
  return <section className="atlas-taluk">
    <header><div><small>Taluk</small><h4><button className="hover:underline" onClick={() => onFocus(taluk.id)}>{taluk.name}</button></h4></div>
      {villages.data && <span>{villages.data.length} villages</span>}</header>
    {villages.isError ? <LoadError retry={villages.refetch}/> : villages.isPending ? <p role="status">Loading villages…</p> : !shown?.length ? <p>{search ? 'No matching villages.' : 'No villages recorded.'}</p> :
      <ul aria-label={taluk.name + ' villages'}>{shown.map(v => <li key={v.id}><Link aria-haspopup="dialog" state={{fromDistrictMap: true}} to={villageUrl(v.id)}>
        <MapPin size={14} aria-hidden="true"/><span>{v.name}</span><ChevronRight size={14} aria-hidden="true"/></Link></li>)}</ul>}
  </section>
}

function VillageRoute(props: {event: number; series: number; village: number; taluk: number; district: Place; division: Place}) {
  const taluks = useTaluks(props.division.id)
  const taluk = taluks.data?.find(t => t.id === props.taluk)
  const villages = useVillages(taluk?.id ?? 0)
  const village = villages.data?.find(v => v.id === props.village)
  if (taluks.isError || villages.isError) return <LoadError retry={taluks.isError ? taluks.refetch : villages.refetch}/>
  if (taluks.isPending || (taluk && villages.isPending)) return <p>Loading village…</p>
  if (!village || !taluk) return <p>This village does not belong to the selected branch.</p>
  return <VillageDetails key={village.id} {...props} place={village} talukName={taluk.name}/>
}

function VillageDetails({event, series, district, division, taluk, talukName, place}: {
  event: number; series: number; district: Place; division: Place; taluk: number; talukName: string; place: Place
}) {
  const [team, setTeam] = useState<number | null>(null)
  const places = useQuery({ queryKey: ['map-players', series, district.id, division.id, taluk, place.id],
    queryFn: () => getLadderPlaces(series, {district: district.id, revenue_division: division.id, taluk, village: place.id}) })
  const standings = useQuery({ queryKey: ['map-standings', series, place.id], queryFn: () => getLadderStandings(series, 'village', place.id) })
  const fixtures = useQuery({ queryKey: ['map-fixtures', event, series], queryFn: () => getMapMatches(event, series), refetchInterval: 30000 })
  const failed = [places, standings, fixtures].find(q => q.isError)
  if (failed) return <LoadError retry={() => { void failed.refetch() }}/>
  if (!places.data || !standings.data || !fixtures.data) return <p>Loading teams and matches…</p>
  const players = places.data.rows
  const rows = standings.data.levels.filter(l => l.level === 'village').flatMap(l => l.pools.filter(p => p.location_id === place.id).flatMap(p => p.teams))
  const teams = new Map(players.map(p => [p.team, p.team_name]))
  rows.forEach(r => teams.set(r.team, r.team_name))
  const matches = fixtures.data.filter(m => teams.has(m.team_a) || teams.has(m.team_b))
  if (team !== null) return <TeamHistoryView teamId={team} onBack={() => setTeam(null)} onOpenTeam={setTeam}/>
  return <article className="space-y-5">
    <header className="rounded-xl border border-amber-300 bg-amber-50 p-4"><p className="text-sm">{district.name} / {division.name} / {talukName}</p><h2 className="text-xl font-bold">{place.name}</h2></header>
    <section><h2 className="mb-2 font-semibold">Matches involving village teams ({matches.length})</h2>
      {matches.length ? <div className="grid gap-2">{matches.map(m => <MatchCard key={m.id} match={m}/>)}</div> : <p>No matches recorded for these teams in this tournament.</p>}</section>
    <section><h2 className="mb-2 font-semibold">Teams and squads ({teams.size})</h2>
      {!teams.size && <p>No teams recorded for this village in this tournament.</p>}
      <div className="grid gap-3 sm:grid-cols-2">{Array.from(teams, ([id, name]) => {
        const standing = rows.find(r => r.team === id)
        const squad = players.filter(p => p.team === id)
        return <div key={id} className="rounded-xl border bg-white p-4"><button className={link} onClick={() => setTeam(id)}>{name} · Team history →</button>
          {standing && <p className="my-1 text-sm">Village rank {standing.rank} · {standing.points} points · {standing.won} won · {standing.lost} lost</p>}
          <ul className="mt-2 text-sm">{squad.map(p => <li key={p.player_id}>{p.player}{p.is_leader ? ' · Captain' : ''}{p.position && ' · ' + p.position}</li>)}</ul></div>
      })}</div></section>
  </article>
}
function MatchCard({match: m}: {match: MatchItem}) {
  return <details className="rounded-xl border bg-white p-4" open={m.status === 'live'}>
    <summary className="cursor-pointer font-semibold">{m.team_a_name} vs {m.team_b_name} <span className="ml-1 text-sm font-normal capitalize">{m.status} · {m.date || 'Date pending'}</span></summary>
    <div className="mt-2 grid gap-1 text-sm"><p>{[m.tournament_name, m.ladder_level_display || m.stage_display, m.time, m.venue].filter(Boolean).join(' · ')}</p>
      <p>{m.team_a_name} {m.team_a_score ?? '—'} · {m.team_b_name} {m.team_b_score ?? '—'}</p>
      {Object.entries(m.cricket?.innings ?? {}).map(([key, i]) => <p key={key}>Innings {key} · {i.batting_team === m.team_a ? m.team_a_name : m.team_b_name} · {i.score_string} · {i.overs_display} overs</p>)}
      {m.cricket?.target != null && <p>Target {m.cricket.target}</p>}{m.cricket?.result_text && <strong>{m.cricket.result_text}</strong>}
    </div></details>
}
