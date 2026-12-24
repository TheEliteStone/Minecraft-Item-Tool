import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { clampLayout, type LayoutState } from '@shared/settings'

export function SplitWorkspace(props: {
  layout: LayoutState
  onLayout: (layout: LayoutState) => void
  bookmarks: ReactNode
  recipes: ReactNode
  items: ReactNode
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const layoutRef = useRef(props.layout)
  const savedLayoutRef = useRef(props.layout)
  const dragRef = useRef<{ side: 'bookmark' | 'items'; startX: number; start: LayoutState } | null>(null)
  const [dragging, setDragging] = useState<'bookmark' | 'items' | null>(null)
  const [layout, setLayout] = useState(props.layout)

  function applyLayout(next: LayoutState) {
    layoutRef.current = next
    setLayout(next)
  }

  useEffect(() => {
    savedLayoutRef.current = props.layout
    const width = rootRef.current?.clientWidth ?? window.innerWidth
    applyLayout(clampLayout(width, props.layout))
  }, [props.layout])

  useEffect(() => {
    const node = rootRef.current
    if (!node) return
    const observer = new ResizeObserver(() => {
      applyLayout(clampLayout(node.clientWidth, savedLayoutRef.current))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  function startDrag(side: 'bookmark' | 'items', event: PointerEvent<HTMLDivElement>) {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { side, startX: event.clientX, start: layoutRef.current }
    setDragging(side)
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    const width = rootRef.current?.clientWidth
    if (!drag || !width) return
    const delta = event.clientX - drag.startX
    const next =
      drag.side === 'bookmark'
        ? { ...drag.start, bookmarkWidth: drag.start.bookmarkWidth + delta }
        : { ...drag.start, itemPanelWidth: drag.start.itemPanelWidth - delta }
    applyLayout(clampLayout(width, next))
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return
    dragRef.current = null
    setDragging(null)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    savedLayoutRef.current = layoutRef.current
    props.onLayout(layoutRef.current)
  }

  return (
    <div
      ref={rootRef}
      className="workspace"
      style={{
        gridTemplateColumns: `${layout.bookmarkWidth}px 8px minmax(280px, 1fr) 8px ${layout.itemPanelWidth}px`
      }}
    >
      {props.bookmarks}
      <div
        className={`splitter ${dragging === 'bookmark' ? 'dragging' : ''}`}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize bookmarks and recipes"
        onPointerDown={(event) => startDrag('bookmark', event)}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
      {props.recipes}
      <div
        className={`splitter ${dragging === 'items' ? 'dragging' : ''}`}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize recipes and items"
        onPointerDown={(event) => startDrag('items', event)}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
      {props.items}
    </div>
  )
}
