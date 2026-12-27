// The portfolio has its own origin. Only the explicit installation link opens the PWA.
import { build } from 'vite'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'

const out = 'dist/website'
await build({ mode: 'website', build: { outDir: out, emptyOutDir: true } })
await rename(out + '/showcase/index.html', out + '/index.html')
for (const file of ['manifest.webmanifest', 'trial/manifest.webmanifest', 'sw.js']) {
  await rm(out + '/' + file, { force: true })
}
const demo = out + '/trial/index.html'
const html = await readFile(demo, 'utf8')
await writeFile(demo, html.replace(/<link rel="manifest"[^>]*>/g, '')
  .replace(/<meta name="apple-mobile-web-app-[^>]*>/g, ''))
