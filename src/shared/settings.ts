export const DEFAULT_WINDOW = { width: 1440, height: 900 }
export const MIN_WINDOW = { width: 1100, height: 720 }

export const DEFAULT_LAYOUT = {
  bookmarkWidth: 168,
  itemPanelWidth: 420
}

export const LAYOUT_LIMITS = {
  minBookmark: 120,
  minRecipe: 280,
  minItems: 220,
  splitter: 8,
  workspacePad: 14
}

export const ICON_SIZE = {
  min: 24,
  max: 56,
  small: 28,
  medium: 36,
  large: 48,
  default: 36
}

export const ITEMS_PER_PAGE = {
  min: 8,
  max: 240,
  default: 72
}

export const GRID_GAP = 2
export const GRID_PAD_X = 28
export const GRID_PAD_BOTTOM = 14

export interface LayoutState {
  bookmarkWidth: number
  itemPanelWidth: number
}

export interface WindowState {
  width: number
  height: number
  x: number | null
  y: number | null
  maximized: boolean
}

export interface AppSettings {
  iconSize: number
  itemsPerPage: number
  autoFitItems: boolean
  curseforgeInstances: string | null
  prismInstances: string | null
  layout: LayoutState
  window: WindowState
}

export interface SettingsDefaults {
  curseforgeInstances: string
  prismInstances: string
  iconSize: number
  itemsPerPage: number
  autoFitItems: boolean
  layout: LayoutState
  window: WindowState
}

export interface SettingsView {
  settings: AppSettings
  defaults: SettingsDefaults
}

export function defaultWindowState(): WindowState {
  return {
    width: DEFAULT_WINDOW.width,
    height: DEFAULT_WINDOW.height,
    x: null,
    y: null,
    maximized: false
  }
}

export function defaultSettings(): AppSettings {
  return {
    iconSize: ICON_SIZE.default,
    itemsPerPage: ITEMS_PER_PAGE.default,
    autoFitItems: false,
    curseforgeInstances: null,
    prismInstances: null,
    layout: { ...DEFAULT_LAYOUT },
    window: defaultWindowState()
  }
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

export function clampIconSize(value: number): number {
  return clampNumber(value, ICON_SIZE.min, ICON_SIZE.max)
}

export function clampItemsPerPage(value: number): number {
  return clampNumber(value, ITEMS_PER_PAGE.min, ITEMS_PER_PAGE.max)
}

export function clampWindowSize(width: number, height: number): { width: number; height: number } {
  return {
    width: clampNumber(width, MIN_WINDOW.width, 7680),
    height: clampNumber(height, MIN_WINDOW.height, 4320)
  }
}

export function workspaceContentWidth(workspaceWidth: number): number {
  return Math.max(0, workspaceWidth - LAYOUT_LIMITS.workspacePad * 2)
}

export function clampLayout(workspaceWidth: number, layout: LayoutState): LayoutState {
  const content = workspaceContentWidth(workspaceWidth)
  const splitters = LAYOUT_LIMITS.splitter * 2
  const minTotal = LAYOUT_LIMITS.minBookmark + LAYOUT_LIMITS.minRecipe + LAYOUT_LIMITS.minItems + splitters
  const usable = Math.max(minTotal, content)
  const maxBookmark = usable - splitters - LAYOUT_LIMITS.minRecipe - LAYOUT_LIMITS.minItems
  const bookmarkWidth = clampNumber(layout.bookmarkWidth, LAYOUT_LIMITS.minBookmark, Math.max(LAYOUT_LIMITS.minBookmark, maxBookmark))
  const maxItems = usable - splitters - bookmarkWidth - LAYOUT_LIMITS.minRecipe
  const itemPanelWidth = clampNumber(
    layout.itemPanelWidth,
    LAYOUT_LIMITS.minItems,
    Math.max(LAYOUT_LIMITS.minItems, maxItems)
  )
  return { bookmarkWidth, itemPanelWidth }
}

export function normalizePath(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

export function mergeSettings(base: AppSettings, patch: Partial<AppSettings> | null | undefined): AppSettings {
  const next = defaultSettings()
  const source = { ...base, ...(patch ?? {}) }
  next.iconSize = clampIconSize(Number(source.iconSize))
  next.itemsPerPage = clampItemsPerPage(Number(source.itemsPerPage))
  next.autoFitItems = Boolean(source.autoFitItems)
  next.curseforgeInstances = normalizePath(source.curseforgeInstances)
  next.prismInstances = normalizePath(source.prismInstances)
  const layout = source.layout ?? base.layout
  next.layout = {
    bookmarkWidth: clampNumber(Number(layout?.bookmarkWidth), LAYOUT_LIMITS.minBookmark, 1200),
    itemPanelWidth: clampNumber(Number(layout?.itemPanelWidth), LAYOUT_LIMITS.minItems, 1600)
  }
  const windowState = source.window ?? base.window
  const size = clampWindowSize(Number(windowState?.width), Number(windowState?.height))
  next.window = {
    width: size.width,
    height: size.height,
    x: windowState?.x == null || !Number.isFinite(Number(windowState.x)) ? null : Math.round(Number(windowState.x)),
    y: windowState?.y == null || !Number.isFinite(Number(windowState.y)) ? null : Math.round(Number(windowState.y)),
    maximized: Boolean(windowState?.maximized)
  }
  return next
}

export function iconSizePreset(size: number): 'small' | 'medium' | 'large' | 'custom' {
  if (size === ICON_SIZE.small) return 'small'
  if (size === ICON_SIZE.medium) return 'medium'
  if (size === ICON_SIZE.large) return 'large'
  return 'custom'
}

export function gridMetrics(width: number, height: number, iconSize: number): { columns: number; rows: number; pageSize: number } {
  const innerWidth = Math.max(iconSize, width - GRID_PAD_X)
  const innerHeight = Math.max(iconSize, height - GRID_PAD_BOTTOM)
  const columns = Math.max(1, Math.floor((innerWidth + GRID_GAP) / (iconSize + GRID_GAP)))
  const rows = Math.max(1, Math.floor((innerHeight + GRID_GAP) / (iconSize + GRID_GAP)))
  return { columns, rows, pageSize: columns * rows }
}
