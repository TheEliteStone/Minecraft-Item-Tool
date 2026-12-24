import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { app, BrowserWindow } from 'electron'
import {
  defaultSettings,
  defaultWindowState,
  mergeSettings,
  type AppSettings,
  type WindowState
} from '../shared/settings'

let cached: AppSettings | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

export function loadSettings(): AppSettings {
  if (cached) return cached
  const path = settingsPath()
  if (!existsSync(path)) {
    cached = defaultSettings()
    return cached
  }
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<AppSettings>
    cached = mergeSettings(defaultSettings(), parsed)
  } catch {
    cached = defaultSettings()
  }
  return cached
}

function writeSettings(settings: AppSettings): void {
  const dir = app.getPath('userData')
  mkdirSync(dir, { recursive: true })
  writeFileSync(settingsPath(), `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
}

export function saveSettings(patch: Partial<AppSettings>): AppSettings {
  cached = mergeSettings(loadSettings(), patch)
  writeSettings(cached)
  return cached
}

export function scheduleSaveSettings(patch: Partial<AppSettings>, delay = 250): AppSettings {
  cached = mergeSettings(loadSettings(), patch)
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    if (cached) writeSettings(cached)
  }, delay)
  return cached
}

export function flushSettings(): void {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  if (cached) writeSettings(cached)
}

export function resetLayoutSettings(): AppSettings {
  const current = loadSettings()
  return saveSettings({
    layout: { ...defaultSettings().layout },
    window: defaultWindowState(),
    iconSize: current.iconSize,
    itemsPerPage: current.itemsPerPage,
    autoFitItems: current.autoFitItems,
    curseforgeInstances: current.curseforgeInstances,
    prismInstances: current.prismInstances
  })
}

export function captureWindowState(win: BrowserWindow): WindowState {
  const bounds = win.getNormalBounds()
  return {
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    maximized: win.isMaximized()
  }
}

export function persistWindowState(win: BrowserWindow): void {
  if (win.isDestroyed() || win.isMinimized()) return
  scheduleSaveSettings({ window: captureWindowState(win) }, 300)
}

export function applyWindowState(win: BrowserWindow, windowState: WindowState): void {
  win.setSize(windowState.width, windowState.height)
  if (windowState.x != null && windowState.y != null) {
    win.setPosition(windowState.x, windowState.y)
  } else {
    win.center()
  }
  if (windowState.maximized) win.maximize()
  else if (win.isMaximized()) win.unmaximize()
}
