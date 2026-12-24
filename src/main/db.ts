import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { createRequire } from 'module'
import { dirname, join } from 'path'
import initSqlJs, { Database, SqlJsStatic } from 'sql.js'

const require = createRequire(import.meta.url)
import type {
  IndexMode,
  Ingredient,
  ItemRecord,
  LookupMode,
  RecipeCategory,
  RecipeQueryResult,
  RecipeRecord,
  SearchResult
} from '../shared/types'
import { normalizeRecipe } from '../shared/recipe'

let SQL: SqlJsStatic | null = null

async function sql(): Promise<SqlJsStatic> {
  if (!SQL) {
    SQL = await initSqlJs({
      locateFile: (file) => join(require.resolve('sql.js'), '..', file)
    })
  }
  return SQL
}

export class PackIndex {
  constructor(
    public readonly db: Database,
    public readonly path: string
  ) {}

  save(): void {
    mkdirSync(dirname(this.path), { recursive: true })
    writeFileSync(this.path, Buffer.from(this.db.export()))
  }

  meta(key: string): string | null {
    const stmt = this.db.prepare('SELECT value FROM meta WHERE key = ?')
    stmt.bind([key])
    const value = stmt.step() ? String(stmt.get()[0] ?? '') : null
    stmt.free()
    return value
  }

  setMeta(key: string, value: string): void {
    this.db.run('INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)', [key, value])
  }

  itemCount(): number {
    return Number(this.db.exec("SELECT COUNT(*) FROM items WHERE id NOT LIKE '#%'")[0]?.values[0]?.[0] ?? 0)
  }

  recipeCount(): number {
    return Number(this.db.exec('SELECT COUNT(*) FROM recipes')[0]?.values[0]?.[0] ?? 0)
  }

  categoryCount(): number {
    return Number(this.db.exec('SELECT COUNT(*) FROM categories')[0]?.values[0]?.[0] ?? 0)
  }

  mode(): IndexMode {
    const mode = this.meta('mode')
    return mode === 'complete' || mode === 'partial' ? mode : 'none'
  }

  getItem(id: string): ItemRecord | null {
    const stmt = this.db.prepare('SELECT id, name, mod, tooltip, tags, kind FROM items WHERE id = ?')
    stmt.bind([id])
    if (!stmt.step()) {
      stmt.free()
      return null
    }
    const row = stmt.get()
    stmt.free()
    return rowToItem(row)
  }

  search(query: string, page: number, pageSize: number): SearchResult {
    const parsed = parseQuery(query)
    const where: string[] = []
    const params: Array<string | number> = []
    if (parsed.text) {
      where.push('(name LIKE ? OR id LIKE ?)')
      params.push(`%${parsed.text}%`, `%${parsed.text}%`)
    }
    if (parsed.mod) {
      where.push('mod LIKE ?')
      params.push(`%${parsed.mod}%`)
    }
    if (parsed.tooltip) {
      where.push('tooltip LIKE ?')
      params.push(`%${parsed.tooltip}%`)
    }
    if (parsed.tag) {
      where.push('tags LIKE ?')
      params.push(`%${parsed.tag}%`)
    }
    if (parsed.id) {
      where.push('id LIKE ?')
      params.push(`%${parsed.id}%`)
    }
    where.push("id NOT LIKE '#%'")
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const countStmt = this.db.prepare(`SELECT COUNT(*) FROM items ${clause}`)
    countStmt.bind(params)
    countStmt.step()
    const total = Number(countStmt.get()[0] ?? 0)
    countStmt.free()
    const offset = Math.max(0, page) * pageSize
    const stmt = this.db.prepare(
      `SELECT id, name, mod, tooltip, tags, kind FROM items ${clause} ORDER BY mod, name LIMIT ? OFFSET ?`
    )
    stmt.bind([...params, pageSize, offset])
    const items: ItemRecord[] = []
    while (stmt.step()) items.push(rowToItem(stmt.get()))
    stmt.free()
    return { items, total, page, pageSize }
  }

  recipesFor(itemId: string, mode: LookupMode, category: string | null, page: number): RecipeQueryResult | null {
    const item = this.getItem(itemId) ?? fallbackItem(itemId)
    const table = mode === 'recipes' ? 'recipe_outputs' : 'recipe_inputs'
    const catRows = this.db.exec(
      `SELECT r.category, r.category_name, COUNT(*) FROM recipes r
       JOIN ${table} x ON x.recipe_id = r.id
       WHERE x.item_id = ${sqlString(itemId)}
       GROUP BY r.category, r.category_name
       ORDER BY r.category_name`
    )
    const categories: RecipeCategory[] = (catRows[0]?.values ?? []).map((row) => ({
      id: String(row[0]),
      name: String(row[1]),
      catalysts: this.categoryCatalysts(String(row[0])),
      recipeCount: Number(row[2] ?? 0)
    }))
    const active = category && categories.some((c) => c.id === category) ? category : categories[0]?.id ?? null
    const pageSize = 2
    const matching = active
      ? this.db.exec(
          `SELECT r.json FROM recipes r JOIN ${table} x ON x.recipe_id = r.id
           WHERE x.item_id = ${sqlString(itemId)} AND r.category = ${sqlString(active)}
           ORDER BY r.id`
        )
      : []
    const recipes = (matching[0]?.values ?? []).map((row) => normalizeRecipe(JSON.parse(String(row[0])) as RecipeRecord))
    const pageCount = Math.max(1, Math.ceil(recipes.length / pageSize))
    const safePage = Math.min(Math.max(0, page), pageCount - 1)
    return {
      item,
      mode,
      categories,
      category: active,
      recipes: recipes.slice(safePage * pageSize, safePage * pageSize + pageSize),
      page: safePage,
      pageCount
    }
  }

  categoryCatalysts(category: string): string[] {
    const stmt = this.db.prepare('SELECT catalysts FROM categories WHERE id = ?')
    stmt.bind([category])
    const raw = stmt.step() ? String(stmt.get()[0] ?? '[]') : '[]'
    stmt.free()
    try {
      return JSON.parse(raw) as string[]
    } catch {
      return []
    }
  }
}

function rowToItem(row: unknown[]): ItemRecord {
  return {
    id: String(row[0]),
    name: String(row[1]),
    mod: String(row[2]),
    tooltip: safeJson(String(row[3] ?? '[]'), []),
    tags: safeJson(String(row[4] ?? '[]'), []),
    kind: String(row[5]) === 'fluid' ? 'fluid' : 'item'
  }
}

function fallbackItem(id: string): ItemRecord {
  const bare = id.replace(/^fluid:/, '')
  const mod = bare.split(':')[0] || 'unknown'
  return { id, name: bare, mod, tooltip: [], tags: [], kind: id.startsWith('fluid:') ? 'fluid' : 'item' }
}

function safeJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

function parseQuery(query: string): {
  text: string
  mod: string
  tooltip: string
  tag: string
  id: string
} {
  const tokens = query.trim().split(/\s+/).filter(Boolean)
  const out = { text: '', mod: '', tooltip: '', tag: '', id: '' }
  const plain: string[] = []
  for (const token of tokens) {
    if (token.startsWith('@')) out.mod = token.slice(1).toLowerCase()
    else if (token.startsWith('#')) out.tooltip = token.slice(1).toLowerCase()
    else if (token.startsWith('$')) out.tag = token.slice(1).toLowerCase()
    else if (token.startsWith('&')) out.id = token.slice(1).toLowerCase()
    else plain.push(token.toLowerCase())
  }
  out.text = plain.join(' ')
  return out
}

export async function createEmptyIndex(path: string): Promise<PackIndex> {
  const engine = await sql()
  const db = new engine.Database()
  db.run(`
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE items (
      id TEXT PRIMARY KEY,
      name TEXT,
      mod TEXT,
      tooltip TEXT,
      tags TEXT,
      kind TEXT,
      icon TEXT
    );
    CREATE TABLE recipes (
      id TEXT PRIMARY KEY,
      category TEXT,
      category_name TEXT,
      json TEXT
    );
    CREATE TABLE recipe_inputs (recipe_id TEXT, item_id TEXT);
    CREATE TABLE recipe_outputs (recipe_id TEXT, item_id TEXT);
    CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT, catalysts TEXT);
    CREATE INDEX idx_items_name ON items(name);
    CREATE INDEX idx_items_mod ON items(mod);
    CREATE INDEX idx_in_item ON recipe_inputs(item_id);
    CREATE INDEX idx_out_item ON recipe_outputs(item_id);
  `)
  return new PackIndex(db, path)
}

export async function loadIndex(path: string): Promise<PackIndex | null> {
  if (!existsSync(path)) return null
  const engine = await sql()
  const db = new engine.Database(readFileSync(path))
  return new PackIndex(db, path)
}

export function insertItem(index: PackIndex, item: ItemRecord, icon = ''): void {
  index.db.run(
    'INSERT OR REPLACE INTO items(id, name, mod, tooltip, tags, kind, icon) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [item.id, item.name, item.mod, JSON.stringify(item.tooltip), JSON.stringify(item.tags), item.kind, icon]
  )
}

export function insertRecipe(index: PackIndex, recipe: RecipeRecord): void {
  index.db.run('INSERT OR REPLACE INTO recipes(id, category, category_name, json) VALUES (?, ?, ?, ?)', [
    recipe.id,
    recipe.category,
    recipe.categoryName,
    JSON.stringify(recipe)
  ])
  const inputs = uniqueIds([...recipe.inputs, ...recipe.catalysts])
  const outputs = uniqueIds(recipe.outputs)
  for (const id of inputs) index.db.run('INSERT INTO recipe_inputs(recipe_id, item_id) VALUES (?, ?)', [recipe.id, id])
  for (const id of outputs) index.db.run('INSERT INTO recipe_outputs(recipe_id, item_id) VALUES (?, ?)', [recipe.id, id])
}

export function rebuildCategories(index: PackIndex): void {
  index.db.run('DELETE FROM categories')
  const rows = index.db.exec('SELECT category, category_name, json FROM recipes')
  const map = new Map<string, { name: string; catalysts: Set<string> }>()
  for (const row of rows[0]?.values ?? []) {
    const id = String(row[0])
    const name = String(row[1])
    const recipe = normalizeRecipe(JSON.parse(String(row[2])) as RecipeRecord)
    const entry = map.get(id) ?? { name, catalysts: new Set<string>() }
    for (const catalyst of recipe.catalysts) entry.catalysts.add(catalyst.id)
    map.set(id, entry)
  }
  for (const [id, entry] of map) {
    index.db.run('INSERT INTO categories(id, name, catalysts) VALUES (?, ?, ?)', [
      id,
      entry.name,
      JSON.stringify([...entry.catalysts])
    ])
  }
}

function uniqueIds(ingredients: Ingredient[]): string[] {
  const ids = new Set<string>()
  for (const ingredient of ingredients) {
    if (!ingredient.id.startsWith('#')) ids.add(ingredient.id)
    for (const alt of ingredient.alternatives ?? []) {
      if (!alt.startsWith('#')) ids.add(alt)
    }
  }
  return [...ids]
}
