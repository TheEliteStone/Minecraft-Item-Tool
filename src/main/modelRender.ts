import { PNG } from 'pngjs'

export interface ModelFace {
  texture?: string
  uv?: number[]
  rotation?: number
  tintindex?: number
  cullface?: string
}

export interface ModelElement {
  from: number[]
  to: number[]
  rotation?: {
    origin?: number[]
    axis?: string
    angle?: number
    x?: number
    y?: number
    z?: number
    rescale?: boolean
  }
  shade?: boolean
  faces?: Record<string, ModelFace>
}

export interface DisplayTransform {
  rotation?: number[]
  translation?: number[]
  scale?: number[]
}

export interface ResolvedModel {
  parent?: string
  textures?: Record<string, string>
  elements?: ModelElement[]
  display?: Record<string, DisplayTransform>
  gui_light?: string
}

type Vec3 = [number, number, number]
type Vec2 = [number, number]

const FACE_CORNERS: Record<string, (from: number[], to: number[]) => Vec3[]> = {
  down: (from, to) => [
    [from[0], from[1], to[2]],
    [to[0], from[1], to[2]],
    [to[0], from[1], from[2]],
    [from[0], from[1], from[2]]
  ],
  up: (from, to) => [
    [from[0], to[1], from[2]],
    [to[0], to[1], from[2]],
    [to[0], to[1], to[2]],
    [from[0], to[1], to[2]]
  ],
  north: (from, to) => [
    [to[0], to[1], from[2]],
    [from[0], to[1], from[2]],
    [from[0], from[1], from[2]],
    [to[0], from[1], from[2]]
  ],
  south: (from, to) => [
    [from[0], to[1], to[2]],
    [to[0], to[1], to[2]],
    [to[0], from[1], to[2]],
    [from[0], from[1], to[2]]
  ],
  west: (from, to) => [
    [from[0], to[1], from[2]],
    [from[0], to[1], to[2]],
    [from[0], from[1], to[2]],
    [from[0], from[1], from[2]]
  ],
  east: (from, to) => [
    [to[0], to[1], to[2]],
    [to[0], to[1], from[2]],
    [to[0], from[1], from[2]],
    [to[0], from[1], to[2]]
  ]
}

const DEFAULT_GUI: DisplayTransform = {
  rotation: [30, 225, 0],
  translation: [0, 0, 0],
  scale: [0.625, 0.625, 0.625]
}

export function renderModelIcon(
  model: ResolvedModel,
  textures: Map<string, PNG>,
  size = 64
): PNG | null {
  if (!model.elements?.length) return null
  const out = blank(size)
  const depth = new Float32Array(size * size)
  depth.fill(-Infinity)
  const gui = model.display?.gui ?? DEFAULT_GUI
  const sideLight = (model.gui_light ?? 'side') !== 'front'
  const projected: Array<{
    pts: Array<Vec3>
    uvs: Vec2[]
    tex: PNG
    shade: number
    tint: [number, number, number] | null
  }> = []

  for (const element of model.elements) {
    if (!element.faces) continue
    for (const [faceName, face] of Object.entries(element.faces)) {
      const corners = FACE_CORNERS[faceName]
      if (!corners || !face.texture) continue
      const tex = textures.get(face.texture)
      if (!tex) continue
      const raw = corners(element.from, element.to).map((point) => rotateElement(point, element))
      const world = raw.map((point) => applyGui(point, gui))
      const normal = faceNormal(world[0], world[1], world[2])
      const shade = element.shade === false ? 1 : sideLight ? shadeFor(normal) : 1
      projected.push({
        pts: world,
        uvs: faceUvs(faceName, face, element),
        tex,
        shade,
        tint: tintColor(face.tintindex, face.texture)
      })
    }
  }

  if (!projected.length) return null
  const bounds = projectedBounds(projected.flatMap((face) => face.pts))
  const pixel = size / 16
  const extent = Math.max(Math.abs(bounds.minX), Math.abs(bounds.maxX), Math.abs(bounds.minY), Math.abs(bounds.maxY), 0.001)
  const scale = extent * pixel > size / 2 ? (size / 2 - 0.5) / extent : pixel
  const ox = size / 2
  const oy = size / 2

  for (const face of projected) {
    const screen = face.pts.map((point) => [ox + point[0] * scale, oy - point[1] * scale, point[2]] as Vec3)
    drawTriangle(out, depth, screen[0], screen[1], screen[2], face.uvs[0], face.uvs[1], face.uvs[2], face.tex, face.shade, face.tint)
    drawTriangle(out, depth, screen[0], screen[2], screen[3], face.uvs[0], face.uvs[2], face.uvs[3], face.tex, face.shade, face.tint)
  }
  return out
}

export function firstFrame(png: PNG): PNG {
  if (png.height > png.width && png.height % png.width === 0) {
    const out = new PNG({ width: png.width, height: png.width })
    for (let y = 0; y < png.width; y++) {
      for (let x = 0; x < png.width; x++) {
        const si = (png.width * y + x) << 2
        const di = (png.width * y + x) << 2
        out.data[di] = png.data[si]
        out.data[di + 1] = png.data[si + 1]
        out.data[di + 2] = png.data[si + 2]
        out.data[di + 3] = png.data[si + 3]
      }
    }
    return out
  }
  return png
}

function applyGui(point: Vec3, gui: DisplayTransform): Vec3 {
  const translation = gui.translation ?? [0, 0, 0]
  const rotation = gui.rotation ?? [30, 225, 0]
  const scale = gui.scale ?? [0.625, 0.625, 0.625]
  let v: Vec3 = [point[0] - 8, point[1] - 8, point[2] - 8]
  v = [v[0] * (scale[0] ?? 1), v[1] * (scale[1] ?? 1), v[2] * (scale[2] ?? 1)]
  v = rotateZ(v, rotation[2] ?? 0)
  v = rotateY(v, rotation[1] ?? 0)
  v = rotateX(v, rotation[0] ?? 0)
  return [v[0] + (translation[0] ?? 0), v[1] + (translation[1] ?? 0), v[2] + (translation[2] ?? 0)]
}

function rotateElement(point: Vec3, element: ModelElement): Vec3 {
  const rotation = element.rotation
  if (!rotation) return point
  const origin = rotation.origin ?? [8, 8, 8]
  let v: Vec3 = [point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]]
  if (rotation.axis && rotation.angle) {
    if (rotation.axis === 'x') v = rotateX(v, rotation.angle)
    if (rotation.axis === 'y') v = rotateY(v, rotation.angle)
    if (rotation.axis === 'z') v = rotateZ(v, rotation.angle)
    if (rotation.rescale) {
      const factor = 1 / Math.cos((rotation.angle * Math.PI) / 180)
      if (rotation.axis !== 'x') v[0] *= factor
      if (rotation.axis !== 'y') v[1] *= factor
      if (rotation.axis !== 'z') v[2] *= factor
    }
  } else {
    if (rotation.x) v = rotateX(v, rotation.x)
    if (rotation.y) v = rotateY(v, rotation.y)
    if (rotation.z) v = rotateZ(v, rotation.z)
  }
  return [v[0] + origin[0], v[1] + origin[1], v[2] + origin[2]]
}

function faceUvs(faceName: string, face: ModelFace, element: ModelElement): Vec2[] {
  const uv = face.uv ?? defaultUv(faceName, element.from, element.to)
  const corners: Vec2[] = [
    [uv[0], uv[1]],
    [uv[2], uv[1]],
    [uv[2], uv[3]],
    [uv[0], uv[3]]
  ]
  const turns = ((face.rotation ?? 0) / 90) % 4
  if (!turns) return corners
  return corners.map((_, i) => corners[(i + turns) % 4])
}

function defaultUv(faceName: string, from: number[], to: number[]): number[] {
  if (faceName === 'down') return [from[0], 16 - to[2], to[0], 16 - from[2]]
  if (faceName === 'up') return [from[0], from[2], to[0], to[2]]
  if (faceName === 'north') return [16 - to[0], 16 - to[1], 16 - from[0], 16 - from[1]]
  if (faceName === 'south') return [from[0], 16 - to[1], to[0], 16 - from[1]]
  if (faceName === 'west') return [from[2], 16 - to[1], to[2], 16 - from[1]]
  return [16 - to[2], 16 - to[1], 16 - from[2], 16 - from[1]]
}

function shadeFor(normal: Vec3): number {
  if (normal[1] > 0.55) return 252 / 255
  if (normal[1] < -0.55) return 0.5
  if (normal[0] < 0) return 163 / 255
  return 101 / 255
}

function tintColor(tintindex: number | undefined, texture: string): [number, number, number] | null {
  if (tintindex == null || tintindex < 0) return null
  if (texture.includes('grass') || texture.includes('leaf') || texture.includes('leaves') || texture.includes('vine')) {
    return [0.57, 0.74, 0.35]
  }
  if (texture.includes('water')) return [0.25, 0.46, 0.89]
  return [0.57, 0.74, 0.35]
}

function faceNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const ux = b[0] - a[0]
  const uy = b[1] - a[1]
  const uz = b[2] - a[2]
  const vx = c[0] - a[0]
  const vy = c[1] - a[1]
  const vz = c[2] - a[2]
  const nx = uy * vz - uz * vy
  const ny = uz * vx - ux * vz
  const nz = ux * vy - uy * vx
  const len = Math.hypot(nx, ny, nz) || 1
  return [nx / len, ny / len, nz / len]
}

function projectedBounds(points: Vec3[]) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of points) {
    minX = Math.min(minX, point[0])
    minY = Math.min(minY, point[1])
    maxX = Math.max(maxX, point[0])
    maxY = Math.max(maxY, point[1])
  }
  return { minX, minY, maxX, maxY }
}

function drawTriangle(
  out: PNG,
  depth: Float32Array,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  uvA: Vec2,
  uvB: Vec2,
  uvC: Vec2,
  tex: PNG,
  shade: number,
  tint: [number, number, number] | null
): void {
  const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])))
  const maxX = Math.min(out.width - 1, Math.ceil(Math.max(a[0], b[0], c[0])))
  const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])))
  const maxY = Math.min(out.height - 1, Math.ceil(Math.max(a[1], b[1], c[1])))
  const area = edge(a, b, c)
  if (Math.abs(area) < 0.0001) return
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const p: Vec3 = [x + 0.5, y + 0.5, 0]
      const w0 = edge(b, c, p)
      const w1 = edge(c, a, p)
      const w2 = edge(a, b, p)
      if (area > 0 ? w0 < 0 || w1 < 0 || w2 < 0 : w0 > 0 || w1 > 0 || w2 > 0) continue
      const b0 = w0 / area
      const b1 = w1 / area
      const b2 = w2 / area
      const z = a[2] * b0 + b[2] * b1 + c[2] * b2
      const idx = y * out.width + x
      if (z < depth[idx] - 0.0001) continue
      const u = uvA[0] * b0 + uvB[0] * b1 + uvC[0] * b2
      const v = uvA[1] * b0 + uvB[1] * b1 + uvC[1] * b2
      const sample = sampleTex(tex, u, v)
      if (sample[3] < 16) continue
      depth[idx] = z
      const di = idx << 2
      const tintR = tint ? tint[0] : 1
      const tintG = tint ? tint[1] : 1
      const tintB = tint ? tint[2] : 1
      out.data[di] = Math.round(sample[0] * shade * tintR)
      out.data[di + 1] = Math.round(sample[1] * shade * tintG)
      out.data[di + 2] = Math.round(sample[2] * shade * tintB)
      out.data[di + 3] = sample[3]
    }
  }
}

function sampleTex(tex: PNG, u: number, v: number): [number, number, number, number] {
  const x = clamp(Math.floor((u / 16) * tex.width), 0, tex.width - 1)
  const y = clamp(Math.floor((v / 16) * tex.height), 0, tex.height - 1)
  const i = (tex.width * y + x) << 2
  return [tex.data[i], tex.data[i + 1], tex.data[i + 2], tex.data[i + 3]]
}

function edge(a: Vec3, b: Vec3, c: Vec3): number {
  return (c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])
}

function rotateX(v: Vec3, deg: number): Vec3 {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]
}

function rotateY(v: Vec3, deg: number): Vec3 {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]
}

function rotateZ(v: Vec3, deg: number): Vec3 {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]
}

function blank(size: number): PNG {
  const png = new PNG({ width: size, height: size })
  png.data.fill(0)
  return png
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
