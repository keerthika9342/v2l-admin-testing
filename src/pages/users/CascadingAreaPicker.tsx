import React, { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { geoApi } from '../../api/geo'
import { SearchableGeoSelect } from './SearchableGeoSelect'

type Place = { id: number; name: string; country?: number; state?: number; district?: number; revenue_division?: number; taluk?: number; village?: number; pin_code?: string; is_active?: boolean }
const unpack = (data: any): Place[] => Array.isArray(data) ? data : (data?.results ?? [])
const opts = (data: Place[]) => data.filter(x => x.is_active !== false).slice().sort((a,b)=>a.name.localeCompare(b.name)).map(x => ({ value: x.id, label: x.name }))

/** Existing Area remains the persisted value. User's Village is inferred from Area.village mapping. */
export const CascadingAreaPicker: React.FC<{ value: string | number; onChange: (areaId: string) => void; error?: string }> = ({ value, onChange, error }) => {
  const { data: countries = [] } = useQuery({ queryKey: ['geo-countries'], queryFn: () => geoApi.getAllCountries().then(r => unpack(r.data)) })
  const { data: states = [] } = useQuery({ queryKey: ['geo-states'], queryFn: () => geoApi.getAllStates().then(r => unpack(r.data)) })
  const { data: selectedArea = null } = useQuery({ queryKey: ['geo-area-selected',value], queryFn: () => geoApi.getAreaById(Number(value)).then(r => r.data as Place), enabled: !!value && !String(value).startsWith('new:') })
  const india = countries.find(x => x.name.toLowerCase() === 'india')
  const tamilNadu = states.find(x => x.name.toLowerCase() === 'tamil nadu' && x.country === india?.id)
  const { data: areaDistrict = null } = useQuery({ queryKey: ['geo-selected-district', selectedArea?.district], queryFn: () => geoApi.getDistrictById(Number(selectedArea!.district)).then(r => r.data as Place), enabled: !!selectedArea?.district })
  const selectedState = states.find(x => x.id === areaDistrict?.state)
  const [countryOverride,setCountry] = useState<string | null>(null)
  const [stateOverride,setState] = useState<string | null>(null)
  const [districtOverride,setDistrict] = useState<string | null>(null)
  const [divisionOverride,setDivision] = useState<string | null>(null)
  const [talukOverride,setTaluk] = useState<string | null>(null)
  const [villageOverride,setVillage] = useState<string | null>(null)
  const countryId = countryOverride ?? String(selectedState?.country ?? india?.id ?? '')
  const stateId = stateOverride ?? String(selectedState?.id ?? (countryId === String(india?.id) ? tamilNadu?.id ?? '' : ''))
  const { data: districts = [], isError: districtsError } = useQuery({ queryKey: ['beneficiary-districts', stateId], queryFn: () => geoApi.getAllDistricts(Number(stateId)).then(r => unpack(r.data)), enabled: !!stateId })
  const selectedDistrict = districts.find(x => x.id === selectedArea?.district)
  const districtId = districtOverride ?? String(selectedDistrict?.id ?? '')
  const divisionsQuery = useQuery({queryKey:['geo-divisions',districtId],queryFn:()=>geoApi.getAllRevenueDivisions(Number(districtId)).then(r=>unpack(r.data)),enabled:!!districtId})
  const divisions = (divisionsQuery.data ?? []).filter(d => String(d.district) === districtId)
  const [allTaluks, setAllTaluks] = useState<Place[]>([])
  const [allVillages,setAllVillages] = useState<Place[]>([])
  // On editing, recover the hierarchy via the available district's division/taluk lists.
  useEffect(()=>{ if (!selectedArea?.village || !districtId) return; let alive=true; Promise.all(divisions.map(d=>geoApi.getAllTaluks(d.id).then(r=>unpack(r.data)))).then(groups=>{ if(alive) setAllTaluks(groups.flat()) }).catch(()=>{}); return ()=>{alive=false} },[selectedArea?.village,districtId,divisions])
  useEffect(()=>{ if (!selectedArea?.village || !allTaluks.length) return; let alive=true; Promise.all(allTaluks.map(t=>geoApi.getAllVillages(t.id).then(r=>unpack(r.data)))).then(groups=>{if(alive) setAllVillages(groups.flat())}).catch(()=>{});return ()=>{alive=false} },[selectedArea?.village,allTaluks])
  const originalVillage = allVillages.find(v=>v.id === selectedArea?.village)
  const originalTaluk = allTaluks.find(t=>t.id === originalVillage?.taluk)
  const divisionId = divisionOverride ?? String(originalTaluk?.revenue_division ?? '')
  const talukId = talukOverride ?? String(originalTaluk?.id ?? '')
  const villageId = villageOverride ?? String(originalVillage?.id ?? '')
  const taluksQuery = useQuery({queryKey:['geo-taluks',divisionId],queryFn:()=>geoApi.getAllTaluks(Number(divisionId)).then(r=>unpack(r.data)),enabled:!!divisionId})
  const villagesQuery = useQuery({queryKey:['geo-villages',talukId],queryFn:()=>geoApi.getAllVillages(Number(talukId)).then(r=>unpack(r.data)),enabled:!!talukId})
  const areasQuery = useQuery({queryKey:['geo-areas-by-village',villageId],queryFn:()=>geoApi.getAllAreasByVillage(Number(villageId)).then(r=>unpack(r.data)),enabled:!!villageId})
  const clear = () => onChange('')
  const busy = divisionsQuery.isLoading || taluksQuery.isLoading || villagesQuery.isLoading || areasQuery.isLoading
  const availableStates = states.filter(s=>String(s.country)===countryId)
  const availableDistricts = districts.filter(d=>String(d.state)===stateId)
  const availableAreas = (areasQuery.data ?? []).filter(a => String(a.village) === villageId && String(a.district) === districtId)
  const pendingArea = String(value ?? '').startsWith('new:') ? String(value).split(':') : null
  const typedAreaName = pendingArea && pendingArea[1] === villageId ? decodeURIComponent(pendingArea.slice(2).join(':')) : ''
  return <div className="col-span-2 space-y-3">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <SearchableGeoSelect label="Country *" value={countryId} placeholder="Select Country" options={opts(countries)} onChange={id=>{setCountry(id);setState('');setDistrict('');setDivision('');setTaluk('');setVillage('');clear()}} />
      <SearchableGeoSelect label="State *" value={stateId} placeholder="Select State" disabled={!countryId} options={opts(availableStates)} onChange={id=>{setState(id);setDistrict('');setDivision('');setTaluk('');setVillage('');clear()}} />
      <SearchableGeoSelect label="District *" value={districtId} placeholder="Select District" disabled={!stateId} options={opts(availableDistricts)} onChange={id=>{setDistrict(id);setDivision('');setTaluk('');setVillage('');clear()}} />
      <SearchableGeoSelect label="Revenue Division *" value={divisionId} placeholder="Select Revenue Division" disabled={!districtId} options={opts(divisions)} onChange={id=>{setDivision(id);setTaluk('');setVillage('');clear()}} />
      <SearchableGeoSelect label="Taluk *" value={talukId} placeholder="Select Taluk" disabled={!divisionId} options={opts((taluksQuery.data ?? []).filter(t => String(t.revenue_division) === divisionId))} onChange={id=>{setTaluk(id);setVillage('');clear()}} />
      <SearchableGeoSelect label="Village *" value={villageId} placeholder="Select Village" disabled={!talukId} options={opts((villagesQuery.data ?? []).filter(v => String(v.taluk) === talukId))} onChange={id=>{setVillage(id);clear()}} />
      <div className="relative flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-700">Area *</label>
        <input type="text" list={`beneficiary-areas-${villageId}`} aria-label="Area *"
          className={`border rounded-lg px-3 py-2 text-sm outline-none bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent ${error ? 'border-red-400' : 'border-gray-300'} disabled:bg-gray-100 disabled:cursor-not-allowed`}
          placeholder="Enter or select Area / Street" disabled={!villageId}
          value={pendingArea ? typedAreaName : (availableAreas.find(a => String(a.id) === String(value))?.name ?? '')}
          onChange={e => {
            const text = e.target.value
            const match = availableAreas.find(a => a.is_active !== false && a.name.toLocaleLowerCase() === text.trim().toLocaleLowerCase())
            onChange(match ? String(match.id) : text.trim() ? `new:${villageId}:${encodeURIComponent(text)}` : '')
          }} />
        <datalist id={`beneficiary-areas-${villageId}`}>
          {availableAreas.filter(a => a.is_active !== false).map(a => <option key={a.id} value={a.name} />)}
        </datalist>
        {error && <span className="text-xs text-red-500">{error}</span>}
      </div>
    </div>
    {busy && <p className="text-xs text-gray-500">Loading locations...</p>}
    {(districtsError||divisionsQuery.isError||taluksQuery.isError||villagesQuery.isError||areasQuery.isError)&&<p className="text-xs text-red-600">Location API failed. Check backend migration and server.</p>}
    {talukId && !busy && !(villagesQuery.data ?? []).length && <p className="text-xs text-amber-700">This taluk has no imported villages. Import verified official village records for this district in Geography.</p>}
  </div>
}
