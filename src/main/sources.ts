import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { closeJar, listEntries, openJar, readEntry, ZipHandle } from './zip'

export interface AssetSource {
  id: string
  list: (prefix: string, suffix?: string) => string[]
  read: (name: string) => Promise<Buffer | null>
  close: () => void
}

export async function jarSource(path: string): Promise<AssetSource> {
  const handle: ZipHandle = await openJar(path)
  return {
    id: path,
    list: (prefix, suffix = '') => listEntries(handle, prefix, suffix),
    read: (name) => readEntry(handle, name),
    close: () => closeJar(handle)
  }
}

export function folderSource(root: string): AssetSource {
  const walk = (dir: string, acc: string[]): void => {
    if (!existsSync(dir)) return
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      const rel = full.slice(root.length + 1).replace(/\\/g, '/')
      if (statSync(full).isDirectory()) walk(full, acc)
      else acc.push(rel)
    }
  }
  const files: string[] = []
  walk(root, files)
  return {
    id: root,
    list: (prefix, suffix = '') => files.filter((name) => name.startsWith(prefix) && name.endsWith(suffix)),
    read: async (name) => {
      const full = join(root, name)
      return existsSync(full) ? readFileSync(full) : null
    },
    close: () => undefined
  }
}

export async function zipOrFolderSource(path: string): Promise<AssetSource | null> {
  if (!existsSync(path)) return null
  if (statSync(path).isDirectory()) return folderSource(path)
  if (path.toLowerCase().endsWith('.zip') || path.toLowerCase().endsWith('.jar')) return jarSource(path)
  return null
}
