// 将内测入口、模拟资料、插图和固定语音放进同一个文件，方便离线演示。
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { readSeed } from './seed.js'

const audio = {}
for (const name of readdirSync('public/voice', { recursive: true })) {
  if (!name.endsWith('.mp3')) continue
  const key = name.slice(0, -4).replaceAll('\\', '/')
  audio[key] = 'data:audio/mpeg;base64,' + readFileSync('public/voice/' + name).toString('base64')
}

const { output } = await build({
  configFile: false, envFile: false, publicDir: false,
  define: { __LOCAL_DEMO__: 'true' },
  plugins: [react(), {
    name: 'preview-seed',
    resolveId(id) { if (id === 'virtual:demo') return '\0virtual:demo' },
    load(id) { if (id === '\0virtual:demo') return 'export default ' + JSON.stringify(readSeed()) },
  }],
  build: {
    write: false, assetsInlineLimit: Infinity, cssCodeSplit: false,
    rollupOptions: { input: 'src/main.jsx', output: { inlineDynamicImports: true } },
  },
})
const script = output.find(entry => entry.type === 'chunk').code
const css = output.find(entry => entry.fileName.endsWith('.css')).source
const icon = readFileSync('public/icon-192.png').toString('base64')
const html = readFileSync('embedded/index.html', 'utf8')
  .replace(/.*<link .*\n/g, '')
  .replace('</head>', () => `<link rel="icon" href="data:image/png;base64,${icon}"><style>` + css + '</style></head>')
  .replace(/<script .*?<\/script>/, () =>
    `<script type="module">window.sycareAudio=${JSON.stringify(audio)};\n${script.replaceAll('</script', '<\\/script')}</script>`)
if (/postgres(ql)?:\/\/|DEEPSEEK_API_KEY|DATABASE_URL|\/api\/sycare/.test(html)) throw Error('请检查离线包')
mkdirSync('../output', { recursive: true })
writeFileSync('../output/SyCare.html', html)
