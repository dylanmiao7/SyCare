import test from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { familyApi } from './family.js'

const url = process.env.FAMILY_TEST_DATABASE
test('家庭角色、隔离、邀请码、撤销和退出', { skip: !url }, async (t) => {
  assert.match(url, /host=\/tmp\//)
  const pool = new pg.Pool({ connectionString: url })
  t.after(() => pool.end())
  const origin = 'http://localhost'
  function browser() {
    let cookie = ''
    return async (action, body = {}, status = 200) => {
      const r = await familyApi(
        new Request(origin, {
          method: 'POST',
          headers: { origin, cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ action, ...body }),
        }),
        pool,
        origin,
      )
      if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
      const data = await r.json()
      assert.equal(r.status, status, action + ' ' + JSON.stringify(data))
      return data
    }
  }
  const a = browser(),
    b = browser(),
    c = browser(),
    anon = browser()
  const account = () => ({ name: 'user' + crypto.randomUUID().slice(0, 8), password: crypto.randomUUID() })
  const first = account()
  await a('register', first)
  await b('register', account())
  assert.deepEqual((await a('home')).patients, [])
  const p = await a('create', { name: '测试', age: 78, gender: '女', history: '' })
  await anon('data', p, 401)
  await b('data', p, 403)
  await b('checkin', { ...p, row: { record_date: '2026-01-01', sleep_hours: 7 } }, 403)
  const invite = await a('invite', { ...p, role: 'family' })
  await c('bind', invite, 400)
  await b('join', invite)
  await b('join', invite, 400)
  await b('invite', { ...p, role: 'elder' }, 403)
  const device = await a('invite', { ...p, role: 'elder' })
  await c('bind', device)
  await anon('bind', device, 400)
  await c('create', {}, 403)
  await c('saveSetting', { ...p, key: 'meds', value: [] }, 403)
  await c('checkin', { ...p, row: { record_date: '2026-01-01', sleep_hours: 7 } })
  assert.equal((await b('data', p)).checkins[0].sleep_hours, 7)
  for (const m of await a('members', p))
    if (m.role !== 'owner') await a('revoke', { ...p, account: m.account })
  await b('data', p, 403)
  await c('data', p, 403)
  await a('logout')
  await a('data', p, 401)
  await a('login', first)
  assert.equal((await a('home')).patients.length, 1)
})
