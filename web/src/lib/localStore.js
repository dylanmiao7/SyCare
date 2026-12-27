import { request } from './api'
import { trial, showcase, store, storagePrefix as PREFIX } from './trial'

const demo = trial || __LOCAL_DEMO__
let cache = {}
let active = ''
let pending = Promise.resolve()
export const flushSettings = () => pending

export function loadSettings(id, settings = {}) {
  active = id
  cache = settings
}
function remoteKey(key) {
  return key.replace(':' + active, '')
}
const privateKey = key => !demo && !['autospeak','speech'].includes(key)

import { defaultItems } from './items'
import { DEFAULT_REMINDER_SETTINGS } from './reminders'



function read(key, fallback) {
  try {
    if (privateKey(key)) return cache[remoteKey(key)] ?? fallback
    const raw = store().getItem(PREFIX + key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    if (privateKey(key)) {
      if (key.startsWith('photo:')) { cache[key] = value; return true }
      const id = active
      if (!id || !key.includes(':' + id)) return false
      const field = remoteKey(key)
      cache[field] = value
      const details = { key: field, value: structuredClone(value) }
      pending = pending.then(() => request('saveSetting', id, details))
        .catch(() => window.dispatchEvent(new Event('sync-error')))
      return true
    }
    store().setItem(PREFIX + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

// 用药清单 —— 只在照护模式里修改
export function getMedications(patient) {
  const saved = read(`meds:${patient.patient_id}`, null)
  if (saved) return saved
  // 有高血压的模拟老人，预设一种示例降压药，方便演示提醒和打卡
  if (demo && (patient.history_summary || '').includes('高血压')) {
    return [{ id: 'demo-bp', name: '降压药（示例）', dose: '1片', times: ['08:00'] }]
  }
  return []
}

export function saveMedications(patientId, meds) {
  return write(`meds:${patientId}`, meds)
}

// 每天每个时间点一个打卡，例如 { 'demo-bp@08:00': '2026-10-27T08:12:00.000Z' }
export function getMedLog(patientId, date) {
  return read(`medlog:${patientId}:${date}`, {})
}

export function setMedTaken(patientId, date, slotId, taken) {
  const log = getMedLog(patientId, date)
  if (taken) log[slotId] = new Date().toISOString()
  else delete log[slotId]
  write(`medlog:${patientId}:${date}`, log)
  return log
}

export function medSlots(meds) {
  return meds
    .flatMap((med) => (med.times || []).map((time) => ({ id: `${med.id}@${time}`, time, med })))
    .sort((a, b) => a.time.localeCompare(b.time))
}

// 每天要记的项目 —— 只在照护模式里设置
export function getItemConfig(patient) {
  return read(`items:${patient.patient_id}`, null) ?? defaultItems(patient)
}

export function saveItemConfig(patientId, config) {
  return write(`items:${patientId}`, config)
}

export function getVisitDate(patientId) {
  return read(`visit:${patientId}`, '')
}

export function saveVisitDate(patientId, date) {
  return write(`visit:${patientId}`, date)
}

export function getDoctorQuestions(patientId) {
  return read(`questions:${patientId}`, [])
}

export function saveDoctorQuestions(patientId, questions) {
  return write(`questions:${patientId}`, questions)
}

export function getPhoto(recordId) {
  return read(`photo:${recordId}`, null)
}

export function savePhoto(recordId, dataUrl) {
  return write(`photo:${recordId}`, dataUrl)
}

// 联系人资料不授予账号访问权限
export function getCaregivers(patient) {
  const saved = read(`caregivers:${patient.patient_id}`, null)
  if (saved) return saved
  return patient.support_person ? [{ id: 'demo-contact', name: patient.support_person, relation: '', phone: '' }] : []
}

export function saveCaregivers(patientId, caregivers) {
  return write(`caregivers:${patientId}`, caregivers)
}

// 手动记下的联系记录（打电话、见面等）。短信预览在 outbox 里
export function getContactLog(patientId) {
  return read(`contacts:${patientId}`, [])
}

export function saveContactLog(patientId, log) {
  return write(`contacts:${patientId}`, log)
}

// 小安的回答默认读出来
export function getAutoSpeak() {
  return read('autospeak', !showcase)
}

export function saveAutoSpeak(value) {
  return write('autospeak', value)
}

// 主动提醒的设置，在照护模式里改
export function getReminderSettings(patientId) {
  const saved = read(`reminders:${patientId}`, null)
  return saved ? { ...DEFAULT_REMINDER_SETTINGS, ...saved, enabled: { ...DEFAULT_REMINDER_SETTINGS.enabled, ...saved.enabled } } : DEFAULT_REMINDER_SETTINGS
}

export function saveReminderSettings(patientId, settings) {
  return write(`reminders:${patientId}`, settings)
}

// 今天已经发过的提醒，每种一天最多一次
// Keep the time and contacts in the same fields used by the care settings.
export async function saveDailySetting(patientId, key, value) {
  if (demo) {
    if (!write(key + ':' + patientId, value)) throw Error('保存失败')
    return
  }
  const task = pending.then(async () => {
    if (!active || active !== patientId) throw Error('档案已切换')
    await request('saveSetting', patientId, { key, value })
    if (active === patientId) cache[key] = value
  })
  pending = task.catch(() => {})
  await task
}

export function getReminderLog(patientId, date) {
  return read(`reminderlog:${patientId}:${date}`, [])
}

export function addReminderLog(patientId, date, entry) {
  const log = [...getReminderLog(patientId, date), entry]
  write(`reminderlog:${patientId}:${date}`, log)
  return log
}

// 老人最后一次跟小安说话的日期
export function getLastChatDate(patientId) {
  return read(`lastchat:${patientId}`, '')
}

export function saveLastChatDate(patientId, date) {
  return write(`lastchat:${patientId}`, date)
}

// 通知家人默认关闭，必须老人同意后才开启
export function getSmsSettings(patientId) {
  return read(`sms:${patientId}`, { notifyFamily: false })
}

export function saveSmsSettings(patientId, settings) {
  return write(`sms:${patientId}`, settings)
}

export function getSmsOutbox(patientId) {
  return read(`outbox:${patientId}`, [])
}

export function queueSms(patientId, text) {
  const outbox = getSmsOutbox(patientId)
  outbox.unshift({ id: crypto.randomUUID(), text, at: new Date().toISOString() })
  write(`outbox:${patientId}`, outbox.slice(0, 20))
}


export function getVoiceSettings() {
  const { voice, rate } = read('speech', {}) || {}
  return { voice: typeof voice === 'string' ? voice : '', rate: [0.85, 1, 1.15].includes(rate) ? rate : 1 }
}

export function saveVoiceSettings(value) {
  return write('speech', value)
}
