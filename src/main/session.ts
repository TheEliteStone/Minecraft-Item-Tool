import { createHash } from 'crypto'
import { existsSync, mkdirSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import type { IndexProgress, PackInstance, PackStatus } from '../shared/types'
import { loadAssets, openAssetSources } from './assets'
import { findExporterRoot, getCaptureStatus, refreshCapture, startCapture } from './capture'
import { loadIndex, PackIndex } from './db'
import { findDumpPath, importDump } from './dump'
import { closeAssets, indexFromFiles, IndexAssets, restoreAssetMaps } from './indexer'
import { getInstance, instanceCacheKey, listInstances } from './instances'
import { cachedIconPath, iconDataUrl, renderIcon } from './icons'

let current: {
  instance: PackInstance
  index: PackIndex
  assets: IndexAssets | null
  iconDir: string
} | null = null

export function cacheRoot(): string {
  const root = join(app.getPath('userData'), 'indexes')
  mkdirSync(root, { recursive: true })
  return root
}

export function currentStatus(): PackStatus | null {
  if (!current) return null
  return {
    instance: current.instance,
    mode: current.index.mode(),
    itemCount: current.index.itemCount(),
    recipeCount: current.index.recipeCount(),
    categoryCount: current.index.categoryCount(),
    indexedAt: current.index.meta('indexedAt'),
    message:
      current.index.mode() === 'complete'
        ? 'Live dump loaded. Recipes match the last in-game capture.'
        : 'Partial file index. Capture live data for KubeJS, CraftTweaker, and machine recipes.'
  }
}

export async function openInstance(
  instanceId: string,
  force: boolean,
  onProgress: (progress: IndexProgress) => void
): Promise<PackStatus> {
  const instance = getInstance(instanceId)
  if (!instance) throw new Error(`Unknown instance ${instanceId}`)
  if (current?.assets) closeAssets(current.assets)
  const key = instanceCacheKey(instance)
  const dir = join(cacheRoot(), key)
  mkdirSync(dir, { recursive: true })
  const iconDir = join(dir, 'icons')
  mkdirSync(iconDir, { recursive: true })
  const dumpPath = findDumpPath(instance.gamePath)
  const dbPath = join(dir, dumpPath ? 'complete.sqlite' : 'partial.sqlite')
  const hash = contentHash(instance)
  const cached = !force ? await loadIndex(dbPath) : null
  if (cached && cached.meta('contentHash') === hash && (!dumpPath || cached.mode() === 'complete')) {
    current = {
      instance,
      index: cached,
      assets: dumpPath ? null : await loadCachedAssets(instance, cached),
      iconDir
    }
    return currentStatus()!
  }
  if (dumpPath) {
    onProgress({ instanceId, phase: 'dump', current: 0, total: 1, message: 'Importing live dump' })
    const index = await importDump(instance, dumpPath, dbPath, iconDir)
    index.setMeta('contentHash', hash)
    index.save()
    current = { instance, index, assets: null, iconDir }
    return currentStatus()!
  }
  const { index, assets } = await indexFromFiles(instance, dbPath, onProgress)
  index.setMeta('contentHash', hash)
  index.save()
  current = { instance, index, assets, iconDir }
  return currentStatus()!
}

export function search(query: string, page: number, pageSize: number) {
  if (!current) return { items: [], total: 0, page, pageSize }
  return current.index.search(query, page, pageSize)
}

export function getItem(id: string) {
  return current?.index.getItem(id) ?? null
}

export function getRecipes(itemId: string, mode: 'recipes' | 'uses', category: string | null, page: number) {
  return current?.index.recipesFor(itemId, mode, category, page) ?? null
}

export async function getIcon(id: string): Promise<string | null> {
  if (!current) return null
  const cached = cachedIconPath(id, current.iconDir)
  if (cached) return iconDataUrl(cached)
  if (!current.assets) current.assets = await loadAssets(current.instance)
  const path = await renderIcon(id, current.assets, current.iconDir)
  return path ? iconDataUrl(path) : null
}

export async function captureCurrent(): Promise<ReturnType<typeof getCaptureStatus>> {
  if (!current) return { running: false, message: 'Open a pack first', dumpPath: null }
  return startCapture(current.instance, findExporterRoot(app.getAppPath()))
}

export function pollCapture(): ReturnType<typeof getCaptureStatus> {
  if (!current) return getCaptureStatus()
  return refreshCapture(current.instance)
}

export { listInstances }

async function loadCachedAssets(instance: PackInstance, index: PackIndex) {
  if (index.meta('itemModels') && index.meta('textures')) {
    const sources = await openAssetSources(instance)
    return restoreAssetMaps(index, sources)
  }
  return loadAssets(instance)
}

function contentHash(instance: PackInstance): string {
  const hash = createHash('sha1')
  hash.update(instance.gamePath)
  hash.update(instance.minecraftVersion)
  const mods = join(instance.gamePath, 'mods')
  if (existsSync(mods)) {
    for (const name of readdirSync(mods).sort()) {
      const full = join(mods, name)
      const stat = statSync(full)
      hash.update(`${name}:${stat.size}:${stat.mtimeMs}`)
    }
  }
  const dump = findDumpPath(instance.gamePath)
  if (dump) hash.update(dump + statSync(join(dump, 'manifest.json')).mtimeMs)
  return hash.digest('hex')
}
