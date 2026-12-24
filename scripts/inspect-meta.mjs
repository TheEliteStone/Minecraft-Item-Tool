import { readFileSync } from 'fs'
import initSqlJs from 'sql.js'

const SQL = await initSqlJs()
const db = new SQL.Database(
  readFileSync('C:/Users/baile/AppData/Roaming/packjei/indexes/curseforge-Star_Technology/partial.sqlite')
)
const rows = db.exec('SELECT key, length(value) FROM meta')[0]?.values ?? []
console.log(rows)
