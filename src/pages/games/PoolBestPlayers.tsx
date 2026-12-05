import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { getBestPlayers, type BestPlayer } from '../../api/cricketLadder'

// Small "Best Players" strip under one points table: best batsman, bowler and all-rounder of THAT table's
// completed matches (ball-by-ball scorecards, computed by Django on every load).

const CARDS: Array<{ key: 'best_batsman' | 'best_bowler' | 'best_all_rounder'; title: string; icon: string; stats: (p: BestPlayer) => string }> = [
  { key: 'best_batsman', title: 'Best Batsman', icon: '🏏', stats: p => `${p.runs} runs · SR ${p.strike_rate.toFixed(0)} · HS ${p.highest}${p.highest_not_out ? '*' : ''}` },
  { key: 'best_bowler', title: 'Best Bowler', icon: '🎯', stats: p => `${p.wickets} wkts · econ ${p.economy?.toFixed(1) ?? '-'} · best ${p.best_bowling ?? '-'}` },
  { key: 'best_all_rounder', title: 'Best All-Rounder', icon: '⚡', stats: p => `${p.runs} runs · ${p.wickets} wkts · ${p.matches} matches` },
]

export const PoolBestPlayers: React.FC<{ seriesId: number; pool: number; onOpenTeam?: (teamId: number) => void }> = ({ seriesId, pool, onOpenTeam }) => {
  const q = useQuery({ queryKey: ['ladder', seriesId, 'best-players', 'pool', pool], queryFn: () => getBestPlayers(seriesId, 'all', 1, pool) })
  const data = q.data
  if (!data || data.matches_counted === 0) return null
  return (
    <div className="mt-2">
      <p className="text-[11px] font-bold tracking-wide text-gray-500">BEST PLAYERS · {data.matches_counted} completed matches</p>
      <div className="mt-1 grid gap-2 sm:grid-cols-3">
        {CARDS.map(c => {
          const p = data.categories[c.key].players[0]
          return (
            <div key={c.key} className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
              <div className="text-[11px] font-bold tracking-wide text-gray-500">{c.icon} {c.title.toUpperCase()}</div>
              {p ? (
                <>
                  <div className="text-sm font-semibold text-gray-800">{p.name}</div>
                  <button className="text-xs text-blue-600 underline" onClick={() => p.team_id && onOpenTeam?.(p.team_id)}>{p.team_name}</button>
                  <div className="text-xs font-semibold text-blue-700">{c.stats(p)}</div>
                </>
              ) : <div className="text-xs text-gray-400">Not enough matches yet</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
