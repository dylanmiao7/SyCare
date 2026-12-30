import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import pg from 'pg'
import { familyApi } from './server/family.js'
import { readSeed } from './server/seed.js'

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), ['DATABASE_URL'])
  const website = mode === 'website'
  const dev = command === 'serve'
  const local = website || (dev && !env.DATABASE_URL)
  return {
    base: '/',
    build: { rollupOptions: { input: website ? ['index.html', 'embedded/index.html'] : 'app/index.html' } },
    define: { __LOCAL_DEMO__: JSON.stringify(local) },
    plugins: [react(), {
      name: 'sycare-data',
      resolveId(id) { if (id === 'virtual:demo') return '\0virtual:demo' },
      load(id) {
        if (id !== '\0virtual:demo') return
        if (!local && !dev) return 'export default null'
        const seed = readSeed()
        const first = seed.patients[0].patient_id
        const demo = Object.fromEntries(Object.entries(seed).map(([key, rows]) =>
          [key, rows.filter(row => row.patient_id === first)]))
        return 'export default ' + JSON.stringify(demo)
      },
      configureServer(server) {
        if (local) return
        const pool = new pg.Pool({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 12000 })
        server.httpServer?.once('close', () => pool.end())
        server.middlewares.use('/api/sycare', async (req, res) => {
          const request = new Request('http://' + req.headers.host + '/api/sycare', {
            method: req.method, headers: req.headers,
            ...(req.method === 'POST' && { body: req, duplex: 'half' }),
          })
          const response = await familyApi(request, pool, new URL(request.url).origin)
          res.writeHead(response.status, Object.fromEntries(response.headers))
          res.end(await response.text())
        })
      },
    }],
  }
})
