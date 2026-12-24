import { useEffect, useState } from 'react'
import {
  ICON_SIZE,
  ITEMS_PER_PAGE,
  clampIconSize,
  clampItemsPerPage,
  iconSizePreset,
  type AppSettings,
  type SettingsView
} from '@shared/settings'

export function SettingsModal(props: {
  view: SettingsView
  onClose: () => void
  onChange: (patch: Partial<AppSettings>) => Promise<void>
  onResetLayout: () => Promise<void>
}) {
  const settings = props.view.settings
  const defaults = props.view.defaults
  const [curseforge, setCurseforge] = useState(settings.curseforgeInstances ?? defaults.curseforgeInstances)
  const [prism, setPrism] = useState(settings.prismInstances ?? defaults.prismInstances)
  const preset = iconSizePreset(settings.iconSize)

  useEffect(() => {
    setCurseforge(settings.curseforgeInstances ?? defaults.curseforgeInstances)
    setPrism(settings.prismInstances ?? defaults.prismInstances)
  }, [settings.curseforgeInstances, settings.prismInstances, defaults.curseforgeInstances, defaults.prismInstances])

  async function commitPath(kind: 'curseforgeInstances' | 'prismInstances', value: string, fallback: string) {
    const trimmed = value.trim()
    await props.onChange({ [kind]: !trimmed || trimmed === fallback ? null : trimmed })
  }

  return (
    <div className="settings-overlay" onMouseDown={props.onClose}>
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="settings-head">
          <div>
            <div className="brand-mark">Settings</div>
            <h2 id="settings-title">Viewer preferences</h2>
          </div>
          <button className="ghost" onClick={props.onClose}>
            Close
          </button>
        </header>

        <section className="settings-section">
          <h3>Item icons</h3>
          <div className="settings-row">
            <span>Icon size</span>
            <div className="preset-row">
              {(['small', 'medium', 'large'] as const).map((name) => (
                <button
                  key={name}
                  className={preset === name ? 'ghost active' : 'ghost'}
                  onClick={() => props.onChange({ iconSize: ICON_SIZE[name] })}
                >
                  {name[0].toUpperCase() + name.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <label className="settings-slider">
            <span>{settings.iconSize}px</span>
            <input
              type="range"
              min={ICON_SIZE.min}
              max={ICON_SIZE.max}
              value={settings.iconSize}
              onChange={(event) => props.onChange({ iconSize: clampIconSize(Number(event.target.value)) })}
            />
          </label>
        </section>

        <section className="settings-section">
          <h3>Item list</h3>
          <label className="settings-check">
            <input
              type="checkbox"
              checked={settings.autoFitItems}
              onChange={(event) => props.onChange({ autoFitItems: event.target.checked })}
            />
            Auto-fit to window
          </label>
          <label className="settings-row">
            <span>Items per page</span>
            <input
              className="search settings-number"
              type="number"
              min={ITEMS_PER_PAGE.min}
              max={ITEMS_PER_PAGE.max}
              value={settings.itemsPerPage}
              disabled={settings.autoFitItems}
              onChange={(event) => props.onChange({ itemsPerPage: clampItemsPerPage(Number(event.target.value)) })}
            />
          </label>
          <p className="muted settings-help">
            Auto-fit fills the item panel from the current width, height, and icon size. The grid still reflows when you
            drag a divider or resize the window.
          </p>
        </section>

        <section className="settings-section">
          <h3>Instance folders</h3>
          <PathField
            label="CurseForge instances"
            value={curseforge}
            fallback={defaults.curseforgeInstances}
            onChange={setCurseforge}
            onCommit={() => commitPath('curseforgeInstances', curseforge, defaults.curseforgeInstances)}
            onBrowse={async () => {
              const picked = await window.packjei.pickDirectory(curseforge)
              if (!picked) return
              setCurseforge(picked)
              await commitPath('curseforgeInstances', picked, defaults.curseforgeInstances)
            }}
            onReset={async () => {
              setCurseforge(defaults.curseforgeInstances)
              await props.onChange({ curseforgeInstances: null })
            }}
          />
          <PathField
            label="Prism Launcher instances"
            value={prism}
            fallback={defaults.prismInstances}
            onChange={setPrism}
            onCommit={() => commitPath('prismInstances', prism, defaults.prismInstances)}
            onBrowse={async () => {
              const picked = await window.packjei.pickDirectory(prism)
              if (!picked) return
              setPrism(picked)
              await commitPath('prismInstances', picked, defaults.prismInstances)
            }}
            onReset={async () => {
              setPrism(defaults.prismInstances)
              await props.onChange({ prismInstances: null })
            }}
          />
        </section>

        <section className="settings-section">
          <h3>Layout</h3>
          <p className="muted settings-help">Restore the default panel widths and window size.</p>
          <button className="ghost" onClick={() => props.onResetLayout()}>
            Reset layout to defaults
          </button>
        </section>
      </div>
    </div>
  )
}

function PathField(props: {
  label: string
  value: string
  fallback: string
  onChange: (value: string) => void
  onCommit: () => void
  onBrowse: () => void
  onReset: () => void
}) {
  return (
    <div className="path-field">
      <label>
        <span>{props.label}</span>
        <input
          className="search"
          value={props.value}
          placeholder={props.fallback}
          onChange={(event) => props.onChange(event.target.value)}
          onBlur={props.onCommit}
        />
      </label>
      <div className="muted path-default">Default: {props.fallback}</div>
      <div className="path-actions">
        <button className="ghost" onClick={props.onBrowse}>
          Browse
        </button>
        <button className="ghost" onClick={props.onReset}>
          Reset
        </button>
      </div>
    </div>
  )
}
