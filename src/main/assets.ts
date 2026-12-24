import { existsSync, readdirSync } from 'fs'
import { join } from 'path'
import type { PackInstance } from '../shared/types'
import type { IndexAssets } from './indexer'
import { vanillaClientJar } from './paths'
import { AssetSource, folderSource, jarSource, zipOrFolderSource } from './sources'

export async function openAssetSources(instance: PackInstance) {
  const sources = new Map<string, AssetSource>()
  for (const candidate of vanillaClientJar(instance.minecraftVersion)) {
    if (existsSync(candidate)) {
      const source = await jarSource(candidate)
      sources.set(source.id, source)
      break
    }
  }
  const modsDir = join(instance.gamePath, 'mods')
  if (existsSync(modsDir)) {
    for (const jar of readdirSync(modsDir).filter((name) => name.toLowerCase().endsWith('.jar'))) {
      try {
        const source = await jarSource(join(modsDir, jar))
        sources.set(source.id, source)
      } catch {
        // skip
      }
    }
  }
  const kube = join(instance.gamePath, 'kubejs')
  if (existsSync(kube)) {
    const source = folderSource(kube)
    sources.set(source.id, source)
  }
  for (const folder of ['resourcepacks', 'datapacks']) {
    const root = join(instance.gamePath, folder)
    if (!existsSync(root)) continue
    for (const name of readdirSync(root)) {
      const source = await zipOrFolderSource(join(root, name))
      if (source) sources.set(source.id, source)
    }
  }
  return sources
}

export async function loadAssets(instance: PackInstance): Promise<IndexAssets> {
  const assets: IndexAssets = {
    textures: new Map(),
    models: new Map(),
    itemModels: new Map(),
    sources: await openAssetSources(instance)
  }
  const sources = [...assets.sources.values()]
  for (const source of sources) {
    assets.sources.set(source.id, source)
    for (const path of source.list('assets/', '.png')) {
      const match = path.match(/^assets\/([^/]+)\/textures\/(.+)\.png$/)
      if (match) assets.textures.set(`${match[1]}:${match[2]}`, { sourceId: source.id, path })
    }
    for (const path of source.list('assets/', '.json')) {
      const modelMatch = path.match(/^assets\/([^/]+)\/models\/(.+)\.json$/)
      if (modelMatch) {
        const buf = await source.read(path)
        if (buf) {
          try {
            assets.models.set(`${modelMatch[1]}:${modelMatch[2]}`, JSON.parse(buf.toString('utf8')))
          } catch {
            // ignore
          }
        }
        const itemMatch = path.match(/^assets\/([^/]+)\/models\/item\/(.+)\.json$/)
        if (itemMatch) assets.itemModels.set(`${itemMatch[1]}:${itemMatch[2]}`, `${itemMatch[1]}:item/${itemMatch[2]}`)
      }
      const itemDefMatch = path.match(/^assets\/([^/]+)\/items\/(.+)\.json$/)
      if (itemDefMatch) {
        const buf = await source.read(path)
        if (!buf) continue
        try {
          const json = JSON.parse(buf.toString('utf8')) as { model?: { model?: string } }
          if (json.model?.model) assets.itemModels.set(`${itemDefMatch[1]}:${itemDefMatch[2]}`, json.model.model)
        } catch {
          // ignore
        }
      }
    }
  }
  return assets
}
