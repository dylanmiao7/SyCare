import { trial, storagePrefix } from './trial'
import { PHOTO_SOURCE, VERIFIED } from './recordLabels'

export async function request(action, patientId, details = {}) {
  if (trial || __LOCAL_DEMO__) {
    const { default: seed } = await import('virtual:demo')
    return localRequest(seed, action, patientId, details)
  }
  const response = await fetch('/api/sycare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, patientId, ...details }),
  })
  const result = await response.json()
  if (response.status === 401 || response.status === 403) window.dispatchEvent(new Event('access-ended'))
  if (!response.ok) throw Error(result.error || '暂时无法连接，请稍后再试。')
  return result
}

// 静态演示和共享数据库互不切换，网络错误不会让记录悄悄改存到本机。
function localRequest(seed, action, id, { row, recordId }) {
  if (action === 'patients') return seed.patients
  if (action === 'ask') return {}
  const key = storagePrefix + 'demo:' + id
  const recent = list => list.filter(item => item.patient_id === id).sort((a, b) => b.record_date.localeCompare(a.record_date))
  const data = JSON.parse(localStorage.getItem(key)) || {
    checkins: recent(seed.daily_checkins), records: recent(seed.medical_records), measurements: [],
  }
  if (action === 'data') return data
  if (action === 'checkin') {
    const current = data.checkins.find(item => item.record_date === row.record_date)
    if (current) {
      const note = [current.self_report_note, row.self_report_note].filter(Boolean).join('\n')
      Object.assign(current, row, { self_report_note: note })
    } else data.checkins.unshift({ checkin_id: crypto.randomUUID(), capture_status: 'not_recorded', recorded_by_type: 'self', ...row })
  }
  if (action === 'measure') data.measurements.unshift({ measurement_id: crypto.randomUUID(), ...row })
  if (action === 'record') data.records = recent([row, ...data.records])
  if (action === 'verify') {
    const record = data.records.find(item => item.record_id === recordId)
    Object.assign(record, { source_label: PHOTO_SOURCE + '·' + VERIFIED, text_status: 'confirmed_demo' })
  }
  localStorage.setItem(key, JSON.stringify(data))
  return {}
}
