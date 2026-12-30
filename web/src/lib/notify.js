import { trial } from './trial'
// 让网页能发手机通知。
// 现在的做法：网页开着（哪怕在后台）时，由网页按规则判断，再通过 service worker 弹出通知。
// 网页完全关掉后还要提醒，需要服务器定时检查再推送（Web Push），是下一步。

const SW_URL = '/sw.js'
const APP_SCOPE = '/app/'

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
}

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)

// unsupported：这个浏览器不能发通知；needs-install：iPhone 要先"添加到主屏幕"
// default：还没问过；granted：已允许；denied：被拒绝了
export function notificationStatus() {
  if (trial) return 'trial'
  if (location.protocol === 'file:') return 'unsupported'
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return isIOS() && !isStandalone() ? 'needs-install' : 'unsupported'
  }
  return Notification.permission
}

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null
  try {
    const worker = await navigator.serviceWorker.register(SW_URL, { scope: APP_SCOPE })
    // Retire the former root registration only once the new one exists.
    const previous = await navigator.serviceWorker.getRegistration('/')
    if (previous?.active?.scriptURL === location.origin + SW_URL) await previous.unregister()
    return worker
  } catch (error) {
    console.warn('提醒服务没有启动：', error.message)
    return null
  }
}

// 必须在老人点按钮时调用，浏览器才会弹出"是否允许通知"
export async function requestNotifications() {
  if (notificationStatus() !== 'default') return notificationStatus()
  const result = await Notification.requestPermission()
  if (result === 'granted') await registerServiceWorker()
  return result
}

// 等 service worker 真正启动好。刚注册时还没启动，直接发通知会失败
async function readyRegistration() {
  if (!('serviceWorker' in navigator)) return null
  const current = await navigator.serviceWorker.getRegistration(APP_SCOPE)
  if (current?.scope !== location.origin + APP_SCOPE) await registerServiceWorker()
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 4000))
  return Promise.race([navigator.serviceWorker.ready, timeout])
}

// 返回 { ok, error }，方便照护模式里显示"发出去了没有"
export async function showNotification({ title, body, key }) {
  if (notificationStatus() !== 'granted') return { ok: false, error: '还没有允许通知' }
  const options = {
    body,
    tag: key,
    icon: `${import.meta.env.BASE_URL}icon-192.png?v=caregiver1`,
    badge: `${import.meta.env.BASE_URL}icon-192.png?v=caregiver1`,
    data: { key },
  }
  try {
    const registration = await readyRegistration()
    if (registration) {
      await registration.showNotification(`小安提醒：${title}`, options)
      return { ok: true }
    }
    // 电脑浏览器没有 service worker 时，直接用网页通知
    new Notification(`小安提醒：${title}`, options)
    return { ok: true }
  } catch (error) {
    console.warn('通知没有发出去：', error)
    return { ok: false, error: error.message }
  }
}

// 点了通知以后，service worker 会叫网页打开"问小安"
export function onNotificationClick(handler) {
  if (trial || !('serviceWorker' in navigator)) return () => {}
  const listener = (event) => { if (event.data?.type === 'open-chat') handler(event.data.key) }
  navigator.serviceWorker.addEventListener('message', listener)
  return () => navigator.serviceWorker.removeEventListener('message', listener)
}
