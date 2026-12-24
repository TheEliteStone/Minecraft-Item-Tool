import { readFileSync } from 'fs'
import initSqlJs from 'sql.js'

const SQL = await initSqlJs()
const paths = [
  'C:/Users/baile/AppData/Roaming/packjei/indexes/curseforge-Star_Technology/partial.sqlite',
  'C:/Users/baile/AppData/Roaming/packjei/indexes/curseforge-All_the_Mods_10_-_ATM10/partial.sqlite'
]

for (const path of paths) {
  try {
    const db = new SQL.Database(readFileSync(path))
    const items = db.exec('SELECT COUNT(*) FROM items')[0].values[0][0]
    const recipes = db.exec('SELECT COUNT(*) FROM recipes')[0].values[0][0]
    const hash = db.exec("SELECT value FROM meta WHERE key='contentHash'")[0]?.values[0]?.[0]
    const mode = db.exec("SELECT value FROM meta WHERE key='mode'")[0]?.values[0]?.[0]
    console.log(JSON.stringify({ path, items, recipes, hash, mode }))
  } catch (error) {
    console.log(JSON.stringify({ path, error: String(error) }))
  }
}
