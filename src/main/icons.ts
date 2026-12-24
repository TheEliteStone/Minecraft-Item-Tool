import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { PNG } from 'pngjs'
import type { IndexAssets } from './indexer'
import { bareId } from './indexer'
import { firstFrame, renderModelIcon, type ModelElement, type ModelFace, type ResolvedModel } from './modelRender'

interface ModelJson {
  parent?: string
  textures?: Record<string, string>
  elements?: ModelElement[]
  display?: ResolvedModel['display']
  gui_light?: string
}

const SIZE = 64
const CACHE_VERSION = 'v10'

export async function renderIcon(
  itemId: string,
  assets: IndexAssets,
  cacheDir: string
): Promise<string | null> {
  const dir = join(cacheDir, CACHE_VERSION)
  mkdirSync(dir, { recursive: true })
  const cachePath = join(dir, `${safeName(itemId)}.png`)
  if (existsSync(cachePath)) return cachePath

  const dumpIcon = join(cacheDir, 'dump', `${safeName(itemId)}.png`)
  if (existsSync(dumpIcon)) return dumpIcon

  const png = await composeIcon(itemId, assets)
  if (!png) return null
  writeFileSync(cachePath, PNG.sync.write(png))
  return cachePath
}

export function iconDataUrl(path: string): string {
  return `data:image/png;base64,${readFileSync(path).toString('base64')}`
}

export function cachedIconPath(itemId: string, cacheDir: string): string | null {
  const cachePath = join(cacheDir, CACHE_VERSION, `${safeName(itemId)}.png`)
  if (existsSync(cachePath)) return cachePath
  const dumpIcon = join(cacheDir, 'dump', `${safeName(itemId)}.png`)
  if (existsSync(dumpIcon)) return dumpIcon
  return null
}

async function composeIcon(itemId: string, assets: IndexAssets): Promise<PNG | null> {
  const id = bareId(itemId)
  const [ns, path] = split(id)
  const modelId = assets.itemModels.get(id) || `${ns}:item/${path}`
  const model = await resolveModel(modelId, assets, new Set())
  if (model) {
    const parent = model.parent || ''
    if (parent.endsWith('item/generated') || parent.endsWith('builtin/generated') || parent.endsWith('item/handheld') || hasLayers(model)) {
      const generated = await renderGenerated(model, assets)
      if (generated) return generated
    }
    if (model.elements?.length) {
      const rendered = await renderBlock(model, assets)
      if (rendered) return rendered
    }
    const special = await renderSpecialEntity(id, model, assets)
    if (special) return special
    if (parent.includes('builtin/entity') || parent.includes('builtin/generated') || parent.endsWith('item/chest') || parent.includes('template_shulker_box')) {
      const particle = model.textures?.particle || firstTexture(model)
      if (particle) {
        const cube = await renderBlock(cubeModel(resolveTex(particle, model)), assets)
        if (cube) return cube
      }
    }
    const layer = firstTexture(model)
    if (layer) {
      const tex = await loadTexture(resolveTex(layer, model), assets)
      if (tex) return scaleNearest(tex, SIZE, SIZE)
    }
  }
  const fallback =
    (await loadTexture(`${ns}:item/${path}`, assets)) ||
    (await loadTexture(`${ns}:block/${path}`, assets)) ||
    (await loadTexture(`${ns}:items/${path}`, assets)) ||
    (await loadTexture(`${ns}:blocks/${path}`, assets))
  return fallback ? scaleNearest(fallback, SIZE, SIZE) : null
}

async function resolveModel(id: string, assets: IndexAssets, seen: Set<string>): Promise<ResolvedModel | null> {
  const key = normalizeModel(id)
  if (seen.has(key)) return null
  seen.add(key)
  let model = (assets.models.get(key) as ModelJson | undefined) ?? undefined
  if (!model) {
    const loaded = await loadModelFromSources(key, assets)
    if (loaded) {
      model = loaded
      assets.models.set(key, loaded)
    }
  }
  if (!model) return null
  if (!model.parent) return model
  const parent = await resolveModel(model.parent, assets, seen)
  if (!parent) return model
  return {
    parent: model.parent,
    textures: { ...(parent.textures ?? {}), ...(model.textures ?? {}) },
    elements: model.elements ?? parent.elements,
    display: { ...(parent.display ?? {}), ...(model.display ?? {}) },
    gui_light: model.gui_light ?? parent.gui_light
  }
}

async function loadModelFromSources(id: string, assets: IndexAssets): Promise<ModelJson | null> {
  const [ns, path] = split(id)
  const entry = `assets/${ns}/models/${path}.json`
  for (const source of assets.sources.values()) {
    const buf = await source.read(entry)
    if (!buf) continue
    try {
      return JSON.parse(buf.toString('utf8')) as ModelJson
    } catch {
      return null
    }
  }
  return null
}

async function renderGenerated(model: ResolvedModel, assets: IndexAssets): Promise<PNG | null> {
  const out = blank()
  let drew = false
  for (let i = 0; i < 5; i++) {
    const layer = model.textures?.[`layer${i}`]
    if (!layer) break
    const tex = await loadTexture(resolveTex(layer, model), assets)
    if (!tex) continue
    blit(out, scaleNearest(tex, SIZE, SIZE), 0, 0)
    drew = true
  }
  return drew ? out : null
}

async function renderBlock(model: ResolvedModel, assets: IndexAssets): Promise<PNG | null> {
  const textures = new Map<string, PNG>()
  for (const element of model.elements ?? []) {
    for (const face of Object.values(element.faces ?? {})) {
      if (!face.texture || textures.has(face.texture)) continue
      const tex = await loadTexture(resolveTex(face.texture, model), assets)
      if (tex) textures.set(face.texture, tex)
    }
  }
  return renderModelIcon(model, textures, SIZE)
}

async function loadTexture(id: string, assets: IndexAssets): Promise<PNG | null> {
  for (const key of textureKeys(id)) {
    const ref = assets.textures.get(key)
    if (!ref) continue
    const source = assets.sources.get(ref.sourceId)
    if (!source) continue
    const buf = await source.read(ref.path)
    if (!buf) continue
    try {
      return firstFrame(PNG.sync.read(buf))
    } catch {
      continue
    }
  }
  return null
}

function textureKeys(id: string): string[] {
  const clean = normalizeTex(id).replace(/^textures\//, '').replace(/:textures\//, ':')
  const [ns, path] = split(clean)
  const keys = [clean, `${ns}:${path}`]
  if (!path.startsWith('block/') && !path.startsWith('item/') && !path.startsWith('blocks/') && !path.startsWith('items/')) {
    keys.push(`${ns}:block/${path}`, `${ns}:item/${path}`, `${ns}:blocks/${path}`, `${ns}:items/${path}`)
  }
  return [...new Set(keys)]
}

function resolveTex(value: string, model: ResolvedModel): string {
  let current = value
  const seen = new Set<string>()
  while (current.startsWith('#') && !seen.has(current)) {
    seen.add(current)
    current = model.textures?.[current.slice(1)] || current.slice(1)
  }
  return current
}

function firstTexture(model: ResolvedModel): string | null {
  const textures = model.textures ?? {}
  return textures.layer0 || textures.all || textures.particle || textures.texture || Object.values(textures)[0] || null
}

function hasLayers(model: ResolvedModel): boolean {
  return Boolean(model.textures?.layer0)
}

function normalizeModel(id: string): string {
  return id.includes(':') ? id : `minecraft:${id}`
}

function normalizeTex(id: string): string {
  const clean = id.replace(/\.png$/, '')
  return clean.includes(':') ? clean : `minecraft:${clean}`
}

function split(id: string): [string, string] {
  const idx = id.indexOf(':')
  if (idx < 0) return ['minecraft', id]
  return [id.slice(0, idx), id.slice(idx + 1)]
}

function blank(): PNG {
  const png = new PNG({ width: SIZE, height: SIZE })
  png.data.fill(0)
  return png
}

function scaleNearest(src: PNG, width: number, height: number): PNG {
  const out = new PNG({ width, height })
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = Math.min(src.width - 1, Math.floor((x / width) * src.width))
      const sy = Math.min(src.height - 1, Math.floor((y / height) * src.height))
      const si = (src.width * sy + sx) << 2
      const di = (width * y + x) << 2
      out.data[di] = src.data[si]
      out.data[di + 1] = src.data[si + 1]
      out.data[di + 2] = src.data[si + 2]
      out.data[di + 3] = src.data[si + 3]
    }
  }
  return out
}

function blit(dest: PNG, src: PNG, dx: number, dy: number): void {
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const si = (src.width * y + x) << 2
      if (src.data[si + 3] === 0) continue
      const tx = dx + x
      const ty = dy + y
      if (tx < 0 || ty < 0 || tx >= dest.width || ty >= dest.height) continue
      const di = (dest.width * ty + tx) << 2
      dest.data[di] = src.data[si]
      dest.data[di + 1] = src.data[si + 1]
      dest.data[di + 2] = src.data[si + 2]
      dest.data[di + 3] = src.data[si + 3]
    }
  }
}

async function renderSpecialEntity(id: string, _model: ResolvedModel, assets: IndexAssets): Promise<PNG | null> {
  const [ns, path] = split(id)
  if (ns !== 'minecraft') return null
  if (path === 'chest' || path === 'trapped_chest' || path === 'ender_chest') {
    const texture =
      path === 'ender_chest'
        ? 'minecraft:entity/chest/ender'
        : path === 'trapped_chest'
          ? 'minecraft:entity/chest/trapped'
          : 'minecraft:entity/chest/normal'
    const tex = await loadTexture(texture, assets)
    if (!tex) return null
    return renderModelIcon(chestModel(texture), new Map([[texture, tex]]), SIZE)
  }
  if (path === 'shulker_box' || path.endsWith('_shulker_box')) {
    const color = path === 'shulker_box' ? '' : path.replace(/_shulker_box$/, '')
    const texture = color ? `minecraft:entity/shulker/shulker_${color}` : 'minecraft:entity/shulker/shulker'
    const tex = (await loadTexture(texture, assets)) || (await loadTexture('minecraft:entity/shulker/shulker', assets))
    if (!tex) return null
    return renderModelIcon(shulkerModel(texture), new Map([[texture, tex]]), SIZE)
  }
  return null
}

function chestModel(texture: string): ResolvedModel {
  return {
    gui_light: 'side',
    display: { gui: { rotation: [30, 45, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] } },
    textures: { chest: texture },
    elements: [
      entityBox([1, 0, 1], [14, 10, 14], [0, 19], 64, texture),
      entityBox([1, 9, 1], [14, 5, 14], [0, 0], 64, texture),
      entityBox([7, 7, 15], [2, 4, 1], [0, 0], 64, texture)
    ]
  }
}

function shulkerModel(texture: string): ResolvedModel {
  return {
    gui_light: 'side',
    display: { gui: { rotation: [30, 45, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] } },
    textures: { shulker: texture },
    elements: [
      entityBox([0, 0, 0], [16, 8, 16], [0, 28], 64, texture, true),
      entityBox([0, 4, 0], [16, 12, 16], [0, 0], 64, texture, true)
    ]
  }
}

function entityBox(
  origin: [number, number, number],
  size: [number, number, number],
  texOffs: [number, number],
  texSize: number,
  texture: string,
  yDown = false
): ModelElement {
  const [x, y, z] = origin
  const [w, h, d] = size
  const [u, v] = texOffs
  const u1 = u + d
  const u2 = u + d + w
  const u3 = u + d + w + w
  const u4 = u + d + w + d
  const u5 = u + d + w + d + w
  const v1 = v + d
  const v2 = v + d + h
  const uv = (a: number, b: number, c: number, e: number): number[] => [
    (a * 16) / texSize,
    (b * 16) / texSize,
    (c * 16) / texSize,
    (e * 16) / texSize
  ]
  const faces = {
    down: { texture, uv: uv(u1, v, u2, v1) },
    up: { texture, uv: uv(u2, v1, u3, v) },
    west: { texture, uv: uv(u1, v2, u, v1) },
    north: { texture, uv: uv(u2, v2, u1, v1) },
    east: { texture, uv: uv(u4, v2, u2, v1) },
    south: { texture, uv: uv(u5, v2, u4, v1) }
  }
  return {
    from: [x, y, z],
    to: [x + w, y + h, z + d],
    faces: yDown ? flipEntityFaces(faces) : faces
  }
}

function flipEntityFaces(faces: Record<string, ModelFace>): Record<string, ModelFace> {
  const flipV = (face: ModelFace): ModelFace => ({
    ...face,
    uv: face.uv ? [face.uv[0], face.uv[3], face.uv[2], face.uv[1]] : face.uv
  })
  return {
    up: faces.down,
    down: faces.up,
    north: flipV(faces.north),
    south: flipV(faces.south),
    west: flipV(faces.west),
    east: flipV(faces.east)
  }
}

function cubeModel(texture: string): ResolvedModel {
  return {
    gui_light: 'side',
    display: { gui: { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [0.625, 0.625, 0.625] } },
    textures: { all: texture },
    elements: [
      {
        from: [0, 0, 0],
        to: [16, 16, 16],
        faces: {
          down: { texture: '#all' },
          up: { texture: '#all' },
          north: { texture: '#all' },
          south: { texture: '#all' },
          west: { texture: '#all' },
          east: { texture: '#all' }
        }
      }
    ]
  }
}

function safeName(id: string): string {
  return id.replace(/[^a-zA-Z0-9._-]+/g, '_')
}
