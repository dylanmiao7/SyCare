import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import pg from 'pg'
import { familyApi } from './server/family.js'
import { readSeed } from './server/seed.js'

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), ['DATABASE_URL', 'DEEPSEEK_API_KEY', 'BASE_PATH'])
  const base = mode === 'website' ? '/' : env.BASE_PATH || (process.env.CF_PAGES === '1' ? '/' : '/SyCare/')
  // GitHub Pages 只有静态文件。Cloudflare Pages 将 /api/sycare 转发到 Neon。
  const website = mode === 'website'
  const local = website || (command === 'serve' && !env.DATABASE_URL)
  const staticMirror = command === 'build' && !website && base !== '/'
  return {
    base,
    build: { rollupOptions: { input: mode === 'website' ? ['trial/index.html', 'showcase/index.html'] : ['index.html', 'trial/index.html', 'showcase/index.html'] } },
    define: { __LOCAL_DEMO__: JSON.stringify(local) },
    plugins: [react(), {
      name: 'sycare-data',
      // Old portfolio links open the separate public website. Static mirrors
      // cannot serve authenticated requests, so send app links to Cloudflare.
      transformIndexHtml: {
        order: 'pre',
        handler(html, { path }) {
          if (local) return html
          const portfolio = path.endsWith('/showcase/index.html')
          if (!portfolio && !staticMirror) return html
          const target = portfolio ? 'https://sycare-web.pages.dev/' : 'https://sycare.pages.dev/'
          return `<!doctype html><html><head><meta charset="utf-8"><title>SyCare</title>
            <script>location.replace('${target}' + location.search + location.hash)</script>
            </head><body><a href="${target}">SyCare</a></body></html>`
        },
      },
      resolveId(id) { if (id === 'virtual:demo') return '\0virtual:demo' },
      load(id) {
        if (id !== '\0virtual:demo') return
        if (!local) return 'export default null'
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
