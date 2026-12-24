import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import initSqlJs from 'sql.js'

const SQL = await initSqlJs()
const db = new SQL.Database(
  readFileSync('C:/Users/baile/AppData/Roaming/packjei/indexes/curseforge-Star_Technology/partial.sqlite')
)
const rows = db.exec('SELECT id, name, mod FROM items ORDER BY mod, name LIMIT 12')[0]?.values ?? []
console.log(rows)
const iconDir = 'C:/Users/baile/AppData/Roaming/packjei/indexes/curseforge-Star_Technology/icons'
for (const row of rows) {
  const id = String(row[0])
  const file = join(iconDir, `${id.replace(/[^a-zA-Z0-9._-]+/g, '_')}.png`)
  console.log(id, existsSync(file), file)
}
