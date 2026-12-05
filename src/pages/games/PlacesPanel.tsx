import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, MapPin, Search, X } from 'lucide-react'
import { LADDER_LEVELS, getLadderPlaces, type LadderLevel, type PlaceFilters, type PlaceNode } from '../../api/cricketLadder'

// Admin: every place (Zone > District > Revenue Division > Taluk > Village) with its teams and
// players. Click a place to filter the player table; the table can also be searched by level / name.

const LEVEL_LABEL: Record<PlaceNode['level'], string> = {
  zone: 'Zone', district: 'District', revenue_division: 'Revenue Division', taluk: 'Taluk', village: 'Village',
}
const FILTER_KEY: Record<PlaceNode['level'], keyof PlaceFilters> = {
  zone: 'zone', district: 'district', revenue_division: 'revenue_division', taluk: 'taluk', village: 'village',
}

const TreeNode: React.FC<{
  node: PlaceNode; depth: number; selected: PlaceFilters; onPick: (n: PlaceNode, path: PlaceNode[]) => void; path: PlaceNode[]
  onlyWithTeams: boolean
}> = ({ node, depth, selected, onPick, path, onlyWithTeams }) => {
  const [open, setOpen] = useState(depth < 1)
  const active = selected[FILTER_KEY[node.level]] === node.id
  const here = [...path, node]
  if (onlyWithTeams && node.teams === 0) return null
  return (
    <div>
      <div className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-sm cursor-pointer ${active ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-gray-50'}`}
        style={{ paddingLeft: 6 + depth * 14 }}
        onClick={() => { onPick(node, here); if (node.children.length) setOpen(o => !o) }}>
        {node.children.length
          ? (open ? <ChevronDown size={14} /> : <ChevronRight size={14} />)
          : <MapPin size={12} className="text-gray-400" />}
        <span className={`truncate ${node.teams ? 'font-medium' : 'font-normal text-gray-400'}`}>{node.name}</span>
        <span className="text-[10px] uppercase text-gray-400">{LEVEL_LABEL[node.level]}</span>
        <span className="ml-auto text-xs text-gray-500 whitespace-nowrap">
          {node.level !== 'village' && `${node.villages} villages · `}{node.teams} teams · {node.players} players
        </span>
      </div>
      {open && node.children.map(c => (
        <TreeNode key={`${c.level}-${c.id}`} node={c} depth={depth + 1} selected={selected} onPick={onPick} path={here} onlyWithTeams={onlyWithTeams} />
      ))}
    </div>
  )
}

export const PlacesPanel: React.FC<{ seriesId: number }> = ({ seriesId }) => {
  const [filters, setFilters] = useState<PlaceFilters>({})
  const [trail, setTrail] = useState<PlaceNode[]>([])
  const [q, setQ] = useState('')
  const [onlyWithTeams, setOnlyWithTeams] = useState(false)
  const query = useQuery({
    queryKey: ['ladder', seriesId, 'places', filters],
    queryFn: () => getLadderPlaces(seriesId, filters),
  })
  const data = query.data

  const pick = (_node: PlaceNode, path: PlaceNode[]) => {
    const next: PlaceFilters = { q: filters.q, level: filters.level }
    path.forEach(p => { (next as any)[FILTER_KEY[p.level]] = p.id })
    setFilters(next)
    setTrail(path)
  }
  const clear = () => { setFilters({}); setTrail([]); setQ('') }

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="lg:col-span-2 rounded-xl border border-gray-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-gray-800">Road map of places</h4>
          {data && <span className="text-xs text-gray-500">{data.totals.teams} teams · {data.totals.players} players</span>}
        </div>
        {data && (
          <p className="mb-1 text-xs text-gray-600">
            Tamil Nadu: {data.totals.zones} zones · {data.totals.districts} districts · {data.totals.revenue_divisions} revenue divisions · {data.totals.taluks} taluks · {data.totals.villages} villages
          </p>
        )}
        <p className="mb-1 text-xs text-gray-500">Every place is listed, with or without teams. Click a place to list its players.</p>
        <label className="mb-2 flex items-center gap-2 text-xs text-gray-700">
          <input type="checkbox" checked={onlyWithTeams} onChange={e => setOnlyWithTeams(e.target.checked)} /> Only places that have teams
        </label>
        <div className="max-h-[560px] overflow-auto">
          {query.isLoading && <p className="p-3 text-sm text-gray-500">Loading…</p>}
          {data && data.tree.length === 0 && <p className="p-3 text-sm text-gray-500">No Tamil Nadu places found. Run "python manage.py seed_tn_hierarchy".</p>}
          {data?.tree.map(n => (
            <TreeNode key={`${n.level}-${n.id}`} node={n} depth={0} selected={filters} onPick={pick} path={[]} onlyWithTeams={onlyWithTeams} />
          ))}
        </div>
      </div>

      <div className="lg:col-span-3 rounded-xl border border-gray-200 bg-white p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-2 top-2.5 text-gray-400" />
            <input value={q} onChange={e => setQ(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') setFilters({ ...filters, q }) }}
              placeholder="Search player or team, press Enter"
              className="w-60 rounded-lg border border-gray-300 py-1.5 pl-7 pr-2 text-sm" />
          </div>
          <select value={filters.level ?? ''} onChange={e => setFilters({ ...filters, level: e.target.value as LadderLevel | '' })}
            className="rounded-lg border border-gray-300 py-1.5 px-2 text-sm">
            <option value="">All levels</option>
            {LADDER_LEVELS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
          {(trail.length > 0 || filters.q || filters.level) && (
            <button onClick={clear} className="inline-flex items-center gap-1 text-xs text-gray-600 hover:text-gray-900">
              <X size={12} /> Clear filters
            </button>
          )}
        </div>
        {trail.length > 0 && (
          <p className="mb-2 text-xs text-indigo-700">Showing: {trail.map(t => t.name).join(' → ')}</p>
        )}
        <div className="overflow-auto max-h-[520px]">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-2 py-2">Player</th><th className="px-2 py-2">Role</th><th className="px-2 py-2">Team</th>
                <th className="px-2 py-2">Level</th><th className="px-2 py-2 text-right">Pts</th>
                <th className="px-2 py-2">Village</th><th className="px-2 py-2">Taluk</th>
                <th className="px-2 py-2">Division</th><th className="px-2 py-2">District</th><th className="px-2 py-2">Zone</th>
              </tr>
            </thead>
            <tbody>
              {data?.rows.map(r => (
                <tr key={`${r.team}-${r.player_id}`} className="border-t border-gray-100">
                  <td className="px-2 py-1.5 font-medium">{r.player}{r.is_leader && <span className="ml-1 text-[10px] text-indigo-600">LEADER</span>}</td>
                  <td className="px-2 py-1.5 text-gray-600">{r.role}{r.position ? ` · ${r.position}` : ''}</td>
                  <td className="px-2 py-1.5">{r.team_name}</td>
                  <td className="px-2 py-1.5">{r.level_display}</td>
                  <td className="px-2 py-1.5 text-right">{r.points}</td>
                  <td className="px-2 py-1.5">{r.village}</td><td className="px-2 py-1.5">{r.taluk}</td>
                  <td className="px-2 py-1.5">{r.revenue_division}</td><td className="px-2 py-1.5">{r.district}</td>
                  <td className="px-2 py-1.5">{r.zone}</td>
                </tr>
              ))}
              {data && data.rows.length === 0 && (
                <tr><td colSpan={10} className="px-2 py-6 text-center text-gray-500">No players match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {data && <p className="mt-2 text-xs text-gray-500">{data.count} players across {data.totals.teams_shown} teams{data.count > data.rows.length ? ` (first ${data.rows.length} shown)` : ''}.</p>}
      </div>
    </div>
  )
}
