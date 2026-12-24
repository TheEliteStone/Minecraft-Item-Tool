import { createRequire } from 'module'
import { readFileSync, existsSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'

const require = createRequire(import.meta.url)
const initSqlJs = require('sql.js')

const dbPath = join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'packjei', 'indexes', 'curseforge-Star_Technology', 'partial.sqlite')
if (!existsSync(dbPath)) {
  console.error('missing', dbPath)
  process.exit(1)
}

const SQL = await initSqlJs()
const db = new SQL.Database(readFileSync(dbPath))
const items = db.exec('SELECT COUNT(*) FROM items')[0].values[0][0]
const recipes = db.exec('SELECT COUNT(*) FROM recipes')[0].values[0][0]
const search = db.exec("SELECT id, name FROM items WHERE name LIKE '%iron ingot%' LIMIT 5")
const stick = db.exec("SELECT id FROM items WHERE id = 'minecraft:stick'")
const stickRecipes = db.exec("SELECT COUNT(*) FROM recipe_outputs WHERE item_id = 'minecraft:stick'")
const stickUses = db.exec("SELECT COUNT(*) FROM recipe_inputs WHERE item_id = 'minecraft:stick'")
const crafting = db.exec("SELECT json FROM recipes WHERE category LIKE '%crafting_shaped%' LIMIT 1")
console.log(JSON.stringify({ items, recipes, search: search[0]?.values, stick: stick[0]?.values, stickRecipes: stickRecipes[0]?.values, stickUses: stickUses[0]?.values, sample: crafting[0]?.values?.[0]?.[0] }, null, 2))
