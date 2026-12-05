import type { LadderSeriesSettings, TournamentStructure } from '../../api/cricketLadder'

interface GeoRow {
  id: number; name: string; district?: number; district_id?: number; district_name?: string
  revenue_division?: number; revenue_division_id?: number
}
interface Group { key: string; name: string; rows: LadderSeriesSettings[] }
const norm = (value?: string | null) => value?.trim().toLocaleLowerCase() || ''

export function districtTournamentGroups(list: LadderSeriesSettings[], districts: GeoRow[], divisions: GeoRow[], taluks: GeoRow[], structure?: TournamentStructure) {
  const known = new Map<number, number>()
  if (structure?.district) {
    const id = structure.district.id
    if (structure.district_level) known.set(structure.district_level.id, id)
    for (const division of structure.divisions) {
      if (division.level) known.set(division.level.id, id)
      for (const t of division.taluks) {
        if (t.taluk_level) known.set(t.taluk_level.id, id)
        if (t.village_level) known.set(t.village_level.id, id)
      }
    }
  }
  const byName = (name?: string | null) => {
    const hits = districts.filter(d => norm(d.name) === norm(name))
    return hits.length === 1 ? hits[0].id : undefined
  }
  const parent = (r: GeoRow) => Number(r.district_id || r.district) || byName(r.district_name)
  for (const s of list) {
    if (known.has(s.id) || !['district','revenue_division','taluk','village'].includes(s.hierarchy_level)) continue
    let id = Number(s.district_id || s.district) || byName(s.district_name)
    if (!id && s.hierarchy_level === 'district') id = byName(s.place_name)
    if (!id && s.hierarchy_level !== 'district') {
      const isDivision = s.hierarchy_level === 'revenue_division'
      const placeId = isDivision ? s.revenue_division : s.taluk
      const candidates = (isDivision ? divisions : taluks).filter(r => placeId ? r.id === Number(placeId) : norm(r.name) === norm(s.place_name))
      const parents = new Set(candidates.map(r => {
        const d = divisions.find(row => row.id === Number(r.revenue_division_id || r.revenue_division))
        return parent(r) || (d && parent(d))
      }))
      if (parents.size === 1) id = [...parents][0]
    }
    if (id && districts.some(d => d.id === id)) known.set(s.id, id)
  }
  const series = new Map(list.map(s => [s.id, s]))
  const groups = new Map<string, Group>()
  for (const s of list) {
    const local = ['district','revenue_division','taluk','village'].includes(s.hierarchy_level)
    let id = known.get(s.id)
    let cursor: LadderSeriesSettings | undefined = s
    const seen = new Set<number>()
    while (local && !id && cursor?.next_series && !seen.has(cursor.id)) {
      seen.add(cursor.id)
      cursor = series.get(cursor.next_series)
      if (cursor) id = known.get(cursor.id)
    }
    const key = local ? (id ? String(id) : 'unassigned') : 'regional'
    const name = districts.find(d => d.id === id)?.name || (id && structure?.district?.id === id ? structure.district.name : undefined)
    if (!groups.has(key)) groups.set(key, {key, name: name || (local ? 'District not assigned' : 'State and zone tournaments'), rows: []})
    groups.get(key)!.rows.push(s)
  }
  return [...groups.values()].sort((a,b) => a.name.localeCompare(b.name))
}
