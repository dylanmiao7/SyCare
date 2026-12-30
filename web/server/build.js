import { build } from 'vite'

// Deploy together, compile separately. Only the public demo includes sample data.
// The authenticated app always uses the same-origin /api/sycare backend.
await build({ mode: 'website' })
await build({ mode: 'production', build: { emptyOutDir: false, copyPublicDir: false } })
