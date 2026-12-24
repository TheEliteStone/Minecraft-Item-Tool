import type { AppSettings, SettingsView } from './settings'

export type LoaderKind = 'forge' | 'neoforge' | 'fabric' | 'unknown'
export type LauncherKind = 'curseforge' | 'prism'
export type IndexMode = 'none' | 'partial' | 'complete'
export type LookupMode = 'recipes' | 'uses'

export interface PackInstance {
  id: string
  name: string
  launcher: LauncherKind
  instancePath: string
  gamePath: string
  minecraftVersion: string
  loader: LoaderKind
  loaderVersion: string
  modCount: number
  hasDump: boolean
  dumpPath: string | null
}

export interface IndexProgress {
  instanceId: string
  phase: string
  current: number
  total: number
  message: string
}

export interface PackStatus {
  instance: PackInstance
  mode: IndexMode
  itemCount: number
  recipeCount: number
  categoryCount: number
  indexedAt: string | null
  message: string
}

export interface ItemRecord {
  id: string
  name: string
  mod: string
  tooltip: string[]
  tags: string[]
  kind: 'item' | 'fluid'
}

export interface Ingredient {
  id: string
  count: number
  alternatives?: string[]
  chance?: number
  kind?: 'item' | 'fluid'
  amount?: number
  tooltip?: string[]
  notConsumed?: boolean
  capacity?: number
}

export interface RecipeSlot {
  role: 'input' | 'output' | 'catalyst'
  x: number
  y: number
  width?: number
  height?: number
  ingredient: Ingredient
  tooltip?: string[]
  chance?: number
  notConsumed?: boolean
  capacity?: number
  background?: 'standard' | 'output' | 'none'
}

export interface RecipeText {
  x: number
  y: number
  text: string
  color?: number
}

export interface RecipeLayout {
  width: number
  height: number
  texts?: RecipeText[]
}

export interface RecipeRecord {
  id: string
  category: string
  categoryName: string
  inputs: Ingredient[]
  outputs: Ingredient[]
  catalysts: Ingredient[]
  slots: RecipeSlot[]
  extras: Record<string, string | number | boolean>
  layout?: RecipeLayout
  info?: string[]
}

export interface RecipeCategory {
  id: string
  name: string
  catalysts: string[]
  recipeCount: number
}

export interface SearchResult {
  items: ItemRecord[]
  total: number
  page: number
  pageSize: number
}

export interface RecipeQueryResult {
  item: ItemRecord
  mode: LookupMode
  categories: RecipeCategory[]
  category: string | null
  recipes: RecipeRecord[]
  page: number
  pageCount: number
}

export interface CaptureStatus {
  running: boolean
  message: string
  dumpPath: string | null
}

export interface PackJeiApi {
  listInstances: () => Promise<PackInstance[]>
  openInstance: (instanceId: string, force?: boolean) => Promise<PackStatus>
  getStatus: () => Promise<PackStatus | null>
  searchItems: (query: string, page: number, pageSize: number) => Promise<SearchResult>
  getItem: (id: string) => Promise<ItemRecord | null>
  getRecipes: (
    itemId: string,
    mode: LookupMode,
    category: string | null,
    page: number
  ) => Promise<RecipeQueryResult | null>
  getIcon: (id: string) => Promise<string | null>
  startCapture: () => Promise<CaptureStatus>
  getCaptureStatus: () => Promise<CaptureStatus>
  onProgress: (handler: (progress: IndexProgress) => void) => () => void
  getSettings: () => Promise<SettingsView>
  saveSettings: (patch: Partial<AppSettings>) => Promise<SettingsView>
  resetLayout: () => Promise<SettingsView>
  pickDirectory: (defaultPath?: string) => Promise<string | null>
}
