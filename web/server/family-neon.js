import pg from 'pg'
import { familyApi } from './family.js'

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 10000,
  max: 4,
})
pool.on('error', (error) => console.error('Idle DB error', error.code))
export default { fetch: (request) => familyApi(request, pool) }
