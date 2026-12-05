import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getTournamentStructure, type StructureSeries } from '../../api/cricketLadder'

// District -> Revenue Divisions -> Taluks -> Villages, and the Village -> Taluk -> Revenue Division -> District
// qualification flow (Top 4 at every level) with the live state of each tournament, straight from Django.

const LEVEL_BG: Record<string, string> = { village: 'bg-amber-50', taluk: 'bg-green-50', revenue_division: 'bg-blue-50', district: 'bg-purple-50' }

const Pill: React.FC<{ s: StructureSeries | null; label: string; onOpen: (id: number) => void }> = ({ s, label, onOpen }) => {
  if (!s) return <div className="min-w-[210px] flex-1 text-xs text-gray-400">{label}: not created</div>
  const tone = s.closed ? 'bg-green-100 text-green-800' : s.status === 'running' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-600'
  return (
    <div className="min-w-[210px] flex-1">
      <button onClick={() => onOpen(s.id)} className={`rounded-full px-2.5 py-0.5 text-xs font-medium hover:underline ${tone}`}>
        {label} · {s.teams} teams · {s.matches_played}/{s.matches_total} matches · {s.closed ? (s.level === 'district' ? 'Champion crowned' : 'Closed') : s.status_display}
      </button>
      {s.closed && s.qualified.length > 0 && (
        <div className="mt-0.5 text-xs text-green-700">{s.level === 'district' ? '🏆 ' : '➜ '}{s.qualified.map(q => `${q.rank}. ${q.team_name}`).join(' · ')}</div>
      )}
    </div>
  )
}

export const TournamentStructureCard: React.FC<{ eventId: number; onOpen: (seriesId: number) => void }> = ({ eventId, onOpen }) => {
  const [open, setOpen] = useState(true)
  const q = useQuery({ queryKey: ['ladder', 'structure', eventId], queryFn: () => getTournamentStructure(eventId), refetchInterval: 30000 })
  const data = q.data
  if (!data || !data.district) return null
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-gray-800">{data.district.name} District - structure &amp; qualification flow</h3>
        <button className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs" onClick={() => setOpen(o => !o)}>{open ? 'Hide' : 'Show'}</button>
      </div>
      <p className="text-xs text-gray-500">
        {data.totals.revenue_divisions} revenue divisions · {data.totals.taluks} taluks · {data.totals.villages} villages. Teams play only in their own village's taluk and revenue division; the Top {data.top_n} of every level qualify.
      </p>
      {open && (
        <>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {data.flow.map((f, i) => (
              <React.Fragment key={f.level}>
                <div className={`rounded-xl px-3 py-2.5 ${LEVEL_BG[f.level]}`}>
                  <div className="flex items-center gap-2 text-sm font-semibold text-gray-800"><span className="grid h-6 w-6 place-items-center rounded-full bg-blue-600 text-xs text-white">{i + 1}</span>{f.label}</div>
                  <div className="mt-1 text-xs text-gray-600">{f.rule}</div>
                  <div className="mt-1 text-xs font-semibold text-blue-700">{i < data.flow.length - 1 ? '⬆ ' : '🏆 '}{f.qualifies}</div>
                </div>
              </React.Fragment>
            ))}
          </div>
          {data.divisions.map(d => (
            <div key={d.id} className="mt-3 rounded-lg border border-blue-200 bg-blue-50/40 p-3">
              <div className="font-semibold text-gray-800">{d.name} Revenue Division <span className="text-xs font-normal text-gray-500">({d.taluk_count} taluks · {d.villages} villages)</span></div>
              {d.taluks.map(t => (
                <div key={t.id} className="flex flex-wrap items-start gap-2 border-t border-gray-200 py-2">
                  <div className="w-full sm:w-36"><div className="text-sm font-medium text-gray-800">{t.name} Taluk</div><div className="text-xs text-gray-500">{t.villages} villages</div></div>
                  <Pill s={t.village_level} label="Village Level" onOpen={onOpen} />
                  <Pill s={t.taluk_level} label="Taluk Level" onOpen={onOpen} />
                </div>
              ))}
              <div className="flex flex-wrap items-start gap-2 border-t border-blue-200 pt-2">
                <div className="w-full sm:w-36 text-sm font-medium text-gray-800">Division final</div>
                <Pill s={d.level} label="Revenue Division Level" onOpen={onOpen} />
              </div>
            </div>
          ))}
          <div className="mt-3 rounded-lg border border-purple-200 bg-purple-50/40 p-3">
            <div className="flex flex-wrap items-start gap-2">
              <div className="w-full sm:w-36 text-sm font-semibold text-gray-800">{data.district.name} District</div>
              <Pill s={data.district_level} label="District Level" onOpen={onOpen} />
            </div>
            {data.champion && <div className="mt-1 text-sm font-semibold text-yellow-700">🏆 District Champion: {data.champion.team_name}</div>}
          </div>
        </>
      )}
    </div>
  )
}
