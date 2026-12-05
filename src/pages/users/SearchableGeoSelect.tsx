import React, { useEffect, useRef, useState } from 'react'

type Option = { value: string | number; label: string }
type Props = { label: string; value: string; options: Option[]; placeholder: string; disabled?: boolean; error?: string; onChange: (value: string) => void }

/** Location-only searchable select; existing application Select remains unchanged. */
export const SearchableGeoSelect: React.FC<Props> = ({ label, value, options, placeholder, disabled, error, onChange }) => {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [active, setActive] = useState(0)
  const container = useRef<HTMLDivElement>(null)
  const chosen = options.find(o => String(o.value) === String(value))
  const filtered = options.filter(o => o.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  useEffect(() => { if (!open) { setSearch(''); setActive(0) } }, [open])
  useEffect(() => {
    const listener = (event: MouseEvent) => { if (!container.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', listener)
    return () => document.removeEventListener('mousedown', listener)
  }, [])
  const pick = (option: Option) => { onChange(String(option.value)); setOpen(false) }
  return <div ref={container} className="relative flex flex-col gap-1">
    <label className="text-sm font-medium text-gray-700">{label}</label>
    <input type="text" role="combobox" aria-label={label} aria-expanded={open} aria-autocomplete="list"
      className={`border rounded-lg px-3 py-2 text-sm outline-none bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent ${error ? 'border-red-400' : 'border-gray-300'} disabled:bg-gray-100 disabled:cursor-not-allowed`}
      disabled={disabled} value={open ? search : (chosen?.label ?? '')} placeholder={placeholder}
      onFocus={() => { setOpen(true); setSearch(''); setActive(0) }}
      onChange={e => { setSearch(e.target.value); setOpen(true); setActive(0) }}
      onKeyDown={e => {
        if (e.key === 'Escape') setOpen(false)
        if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(i => Math.min(i + 1, filtered.length - 1)) }
        if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)) }
        if (e.key === 'Enter' && open && filtered[active]) { e.preventDefault(); pick(filtered[active]) }
      }}/>
    {open && !disabled && <div role="listbox" className="absolute z-50 top-full mt-1 w-full max-h-52 overflow-y-auto rounded-lg border border-gray-300 bg-white shadow-lg">
      {filtered.length ? filtered.map((o, i) => <button type="button" role="option" aria-selected={String(o.value) === value}
        key={o.value} onMouseDown={e => e.preventDefault()} onClick={() => pick(o)}
        className={`block w-full text-left px-3 py-2 text-sm hover:bg-blue-50 ${i === active ? 'bg-blue-50' : ''}`}>{o.label}</button>) :
        <div className="px-3 py-2 text-sm text-gray-500">No matching locations</div>}
    </div>}
    {error && <span className="text-xs text-red-500">{error}</span>}
  </div>
}
