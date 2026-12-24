import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { ItemRecord, PackInstance, RecipeRecord } from '../shared/types'
import { normalizeRecipe } from '../shared/recipe'
import { createEmptyIndex, insertItem, insertRecipe, PackIndex, rebuildCategories } from './db'

export interface DumpManifest {
  packName: string
  minecraftVersion: string
  loader: string
  itemCount: number
  recipeCount: number
  dumpedAt: string
}

export function findDumpPath(gamePath: string): string | null {
  const candidates = [join(gamePath, 'packjei-dump'), join(gamePath, 'dumps', 'packjei')]
  for (const candidate of candidates) {
    if (existsSync(join(candidate, 'manifest.json'))) return candidate
  }
  return null
}

export async function importDump(instance: PackInstance, dumpPath: string, dbPath: string, iconDir: string): Promise<PackIndex> {
  const index = await createEmptyIndex(dbPath)
  const manifest = JSON.parse(readFileSync(join(dumpPath, 'manifest.json'), 'utf8')) as DumpManifest
  const items = JSON.parse(readFileSync(join(dumpPath, 'items.json'), 'utf8')) as ItemRecord[]
  mkdirSync(join(iconDir, 'dump'), { recursive: true })
  index.db.run('BEGIN')
  for (const item of items) {
    insertItem(index, {
      id: item.id,
      name: item.name,
      mod: item.mod,
      tooltip: item.tooltip ?? [],
      tags: item.tags ?? [],
      kind: item.kind === 'fluid' ? 'fluid' : 'item'
    })
  }
  const recipesPath = join(dumpPath, 'recipes.jsonl')
  if (existsSync(recipesPath)) {
    const lines = readFileSync(recipesPath, 'utf8').split(/\r?\n/).filter(Boolean)
    for (const line of lines) {
      const recipe = normalizeRecipe(JSON.parse(line) as RecipeRecord)
      insertRecipe(index, recipe)
    }
  }
  const iconsDir = join(dumpPath, 'icons')
  if (existsSync(iconsDir)) {
    for (const name of readdirSync(iconsDir)) {
      if (!name.toLowerCase().endsWith('.png')) continue
      writeFileSync(join(iconDir, 'dump', name), readFileSync(join(iconsDir, name)))
    }
  }
  rebuildCategories(index)
  index.db.run('COMMIT')
  index.setMeta('mode', 'complete')
  index.setMeta('instanceId', instance.id)
  index.setMeta('indexedAt', manifest.dumpedAt || new Date().toISOString())
  index.setMeta('minecraftVersion', manifest.minecraftVersion || instance.minecraftVersion)
  index.setMeta('dumpPath', dumpPath)
  index.save()
  return index
}

export function writeDumpFlag(gamePath: string): void {
  writeFileSync(join(gamePath, 'packjei-dump.flag'), '1')
}
