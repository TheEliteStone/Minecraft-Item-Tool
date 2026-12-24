import { useEffect, useMemo, useState } from 'react'
import type { ItemRecord, LookupMode } from '@shared/types'

const cache = new Map<string, string | null>()

export function ItemIcon(props: {
  id: string
  item?: ItemRecord
  count?: number
  alternatives?: string[]
  notes?: string[]
  onHover: (item: ItemRecord | null) => void
  onLookup: (id: string, mode: LookupMode) => void
  onBookmark?: (id: string) => void
}) {
  const choices = useMemo(() => {
    const ids = [props.id, ...(props.alternatives ?? [])].filter(Boolean)
    return [...new Set(ids)]
  }, [props.id, props.alternatives])
  const [cycle, setCycle] = useState(0)
  const id = choices[cycle % choices.length] ?? props.id
  const [src, setSrc] = useState<string | null>(cache.get(id) ?? null)

  useEffect(() => {
    if (choices.length < 2) return
    const timer = setInterval(() => setCycle((value) => value + 1), 1000)
    return () => clearInterval(timer)
  }, [choices.length])

  useEffect(() => {
    let live = true
    if (cache.has(id)) {
      setSrc(cache.get(id) ?? null)
      return
    }
    window.packjei.getIcon(id).then((value) => {
      cache.set(id, value)
      if (live) setSrc(value)
    })
    return () => {
      live = false
    }
  }, [id])

  async function hover() {
    const item = props.item && props.item.id === id ? props.item : await window.packjei.getItem(id)
    if (!item) {
      props.onHover(null)
      return
    }
    const notes = props.notes?.filter(Boolean) ?? []
    props.onHover(notes.length ? { ...item, tooltip: [...notes, ...item.tooltip] } : item)
  }

  return (
    <button
      className="slot"
      onMouseEnter={hover}
      onMouseLeave={() => props.onHover(null)}
      onClick={() => props.onLookup(id, 'recipes')}
      onContextMenu={(event) => {
        event.preventDefault()
        props.onLookup(id, 'uses')
      }}
      onMouseDown={(event) => {
        if (event.button === 1 && props.onBookmark) {
          event.preventDefault()
          props.onBookmark(id)
        }
      }}
    >
      {src ? <img src={src} alt="" /> : <span className="slot-fallback">{id.split(':').pop()?.slice(0, 2)}</span>}
      {props.count && props.count > 1 ? <em>{props.count}</em> : null}
    </button>
  )
}
