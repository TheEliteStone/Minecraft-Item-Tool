import { useEffect, useMemo, useRef, useState } from 'react'
import {
  defaultSettings,
  gridMetrics,
  type AppSettings,
  type SettingsView
} from '@shared/settings'
import type {
  ItemRecord,
  LookupMode,
  PackInstance,
  PackStatus,
  RecipeQueryResult,
  SearchResult
} from '@shared/types'
import { ItemIcon } from './ItemIcon'
import { RecipePanel } from './RecipePanel'
import { SettingsModal } from './SettingsModal'
import { SplitWorkspace } from './SplitWorkspace'

const FALLBACK_PAGE_SIZE = 72

export default function App() {
  const [instances, setInstances] = useState<PackInstance[]>([])
  const [packFilter, setPackFilter] = useState('')
  const [status, setStatus] = useState<PackStatus | null>(null)
  const [progress, setProgress] = useState('')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(FALLBACK_PAGE_SIZE)
  const [results, setResults] = useState<SearchResult>({ items: [], total: 0, page: 0, pageSize: FALLBACK_PAGE_SIZE })
  const [hover, setHover] = useState<ItemRecord | null>(null)
  const [pointer, setPointer] = useState({ x: 0, y: 0 })
  const [lookup, setLookup] = useState<RecipeQueryResult | null>(null)
  const [history, setHistory] = useState<Array<{ id: string; mode: LookupMode }>>([])
  const [historyIndex, setHistoryIndex] = useState(-1)
  const [bookmarks, setBookmarks] = useState<string[]>([])
  const [captureMessage, setCaptureMessage] = useState('')
  const [settingsView, setSettingsView] = useState<SettingsView | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [itemColumns, setItemColumns] = useState(9)
  const itemGridRef = useRef<HTMLDivElement>(null)

  const settings = settingsView?.settings ?? defaultSettings()

  useEffect(() => {
    window.packjei.getSettings().then(setSettingsView)
    window.packjei.listInstances().then(setInstances)
    window.packjei.getStatus().then((current) => {
      if (current) setStatus(current)
    })
    return window.packjei.onProgress((event) => {
      setProgress(`${event.message} (${event.current}/${event.total || 1})`)
    })
  }, [])

  useEffect(() => {
    document.documentElement.style.setProperty('--icon-size', `${settings.iconSize}px`)
    document.documentElement.style.setProperty('--item-cols', String(itemColumns))
  }, [settings.iconSize, itemColumns])

  useEffect(() => {
    const node = itemGridRef.current
    if (!node || !status) return
    const update = () => {
      const metrics = gridMetrics(node.clientWidth, node.clientHeight, settings.iconSize)
      setItemColumns(metrics.columns)
      const nextSize = settings.autoFitItems ? metrics.pageSize : settings.itemsPerPage
      setPageSize((current) => (current === nextSize ? current : nextSize))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [status, settings.iconSize, settings.autoFitItems, settings.itemsPerPage, settings.layout.itemPanelWidth])

  useEffect(() => {
    setPage((current) => {
      const maxPage = Math.max(0, Math.ceil(results.total / Math.max(1, pageSize)) - 1)
      return Math.min(current, maxPage)
    })
  }, [pageSize, results.total])

  useEffect(() => {
    if (!status) return
    window.packjei.searchItems(query, page, pageSize).then(setResults)
  }, [status, query, page, pageSize])

  useEffect(() => {
    if (!status) return
    document.getElementById('item-search')?.focus()
  }, [status])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = document.activeElement?.tagName === 'INPUT'
      if (event.key === '/' && status && !typing && !settingsOpen) {
        event.preventDefault()
        document.getElementById('item-search')?.focus()
      }
      if (event.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false)
        else if (lookup) setLookup(null)
        else if (document.activeElement?.id === 'item-search') (document.activeElement as HTMLInputElement).blur()
      }
      if (settingsOpen || !hover) return
      if (event.key === 'r' || event.key === 'R') openLookup(hover.id, 'recipes')
      if (event.key === 'u' || event.key === 'U') openLookup(hover.id, 'uses')
    }
    const onMove = (event: MouseEvent) => setPointer({ x: event.clientX, y: event.clientY })
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousemove', onMove)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousemove', onMove)
    }
  })

  useEffect(() => {
    if (!status) return
    const timer = setInterval(async () => {
      const capture = await window.packjei.getCaptureStatus()
      if (capture.dumpPath && capture.message === 'Live dump found' && status.mode !== 'complete') {
        setCaptureMessage('Dump finished. Reloading pack...')
        const next = await window.packjei.openInstance(status.instance.id, true)
        setStatus(next)
        setCaptureMessage('')
      } else if (capture.message) {
        setCaptureMessage(capture.message)
      }
    }, 4000)
    return () => clearInterval(timer)
  }, [status])

  const pageCount = Math.max(1, Math.ceil(results.total / Math.max(1, pageSize)))
  const visiblePacks = useMemo(() => {
    const needle = packFilter.trim().toLowerCase()
    if (!needle) return instances
    return instances.filter((instance) =>
      `${instance.name} ${instance.minecraftVersion} ${instance.loader} ${instance.launcher}`.toLowerCase().includes(needle)
    )
  }, [instances, packFilter])

  async function refreshInstances() {
    setInstances(await window.packjei.listInstances())
  }

  async function applySettings(patch: Partial<AppSettings>) {
    const next = await window.packjei.saveSettings(patch)
    setSettingsView(next)
    if (patch.curseforgeInstances !== undefined || patch.prismInstances !== undefined) {
      await refreshInstances()
    }
  }

  async function resetLayout() {
    const next = await window.packjei.resetLayout()
    setSettingsView(next)
  }

  async function openPack(id: string) {
    setBusy(true)
    setProgress('Opening pack...')
    try {
      const next = await window.packjei.openInstance(id)
      setStatus(next)
      setQuery('')
      setPage(0)
      setLookup(null)
      setHistory([])
      setHistoryIndex(-1)
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  async function openLookup(id: string, mode: LookupMode, category: string | null = null, recipePage = 0) {
    const result = await window.packjei.getRecipes(id, mode, category, recipePage)
    if (!result) return
    setLookup(result)
    setHistory((prev) => {
      const next = prev.slice(0, historyIndex + 1)
      next.push({ id, mode })
      return next
    })
    setHistoryIndex((value) => value + 1)
  }

  async function stepHistory(delta: number) {
    const nextIndex = historyIndex + delta
    const entry = history[nextIndex]
    if (!entry) return
    const result = await window.packjei.getRecipes(entry.id, entry.mode, null, 0)
    if (!result) return
    setLookup(result)
    setHistoryIndex(nextIndex)
  }

  const settingsButton = (
    <button className="ghost icon-button" onClick={() => setSettingsOpen(true)} title="Settings" aria-label="Settings">
      <GearIcon />
    </button>
  )

  const settingsModal =
    settingsOpen && settingsView ? (
      <SettingsModal
        view={settingsView}
        onClose={() => setSettingsOpen(false)}
        onChange={applySettings}
        onResetLayout={resetLayout}
      />
    ) : null

  if (!status) {
    return (
      <div className="picker">
        <div className="picker-shell">
          <header className="picker-hero">
            <div>
              <div className="brand-mark">Pack Item Viewer</div>
              <h1>Browse any installed modpack</h1>
              <p>Open a pack, search the item grid, then click an item to inspect recipes and uses.</p>
            </div>
            <div className="picker-tools">
              <input
                className="search wide"
                value={packFilter}
                placeholder="Filter packs"
                onChange={(event) => setPackFilter(event.target.value)}
              />
              {settingsButton}
            </div>
          </header>
          <div className="instance-list">
            {visiblePacks.length === 0 ? <p className="muted empty-packs">No packs match that filter.</p> : null}
            {visiblePacks.map((instance) => (
              <button key={instance.id} className="instance-card" onClick={() => openPack(instance.id)} disabled={busy}>
                <div className="instance-top">
                  <strong>{instance.name}</strong>
                  <span className={`pill ${instance.hasDump ? 'ok' : 'warn'}`}>
                    {instance.hasDump ? 'Live dump ready' : 'File index'}
                  </span>
                </div>
                <div className="instance-meta">
                  <span>{instance.minecraftVersion}</span>
                  <span>{instance.loader}</span>
                  <span>{instance.modCount} mods</span>
                  <span>{instance.launcher}</span>
                </div>
              </button>
            ))}
          </div>
          {busy && (
            <div className="loading-card">
              <div className="spinner" />
              <div>
                <strong>Indexing pack</strong>
                <p>{progress || 'Reading mods, recipes, and item data...'}</p>
              </div>
            </div>
          )}
        </div>
        {settingsModal}
      </div>
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <div className="brand-mark">Pack Item Viewer</div>
          <div>
            <strong>{status.instance.name}</strong>
            <span>
              {status.instance.minecraftVersion} · {status.instance.loader}
            </span>
          </div>
        </div>
        <div className="topbar-actions">
          <button className="ghost" onClick={() => setStatus(null)}>
            Packs
          </button>
          <button className="ghost" onClick={() => stepHistory(-1)} disabled={historyIndex <= 0}>
            Back
          </button>
          <button className="ghost" onClick={() => stepHistory(1)} disabled={historyIndex >= history.length - 1}>
            Next
          </button>
          <button
            className="primary"
            onClick={async () => {
              const capture = await window.packjei.startCapture()
              setCaptureMessage(capture.message)
            }}
          >
            Capture live data
          </button>
          {settingsButton}
        </div>
        <div className="topbar-stats">
          <span className={`pill ${status.mode === 'complete' ? 'ok' : 'warn'}`}>
            {status.mode === 'complete' ? 'Complete dump' : 'Partial files'}
          </span>
          <span>
            {status.itemCount.toLocaleString()} items · {status.recipeCount.toLocaleString()} recipes
          </span>
        </div>
      </header>

      <SplitWorkspace
        layout={settings.layout}
        onLayout={(layout) => applySettings({ layout })}
        bookmarks={
          <aside className="bookmarks">
            <div className="panel-head">
              <strong>Bookmarks</strong>
              <span>Middle-click</span>
            </div>
            <div className="bookmark-grid">
              {bookmarks.length === 0 ? <p className="muted">No bookmarks yet.</p> : null}
              {bookmarks.map((id) => (
                <ItemIcon key={id} id={id} onHover={setHover} onLookup={openLookup} />
              ))}
            </div>
          </aside>
        }
        recipes={
          <main className="recipe-area">
            {(status.message || captureMessage) && (
              <div className="banner">{captureMessage || status.message}</div>
            )}
            {lookup ? (
              <RecipePanel
                lookup={lookup}
                onCategory={(category) => openLookup(lookup.item.id, lookup.mode, category, 0)}
                onPage={(recipePage) => openLookup(lookup.item.id, lookup.mode, lookup.category, recipePage)}
                onLookup={openLookup}
                onHover={setHover}
              />
            ) : (
              <div className="empty-recipe">
                <h2>Select an item</h2>
                <p>Left-click or press R to see recipes. Right-click or press U to see uses.</p>
                <div className="hint-row">
                  <span>@mod</span>
                  <span>#tooltip</span>
                  <span>$tag</span>
                  <span>&id</span>
                  <span>/ search</span>
                </div>
              </div>
            )}
          </main>
        }
        items={
          <section
            className="item-panel"
            onWheel={(event) => {
              if (event.deltaY > 0) setPage((value) => Math.min(pageCount - 1, value + 1))
              if (event.deltaY < 0) setPage((value) => Math.max(0, value - 1))
            }}
          >
            <div className="panel-head">
              <strong>Items</strong>
              <span>
                {results.total.toLocaleString()} shown
              </span>
            </div>
            <input
              id="item-search"
              className="search"
              value={query}
              placeholder="Search items, @mod, #tooltip, $tag, &id"
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(0)
              }}
            />
            <div className="item-grid" ref={itemGridRef}>
              {results.items.map((item) => (
                <ItemIcon
                  key={item.id}
                  id={item.id}
                  item={item}
                  onHover={setHover}
                  onLookup={openLookup}
                  onBookmark={(id) => setBookmarks((prev) => (prev.includes(id) ? prev : [...prev, id].slice(-24)))}
                />
              ))}
            </div>
            <div className="pager">
              <button className="ghost" onClick={() => setPage((value) => Math.max(0, value - 1))} disabled={page <= 0}>
                Prev
              </button>
              <span>
                {page + 1} / {pageCount}
              </span>
              <button
                className="ghost"
                onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
                disabled={page >= pageCount - 1}
              >
                Next
              </button>
            </div>
          </section>
        }
      />

      <footer className="shortcut-bar">
        <span>Left click / R recipes</span>
        <span>Right click / U uses</span>
        <span>Middle click bookmark</span>
        <span>/ search</span>
        <span>Esc close</span>
      </footer>

      {hover && !settingsOpen && (
        <div className="tooltip" style={{ left: pointer.x + 16, top: pointer.y + 16 }}>
          <div className="tooltip-name">{hover.name}</div>
          {hover.tooltip.slice(0, 10).map((line) => (
            <div key={line} className="tooltip-line">
              {line}
            </div>
          ))}
          <div className="tooltip-mod">{hover.mod}</div>
        </div>
      )}
      {settingsModal}
    </div>
  )
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.63-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.13.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.7 8.48a.5.5 0 0 0 .12.64L4.85 10.7c-.04.31-.06.63-.06.94s.02.63.06.94L2.82 14.16a.5.5 0 0 0-.12.64l1.92 3.32c.13.23.4.32.64.22l2.39-.96c.5.39 1.04.7 1.63.94l.36 2.54c.05.24.26.42.5.42h3.8c.24 0 .45-.18.5-.42l.36-2.54c.59-.24 1.13-.55 1.63-.94l2.39.96c.24.1.51 0 .64-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
      />
    </svg>
  )
}
