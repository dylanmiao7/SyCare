import test from 'node:test'
import assert from 'node:assert/strict'
import { loadEnv } from 'vite'
import pg from 'pg'
import { handleApi } from './api.js'
import { readSeed } from './seed.js'

const connectionString = loadEnv('development', process.cwd(), 'DATABASE_URL').DATABASE_URL

test('模拟资料的日期、空白和多行病历', () => {
  const seed = readSeed()
  assert.equal(seed.patients.length, 12)
  assert.equal(seed.daily_checkins.length, 360)
  assert.equal(seed.medical_records.length, 24)
  assert.equal(seed.daily_checkins[0].record_date, '2026-08-01')
  assert.equal(seed.daily_checkins.filter(row => row.systolic_mmhg == null).length, 26)
  assert.ok(seed.medical_records[0].record_text.includes('\n'))
})

test('演示接口读写与合并，测试事务始终回滚', { skip: !connectionString }, async () => {
  const db = new pg.Client({ connectionString })
  const send = (action, details = {}) => handleApi(new Request('http://localhost/api/sycare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, patientId: 'SYN-001', ...details }),
  }), async (sql, args) => (await db.query(sql, args)).rows)
  await db.connect()
  try {
    await db.query('begin')
    assert.equal((await (await send('patients')).json()).length, 12)
    assert.equal((await send('data', { patientId: 'invalid' })).status, 400)
    const record_date = '2099-12-01'
    const recordId = 'REC-' + crypto.randomUUID()
    const write = async (action, row) => assert.equal((await send(action, { row: { record_date, ...row } })).status, 200)
    await write('checkin', { sleep_hours: 7.5 })
    await write('checkin', { systolic_mmhg: 123, diastolic_mmhg: 76, self_report_note: '测试' })
    await write('checkin', { mood_response: '一般', self_report_note: '合并' })
    await write('measure', { item_key: 'symptoms', item_label: '哪里不舒服', value_text: '头晕' })
    await write('record', { record_id: recordId, record_type: '处方', record_text: '测试', text_status: 'unverified_photo' })
    assert.equal((await send('verify', { recordId })).status, 200)
    const data = await (await send('data')).json()
    const rows = data.checkins.filter(row => row.record_date === record_date)
    assert.equal(rows.length, 1)
    assert.equal(rows[0].capture_status, 'recorded')
    assert.equal(rows[0].systolic_mmhg, 123)
    assert.equal(rows[0].sleep_hours, 7.5)
    assert.equal(rows[0].self_report_note, '测试\n合并')
    assert.equal(data.measurements[0].value_text, '头晕')
    assert.equal(data.records[0].text_status, 'confirmed_demo')
    assert.equal((await (await send('ask', { question: '记录' })).json()).text, null)
  } finally {
    await db.query('rollback')
    await db.end()
  }
})

test('拒绝跨站请求、无效 JSON 和超长正文，均不访问数据库', async () => {
  const query = () => assert.fail('不应访问数据库')
  for (const [origin, body, status] of [
    ['https://example.org', '{"action":"patients"}', 403],
    ['https://sycare.pages.dev', 'null', 400],
    ['https://sycare.pages.dev', '{', 400],
    ['https://sycare.pages.dev', JSON.stringify({ action: 'patients', extra: '字'.repeat(11000) }), 400],
  ]) {
    const response = await handleApi(new Request('https://sycare.pages.dev/api/sycare', {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body,
    }), query)
    assert.equal(response.status, status)
  }
})
