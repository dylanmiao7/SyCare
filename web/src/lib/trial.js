// 课堂内测使用独立的启动地址与本机存储，不调用共享档案或问答接口。
export const trial = location.protocol === 'file:' || /\/trial(?:\/index\.html|\/)?$/.test(location.pathname)
// 教师展示在内存里使用独立的模拟副本。刷新演示即清空，课堂内测仍可保存。
export const showcase = trial && new URLSearchParams(location.search).get('showcase') === '1'
const scratch = new Map()
export const store = () => showcase ? {
  getItem: key => scratch.get(key) ?? null,
  setItem: (key, value) => scratch.set(key, value),
} : window.localStorage

export const storagePrefix = trial ? 'sycare-trial:' : 'sycare:'

export function resetTrial() {
  if (showcase) return location.reload()
  if (!trial || !window.confirm('清除这次内测的记录和设置，恢复模拟档案？')) return
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(storagePrefix)) localStorage.removeItem(key)
  }
  location.reload()
}
