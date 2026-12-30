// Only a demo build can use sample records. A URL or query string cannot enable
// them in the authenticated app, including for old home-screen shortcuts.
export const trial = __LOCAL_DEMO__ || (import.meta.env.DEV && location.pathname.startsWith('/embedded/'))
export const showcase = trial && location.protocol !== 'file:'
const scratch = new Map()
export const store = () => showcase ? {
  getItem: key => scratch.get(key) ?? null,
  setItem: (key, value) => scratch.set(key, value),
} : window.localStorage

export const storagePrefix = trial ? 'sycare-trial:' : 'sycare:'

export function resetTrial() {
  if (showcase) return location.reload()
  if (!trial || !window.confirm('清除本机的演示记录和设置？')) return
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(storagePrefix)) localStorage.removeItem(key)
  }
  location.reload()
}
