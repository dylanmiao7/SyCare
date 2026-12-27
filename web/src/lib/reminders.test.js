import assert from 'node:assert/strict'
import test from 'node:test'
import { localDate } from './format.js'
import { dueReminders, nextReminder, DEFAULT_REMINDER_SETTINGS } from './reminders.js'

const today = localDate()
const due = (minutes, measurements = []) => {
  const now = new Date()
  now.setHours(9, minutes, 0, 0)
  return dueReminders({
    checkins: [{ record_date: today, sleep_hours: 7 }], items: [], measurements,
    safetyTime: '09:15', now,
  })
}

test('健康记录不会代替报平安，按设定时间提醒本人', () => {
  assert.deepEqual(due(14), [])
  assert.equal(due(15)[0].key, 'daily_safe')
  assert.equal(due(16, [{ item_key: 'daily_safe', record_date: localDate(-1) }])[0].key, 'daily_safe')
  assert.deepEqual(due(16, [{ item_key: 'daily_safe', record_date: today }]), [])
})

test('当天已提醒或主动关闭后不会再提醒报平安', () => {
  const sent = [{ key: 'daily_safe', at: new Date(Date.now() - 3600000).toISOString() }]
  assert.equal(nextReminder(due(20), DEFAULT_REMINDER_SETTINGS, sent), null)
  assert.equal(nextReminder(due(20), { ...DEFAULT_REMINDER_SETTINGS, enabled: { daily_safe: false } }, []), null)
})
