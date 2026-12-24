import { open, ZipFile, Entry } from 'yauzl'
import { promisify } from 'util'

const openZip = promisify<string, { lazyEntries: boolean; autoClose: boolean }, ZipFile>(open)

export interface ZipHandle {
  path: string
  entries: Map<string, Entry>
  zip: ZipFile
}

export async function openJar(path: string): Promise<ZipHandle> {
  const zip = await openZip(path, { lazyEntries: true, autoClose: false })
  const entries = new Map<string, Entry>()
  await new Promise<void>((resolve, reject) => {
    zip.readEntry()
    zip.on('entry', (entry) => {
      entries.set(entry.fileName.replace(/\\/g, '/'), entry)
      zip.readEntry()
    })
    zip.on('end', () => resolve())
    zip.on('error', reject)
  })
  return { path, entries, zip }
}

export function closeJar(handle: ZipHandle): void {
  handle.zip.close()
}

export async function readEntry(handle: ZipHandle, name: string): Promise<Buffer | null> {
  const entry = handle.entries.get(name)
  if (!entry) return null
  return new Promise((resolve, reject) => {
    handle.zip.openReadStream(entry, (err, stream) => {
      if (err || !stream) {
        reject(err ?? new Error(`Missing stream for ${name}`))
        return
      }
      const chunks: Buffer[] = []
      stream.on('data', (chunk) => chunks.push(Buffer.from(chunk)))
      stream.on('end', () => resolve(Buffer.concat(chunks)))
      stream.on('error', reject)
    })
  })
}

export async function readJson<T>(handle: ZipHandle, name: string): Promise<T | null> {
  const buf = await readEntry(handle, name)
  if (!buf) return null
  try {
    return JSON.parse(buf.toString('utf8')) as T
  } catch {
    return null
  }
}

export function listEntries(handle: ZipHandle, prefix: string, suffix = ''): string[] {
  const out: string[] = []
  for (const name of handle.entries.keys()) {
    if (name.startsWith(prefix) && name.endsWith(suffix) && !name.endsWith('/')) out.push(name)
  }
  return out
}
