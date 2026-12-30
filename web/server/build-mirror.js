import { mkdir, writeFile } from 'node:fs/promises'

// GitHub Pages is a static mirror and cannot serve the authenticated API.
for (const path of ['', 'app', 'trial', 'showcase']) {
  const dir = 'dist/' + path
  const target = 'https://sycare.pages.dev/' + (path === 'showcase' ? '' : 'app/')
  await mkdir(dir, { recursive: true })
  await writeFile(dir + '/index.html', `<!doctype html><html><head><meta charset="utf-8">
    <title>SyCare</title><meta name="robots" content="noindex">
    <script>location.replace('${target}' + location.search + location.hash)</script>
    </head><body><a href="${target}">SyCare</a></body></html>`)
}
