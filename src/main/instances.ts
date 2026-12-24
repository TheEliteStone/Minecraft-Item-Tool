import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { basename, join } from 'path'
import type { LoaderKind, PackInstance } from '../shared/types'
import { CURSEFORGE_INSTANCES, PRISM_INSTANCES } from './paths'

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return null
  }
}

function countMods(gamePath: string): number {
  const mods = join(gamePath, 'mods')
  if (!existsSync(mods)) return 0
  return readdirSync(mods).filter((name) => name.toLowerCase().endsWith('.jar')).length
}

function findDump(gamePath: string): string | null {
  const candidates = [join(gamePath, 'packjei-dump'), join(gamePath, 'dumps', 'packjei')]
  for (const candidate of candidates) {
    if (existsSync(join(candidate, 'manifest.json'))) return candidate
  }
  return null
}

function loaderFromText(text: string): { loader: LoaderKind; version: string } {
  const lower = text.toLowerCase()
  if (lower.includes('neoforge')) {
    return { loader: 'neoforge', version: text.replace(/^neoforge-?/i, '') }
  }
  if (lower.includes('forge')) {
    return { loader: 'forge', version: text.replace(/^forge-?/i, '') }
  }
  if (lower.includes('fabric')) {
    return { loader: 'fabric', version: text.replace(/^fabric-?/i, '') }
  }
  return { loader: 'unknown', version: text }
}

function curseInstances(): PackInstance[] {
  if (!existsSync(CURSEFORGE_INSTANCES)) return []
  const out: PackInstance[] = []
  for (const name of readdirSync(CURSEFORGE_INSTANCES)) {
    const instancePath = join(CURSEFORGE_INSTANCES, name)
    if (!statSync(instancePath).isDirectory()) continue
    const meta = readJson<{
      name?: string
      gameVersion?: string
      baseModLoader?: { name?: string; forgeVersion?: string }
    }>(join(instancePath, 'minecraftinstance.json'))
    const loaderInfo = loaderFromText(meta?.baseModLoader?.name ?? '')
    const dumpPath = findDump(instancePath)
    out.push({
      id: `curseforge:${name}`,
      name: meta?.name || name,
      launcher: 'curseforge',
      instancePath,
      gamePath: instancePath,
      minecraftVersion: meta?.gameVersion || 'unknown',
      loader: loaderInfo.loader,
      loaderVersion: meta?.baseModLoader?.forgeVersion || loaderInfo.version,
      modCount: countMods(instancePath),
      hasDump: Boolean(dumpPath),
      dumpPath
    })
  }
  return out
}

function prismGamePath(instancePath: string): string {
  const dotted = join(instancePath, '.minecraft')
  if (existsSync(dotted)) return dotted
  return join(instancePath, 'minecraft')
}

function prismInstances(): PackInstance[] {
  if (!existsSync(PRISM_INSTANCES)) return []
  const out: PackInstance[] = []
  for (const name of readdirSync(PRISM_INSTANCES)) {
    const instancePath = join(PRISM_INSTANCES, name)
    if (!statSync(instancePath).isDirectory()) continue
    if (!existsSync(join(instancePath, 'mmc-pack.json'))) continue
    const pack = readJson<{
      components?: Array<{ uid?: string; version?: string }>
    }>(join(instancePath, 'mmc-pack.json'))
    const components = pack?.components ?? []
    const mc = components.find((c) => c.uid === 'net.minecraft')?.version || 'unknown'
    const neo = components.find((c) => c.uid === 'net.neoforged')
    const forge = components.find((c) => c.uid === 'net.minecraftforge')
    const fabric = components.find((c) => c.uid === 'net.fabricmc.fabric-loader')
    let loader: LoaderKind = 'unknown'
    let loaderVersion = ''
    if (neo) {
      loader = 'neoforge'
      loaderVersion = neo.version || ''
    } else if (forge) {
      loader = 'forge'
      loaderVersion = forge.version || ''
    } else if (fabric) {
      loader = 'fabric'
      loaderVersion = fabric.version || ''
    }
    const gamePath = prismGamePath(instancePath)
    const dumpPath = findDump(gamePath)
    out.push({
      id: `prism:${name}`,
      name,
      launcher: 'prism',
      instancePath,
      gamePath,
      minecraftVersion: mc,
      loader,
      loaderVersion,
      modCount: countMods(gamePath),
      hasDump: Boolean(dumpPath),
      dumpPath
    })
  }
  return out
}

export function listInstances(): PackInstance[] {
  return [...curseInstances(), ...prismInstances()].sort((a, b) => a.name.localeCompare(b.name))
}

export function getInstance(id: string): PackInstance | undefined {
  return listInstances().find((instance) => instance.id === id)
}

export function instanceCacheKey(instance: PackInstance): string {
  return `${instance.launcher}-${basename(instance.instancePath)}`.replace(/[^\w.-]+/g, '_')
}
