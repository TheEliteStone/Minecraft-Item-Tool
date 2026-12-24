import { mkdirSync, writeFileSync, readFileSync } from 'fs'
import { join } from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const initSqlJs = require('sql.js')

const dump = join(process.cwd(), '.cache', 'sample-dump')
mkdirSync(join(dump, 'icons'), { recursive: true })
writeFileSync(join(dump, 'manifest.json'), JSON.stringify({
  packName: 'sample',
  minecraftVersion: '1.21.1',
  loader: 'neoforge',
  itemCount: 2,
  recipeCount: 1,
  dumpedAt: new Date().toISOString()
}))
writeFileSync(join(dump, 'items.json'), JSON.stringify([
  { id: 'minecraft:oak_planks', name: 'Oak Planks', mod: 'minecraft', tooltip: ['minecraft:oak_planks'], tags: ['minecraft:planks'], kind: 'item' },
  { id: 'minecraft:stick', name: 'Stick', mod: 'minecraft', tooltip: ['minecraft:stick'], tags: [], kind: 'item' }
]))
writeFileSync(join(dump, 'recipes.jsonl'), JSON.stringify({
  id: 'minecraft:crafting/0',
  category: 'minecraft:crafting',
  categoryName: 'Crafting',
  inputs: [{ id: 'minecraft:oak_planks', count: 2 }],
  outputs: [{ id: 'minecraft:stick', count: 4 }],
  catalysts: [{ id: 'minecraft:crafting_table', count: 1 }],
  slots: [],
  extras: {}
}) + '\n')

const SQL = await initSqlJs()
const db = new SQL.Database()
db.run(`
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE items (id TEXT PRIMARY KEY, name TEXT, mod TEXT, tooltip TEXT, tags TEXT, kind TEXT, icon TEXT);
  CREATE TABLE recipes (id TEXT PRIMARY KEY, category TEXT, category_name TEXT, json TEXT);
  CREATE TABLE recipe_inputs (recipe_id TEXT, item_id TEXT);
  CREATE TABLE recipe_outputs (recipe_id TEXT, item_id TEXT);
  CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT, catalysts TEXT);
`)
const items = JSON.parse(readFileSync(join(dump, 'items.json'), 'utf8'))
for (const item of items) {
  db.run('INSERT INTO items VALUES (?, ?, ?, ?, ?, ?, ?)', [item.id, item.name, item.mod, JSON.stringify(item.tooltip), JSON.stringify(item.tags), item.kind, ''])
}
const recipe = JSON.parse(readFileSync(join(dump, 'recipes.jsonl'), 'utf8'))
db.run('INSERT INTO recipes VALUES (?, ?, ?, ?)', [recipe.id, recipe.category, recipe.categoryName, JSON.stringify(recipe)])
db.run('INSERT INTO recipe_outputs VALUES (?, ?)', [recipe.id, 'minecraft:stick'])
db.run('INSERT INTO recipe_inputs VALUES (?, ?)', [recipe.id, 'minecraft:oak_planks'])
const count = db.exec("SELECT COUNT(*) FROM recipe_outputs WHERE item_id = 'minecraft:stick'")[0].values[0][0]
console.log('imported stick recipes', count)
if (count !== 1) process.exit(1)
