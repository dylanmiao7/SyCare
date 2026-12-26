// 课堂内测使用独立的启动地址与本机存储，不调用共享档案或问答接口。
export const trial = location.protocol === 'file:' || /\/trial(?:\/index\.html|\/)?$/.test(location.pathname)
export const storagePrefix = trial ? 'sycare-trial:' : 'sycare:'

export function resetTrial() {
  if (!trial || !window.confirm('清除这次内测的记录和设置，恢复模拟档案？')) return
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(storagePrefix)) localStorage.removeItem(key)
  }
  location.reload()
}
