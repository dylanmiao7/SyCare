import pg from 'pg'
import { handleApi } from './api.js'

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 10000,
  max: 4,
})
pool.on('error', error => console.error('Idle database connection failed', error.code))
const query = async (text, params) => (await pool.query(text, params)).rows

// 公开课堂演示。来源检查只限制浏览器跨站访问，不提供身份认证。
const site = 'https://sycare.pages.dev'
let minute = 0
let remaining = 0

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405 })
    if (request.headers.get('origin') !== site) return new Response(null, { status: 403 })
    // 每个运行实例独立计数，给课堂集中访问留出余量。
    const now = Math.floor(Date.now() / 60000)
    if (minute !== now) {
      minute = now
      remaining = 600
    }
    if (remaining <= 0) return Response.json({ error: '请求过多，请稍后再试。' }, { status: 429 })
    remaining--
    return handleApi(request, query, process.env.DEEPSEEK_API_KEY, site)
  },
}
