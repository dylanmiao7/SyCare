import test from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { createHash } from 'node:crypto'
import { familyApi } from './family.js'

const url = process.env.FAMILY_TEST_DATABASE
test('家庭角色、隔离、邀请码、撤销和退出', { skip: !url }, async (t) => {
  assert.match(url, /host=\/tmp\//)
  const keyNames = [
    'SMS_KEY_ID',
    'SMS_KEY_SECRET',
    'SMS_SIGN',
    'SMS_TEMPLATE',
    'PUBLIC_SMS_SIGNUP',
    'SMS_LINKING_ONLY',
  ]
  const prev = keyNames.map((k) => process.env[k])
  keyNames.forEach((k) => delete process.env[k])
  t.after(() =>
    keyNames.forEach((k, i) => {
      if (prev[i] === undefined) delete process.env[k]
      else process.env[k] = prev[i]
    }),
  )
  const pool = new pg.Pool({ connectionString: url })
  t.after(() => pool.end())
  const origin = 'http://localhost'
  const testIp = crypto.randomUUID()
  function browser() {
    let cookie = ''
    return async (action, body = {}, status = 200) => {
      const r = await familyApi(
        new Request(origin, {
          method: 'POST',
          headers: { origin, cookie, 'x-sycare-ip': testIp, 'content-type': 'application/json' },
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
  async function grant(expired = false) {
    const code = crypto.randomUUID().replaceAll('-', '').toUpperCase()
    const hash = createHash('sha256').update(code).digest('hex')
    await pool.query(
      "insert into family.activations(label,token_hash,expires) values($1,$2,now()+$3*interval '1 day')",
      [crypto.randomUUID(), hash, expired ? -1 : 1],
    )
    return code
  }
  const one = await grant(),
    two = await grant()
  assert.equal((await anon('home')).sms, false)
  await anon('register', first, 410)
  await anon('sendSms', {}, 503)
  await anon('sms', {}, 503)
  await anon('activate', { ...first, activation: 'invalid' }, 400)
  await anon('activate', { ...first, activation: await grant(true) }, 400)
  await a('activate', { ...first, activation: one.match(/.{4}/g).join('-') })
  await anon('activate', { ...account(), activation: one }, 400)
  await b('activate', { ...first, activation: two }, 400)
  const second = account()
  await b('activate', { ...second, activation: two })
  assert.equal(
    (
      await pool.query(
        'select count(*)::int as n from family.activations where account is not null and token_hash is not null',
      )
    ).rows[0].n,
    0,
  )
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

  await t.test('手机号验证与原账号共享身份，匿名登录绝不自动注册', async (t) => {
    const { default: sdk } = await import('@alicloud/dypnsapi20170525')
    t.mock.method(sdk.default.prototype, 'sendSmsVerifyCode', async () => ({ body: { code: 'OK' } }))
    t.mock.method(sdk.default.prototype, 'checkSmsVerifyCode', async (req) => ({
      body: { code: 'OK', model: { verifyResult: req.verifyCode === '123456' ? 'PASS' : 'FAIL' } },
    }))
    keyNames.slice(0, 4).forEach((k) => (process.env[k] = 'test-placeholder'))
    assert.equal((await anon('home')).sms, false)
    const phone = '139' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0')
    const other = '138' + phone.slice(3)
    const fields = { phone, code: '123456' }
    const link = { ...fields, purpose: 'link', password: first.password }
    const count = async () =>
      Number((await pool.query('select count(*) as n from family.accounts')).rows[0].n)
    const before = await count()
    process.env.SMS_LINKING_ONLY = 'true'
    assert.equal((await a('home')).canLinkPhone, true)
    await anon('sms', fields, 503)
    await anon('sms', link, 400)
    await a('sendSms', { phone, purpose: 'link' })
    await a('sms', { ...link, phone: other, password: 'incorrect-password' }, 400)
    await a('sms', { ...link, code: '000000' }, 400)
    await a('sms', link)
    assert.equal((await a('home')).linkedPhone, phone.slice(-4))
    await b('sms', { ...link, password: second.password }, 409)
    await a('logout')
    process.env.PUBLIC_SMS_SIGNUP = 'true'
    assert.equal((await anon('home')).sms, true)
    await anon('sms', { ...fields, phone: other }, 400)
    await anon('sms', { ...fields, purpose: 'signup', confirmNew: true }, 409)
    await anon('sms', fields)
    const same = await anon('home')
    assert.equal(same.name, first.name)
    assert.equal(same.patients[0].patient_id, p.patientId)
    await a('login', first)
    assert.deepEqual(await a('home'), same)
    assert.equal(await count(), before)
    const fresh = browser()
    await fresh('sms', { ...fields, phone: other, purpose: 'signup' }, 400)
    await fresh('sms', { ...fields, phone: other, purpose: 'signup', confirmNew: true })
    assert.equal(await count(), before + 1)
  })
})
