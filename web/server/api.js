import { ask } from './ask.js'
import { PHOTO_SOURCE, VERIFIED, UNVERIFIED } from '../src/lib/recordLabels.js'

// 用 JSON 读取，保留日期字符串、数字和空值在浏览器中的原始类型。
async function patientData(query, id) {
  const [result] = await query(`select to_jsonb(p) as patient,
    coalesce((select json_agg(d order by record_date desc) from sycare.daily_checkins d where patient_id=$1),'[]') as checkins,
    coalesce((select json_agg(r order by record_date desc) from sycare.medical_records r where patient_id=$1),'[]') as records,
    coalesce((select json_agg(m) from (select * from sycare.measurements where patient_id=$1
      order by record_date desc, created_at desc limit 300) m),'[]') as measurements
    from sycare.patients p where p.patient_id=$1`, [id])
  return result
}

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const invalid = () => json({ error: '请检查提交的资料。' }, 400)

export async function handleApi(request, query, apiKey, allowedOrigin = new URL(request.url).origin) {
  if (request.method !== 'POST') return json({}, 405)
  if (!request.headers.get('content-type')?.startsWith('application/json')) return invalid()
  const origin = request.headers.get('origin')
  if (origin && origin !== allowedOrigin) return json({}, 403)
  try {
    const reader = request.body?.getReader()
    if (!reader) return invalid()
    const bytes = new Uint8Array(32000)
    let size = 0
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (size + value.length > bytes.length) {
        await reader.cancel()
        return invalid()
      }
      bytes.set(value, size)
      size += value.length
    }
    const body = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)))
    if (!body || typeof body !== 'object') return invalid()
    const { action, patientId: id, row } = body
    if (action === 'patients') return json(await query('select * from sycare.patients order by patient_id', []))
    if (typeof id !== 'string' || !/^SYN-\d{3}$/.test(id)) return invalid()
    return await handleRecords(body, query, apiKey)
  } catch (error) {
    if (error instanceof SyntaxError || /^(22|23)/.test(error.code)) return invalid()
    return json({ error: '服务暂时无法连接，请稍后重试。' }, 503)
  }
}

export async function handleRecords(body, query, apiKey) {
  const { action, patientId: id, row } = body
  if (action === 'data' || action === 'ask') {
    if (action === 'ask') {
      if (typeof body.question !== 'string' || !body.question.trim() || body.question.length > 300) return invalid()
      if (!apiKey) return json({ text: null })
    }
    const data = await patientData(query, id)
    if (!data) return json({ error: '没有找到这位长辈。' }, 404)
    if (action === 'data') return json(data)
    return json({ text: await ask(apiKey, body, data) })
  }
  if (action === 'verify') {
    const updated = await query(`update sycare.medical_records set source_label=$3, text_status='confirmed_demo'
      where patient_id=$1 and record_id=$2 and source_label=$4 returning record_id`,
      [id, body.recordId, PHOTO_SOURCE + '·' + VERIFIED, PHOTO_SOURCE + '·' + UNVERIFIED])
    return updated.length ? json({}) : invalid()
  }
  if (!row || Object.values(row).some(value => value != null && typeof value !== 'string' && typeof value !== 'number') || !/^\d{4}-\d{2}-\d{2}$/.test(row.record_date)) return invalid()
  if (action === 'checkin') {
    const fields = ['systolic_mmhg', 'diastolic_mmhg', 'pulse_bpm', 'sleep_hours', 'mood_response', 'wants_to_talk', 'self_report_note']
    const keys = fields.filter(key => row[key] != null)
    if (!keys.length) return invalid()
    if (row.systolic_mmhg != null && row.diastolic_mmhg != null) {
      row.capture_status = 'recorded'
      keys.push('capture_status')
    }
    // 只合并本次填写的字段，同时提交的睡眠和血压不会相互覆盖。
    const updates = keys.map(key => key === 'self_report_note'
      ? "self_report_note=concat_ws(E'\\n', d.self_report_note, excluded.self_report_note)"
      : `${key}=excluded.${key}`)
    await query(`insert into sycare.daily_checkins as d (patient_id,record_date,checkin_id,recorded_by_type,${keys.join(',')})
      values ($1,$2,$3,'self',${keys.map((_, i) => '$' + (i+4)).join(',')})
      on conflict(patient_id,record_date) do update set ${updates.join(',')}`,
      [id, row.record_date, 'CHK-' + crypto.randomUUID(), ...keys.map(key => row[key])])
  } else if (action === 'measure') {
    if (row.value_num == null && !row.value_text) return invalid()
    await query(`insert into sycare.measurements
      (measurement_id,patient_id,record_date,item_key,item_label,value_num,value_text,unit)
      values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      ['MEA-' + crypto.randomUUID(), id, row.record_date, row.item_key, row.item_label, row.value_num, row.value_text, row.unit])
  } else if (action === 'record') {
    const photo = row.text_status === 'unverified_photo'
    if (!row.record_text || !/^REC-[a-f0-9-]{36}$/.test(row.record_id)) return invalid()
    await query(`insert into sycare.medical_records
      (record_id,patient_id,record_date,record_type,source_label,record_text,text_status)
      values ($1,$2,$3,$4,$5,$6,$7)`,
      [row.record_id, id, row.record_date, row.record_type,
        photo ? PHOTO_SOURCE + '·' + UNVERIFIED : '家属手动录入', row.record_text,
        photo ? 'unverified_photo' : 'confirmed_demo'])
  } else return invalid()
  return json({})
}
