import { readFileSync } from 'node:fs'
import pg from 'pg'
import { loadEnv } from 'vite'
import { readSeed } from './seed.js'

const connectionString = loadEnv('development', process.cwd(), 'DATABASE_URL').DATABASE_URL
if (!connectionString) throw Error('请先设置 web/.env.local 中的 DATABASE_URL')
const seed = readSeed()
const direct = new URL(connectionString)
if (direct.hostname.endsWith('.neon.tech')) direct.hostname = direct.hostname.replace('-pooler.', '.')
const db = new pg.Client({ connectionString: direct.href, connectionTimeoutMillis: 15000 })
try {
  await db.connect()
  await db.query('begin')
  await db.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  for (const [table, rows] of Object.entries(seed)) {
    const result = await db.query(`insert into sycare.${table}
      select * from jsonb_populate_recordset(null::sycare.${table}, $1::jsonb)
      on conflict do nothing`, [JSON.stringify(rows)])
    const total = await db.query(`select count(*) from sycare.${table}`)
    console.log(`${table} 新增 ${result.rowCount} 条，共 ${total.rows[0].count} 条`)
  }
  await db.query('commit')
} catch (error) {
  await db.query('rollback').catch(() => {})
  console.error('导入未完成，请检查连接和 CSV。', error.code || error.name)
  process.exitCode = 1
} finally {
  await db.end()
}
