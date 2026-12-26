import { randomBytes, createHash, timingSafeEqual, scrypt } from 'node:crypto'
import { promisify } from 'node:util'
import { handleRecords } from './api.js'
import { smsReady, verifyPhone } from './phone.js'

// Configuring the SMS provider alone must never launch public registration.
const publicSms = () => process.env.PUBLIC_SMS_SIGNUP === 'true' && smsReady()
const canLink = () => publicSms() || (process.env.SMS_LINKING_ONLY === 'true' && smsReady())
const hash = (value) => createHash('sha256').update(value).digest('hex')
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
const fail = (message = '请检查填写的内容。', status = 400) => {
  throw Object.assign(Error(message), { status })
}
const deny = () => fail('没有这份档案的访问权限。', 403)
const clean = (v, max) => (typeof v === 'string' && v.trim().length <= max ? v.trim() : fail())
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const cookie = '__Host-sycare'
const tokenOf = (req) =>
  req.headers.get('cookie')?.match(/(?:^|; *)__Host-sycare=([a-f0-9]{64})(?:;|$)/)?.[1] || ''

async function limit(q, key, count, seconds) {
  const [row] = await q(
    `insert into family.limits as l values($1,1,now()+$2*interval '1 second')
    on conflict(bucket) do update set count=case when l.expires<now() then 1 else l.count+1 end,
    expires=case when l.expires<now() then excluded.expires else l.expires end returning count`,
    [hash(key), seconds],
  )
  if (row.count > count) fail('尝试次数过多，请稍后再试。', 429)
}

async function route(b, q, token, ip) {
  const { action: a, patientId: id } = b
  const [me] = await q(
    `select id,login,phone from family.sessions s join family.accounts on account=id
    where token=$1 and expires>now() for share of s`,
    [token],
  )
  const elder = me && !me.login && !me.phone
  async function session(uid, isDevice = false) {
    const value = randomBytes(32).toString('hex')
    const age = (isDevice ? 90 : 30) * 86400
    await q("insert into family.sessions values($1,$2,now()+$3*interval '1 second')", [hash(value), uid, age])
    return withCookie(value, age)
  }
  function withCookie(value, age) {
    const res = json({ ok: true })
    res.headers.set(
      'Set-Cookie',
      cookie + '=' + value + '; Path=/; Max-Age=' + age + '; HttpOnly; Secure; SameSite=Lax',
    )
    return res
  }
  if (a === 'logout') {
    await q('delete from family.sessions where token=$1', [token])
    return withCookie('', 0)
  }
  if (a === 'home') {
    if (!me) return json({ sms: publicSms() })
    const patients = await q(
      'select p.*,m.role from family.members m join family.patients p using(patient_id) where account=$1 order by joined',
      [me.id],
    )
    return json({
      name: me.login || (elder ? '长辈设备' : '手机尾号 ' + me.phone.slice(-4)),
      elder,
      canLinkPhone: Boolean(me.login && !me.phone && canLink()),
      linkedPhone: me.login && me.phone ? me.phone.slice(-4) : null,
      patients,
    })
  }
  if (a === 'register') fail('当前仅限受邀用户激活账号，请刷新页面。', 410)
  if (['login', 'activate', 'sendSms', 'sms', 'bind', 'join'].includes(a)) {
    await limit(q, 'ip:' + ip, 50, 600)
    if (a === 'login' || a === 'activate') {
      const name = clean(b.name, 32).toLowerCase()
      if (!/^[a-z][a-z0-9_-]{3,31}$/.test(name))
        fail('账号需以字母开头，可用字母、数字、短横线和下划线，共 4–32 位。')
      if (typeof b.password !== 'string' || b.password.length < 10 || b.password.length > 128)
        fail('密码长度应为 10–128 位。')
      if (a === 'login') {
        await limit(q, 'login:' + name, 10, 600)
        const [user] = await q('select id,password from family.accounts where login=$1', [name])
        const salt = user?.password.split(':')[0] || randomBytes(16).toString('hex')
        const key = await derive(b.password, salt)
        if (!user || !timingSafeEqual(key, Buffer.from(user.password.split(':')[1], 'hex')))
          fail('账号或密码不正确。')
        return session(user.id)
      }
      if (me) fail('请先退出当前账号，再使用激活卡。')
      const code = clean(b.activation, 40).replace(/[\s-]/g, '').toUpperCase()
      // Lock until the account, grant redemption and session commit together.
      const [grant] = await q(
        'select label from family.activations where token_hash=$1 and expires>now() and account is null for update',
        [hash(code)],
      )
      if (!grant) fail('激活码无效、已使用或已过期。已经激活过请直接登录。')
      const salt = randomBytes(16).toString('hex')
      const key = await derive(b.password, salt)
      const [created] = await q(
        'insert into family.accounts(login,password) values($1,$2) on conflict do nothing returning id',
        [name, salt + ':' + key.toString('hex')],
      )
      if (!created) fail('这个账号已被使用，请登录或换一个账号。')
      await q('update family.activations set token_hash=null,account=$1 where label=$2', [
        created.id,
        grant.label,
      ])
      return session(created.id)
    }
    if (a === 'sms' || a === 'sendSms') {
      const purpose = b.purpose ?? 'login'
      if (purpose === 'link') {
        if (!canLink()) fail('手机绑定尚未开放。', 503)
        if (!me?.login || me.phone) fail('请先登录尚未绑定手机号的原账号。')
      } else {
        if (!publicSms()) fail('手机号注册与登录尚未开放。', 503)
        if (me || !['login', 'signup'].includes(purpose)) fail('请先退出当前账号。')
      }
      const phone = clean(b.phone, 11)
      if (!/^1[3-9]\d{9}$/.test(phone)) fail('请填写中国大陆 11 位手机号。')
      if (a === 'sendSms') {
        await limit(q, 'send:' + phone, 1, 60)
        await limit(q, 'day:' + phone, 6, 86400)
        await limit(q, 'sms-total', 100, 86400)
        await verifyPhone(phone)
        return json({ ok: true })
      }
      await limit(q, 'verify:' + phone, 5, 300)
      if (purpose === 'link') {
        await limit(q, 'login:' + me.login, 10, 600)
        const [current] = await q('select password from family.accounts where id=$1', [me.id])
        const [salt, digest] = current.password.split(':')
        if (
          typeof b.password !== 'string' ||
          b.password.length > 128 ||
          !timingSafeEqual(await derive(b.password, salt), Buffer.from(digest, 'hex'))
        )
          fail('原账号密码不正确，请重新输入。')
      }
      if (typeof b.code !== 'string' || !/^\d{6}$/.test(b.code) || !(await verifyPhone(phone, b.code)))
        fail('验证码错误或已过期。')
      // A verified number alone cannot identify a previously unlinked password account.
      if (purpose === 'link') {
        const [linked] = await q(
          `update family.accounts set phone=$1 where id=$2 and phone is null
           and not exists(select 1 from family.accounts where phone=$1) returning id`,
          [phone, me.id],
        )
        if (!linked) fail('该手机号或账号已有绑定，无法重复关联。', 409)
        return json({ ok: true })
      }
      if (purpose === 'signup') {
        if (b.confirmNew !== true) fail('请确认你还没有账号。')
        const [created] = await q(
          'insert into family.accounts(phone) values($1) on conflict(phone) do nothing returning id',
          [phone],
        )
        if (!created) fail('该手机号已有账号，请直接用手机号登录。', 409)
        return session(created.id)
      }
      const [user] = await q('select id from family.accounts where phone=$1', [phone])
      if (!user) fail('手机号还未绑定。已有账号请用密码登录，在“我的家庭”中绑定手机号。新用户请单独注册。')
      return session(user.id)
    }
    const device = a === 'bind'
    if (device && me) fail('请先退出当前账号，再绑定长辈设备。')
    if (!device && (!me || elder)) deny()
    const code = clean(b.code, 12).toUpperCase()
    const [invite] = await q(
      'select * from family.invites where token=$1 and role=$2 and expires>now() for update',
      [hash(code), device ? 'elder' : 'family'],
    )
    if (!invite) fail('邀请码不匹配、已使用或已过期，请家人重新生成。')
    const uid = device ? (await q('insert into family.accounts default values returning id'))[0].id : me.id
    const added = await q(
      'insert into family.members(patient_id,account,role) values($1,$2,$3) on conflict do nothing returning account',
      [invite.patient_id, uid, invite.role],
    )
    if (!added.length) fail('你已经加入这个家庭。')
    await q('delete from family.invites where token=$1', [invite.token])
    return device ? session(uid, true) : json({})
  }
  if (!me) fail('请重新登录。', 401)
  if (a === 'create') {
    if (elder) deny()
    const name = clean(b.name, 24)
    if (!name || !Number.isInteger(b.age) || b.age < 1 || b.age > 120 || !['男', '女', ''].includes(b.gender))
      fail()
    const [person] = await q(
      'insert into family.patients(display_name,age_years,gender,history_summary) values($1,$2,$3,$4) returning patient_id',
      [name, b.age, b.gender, clean(b.history, 500)],
    )
    await q("insert into family.members(patient_id,account,role) values($1,$2,'owner')", [
      person.patient_id,
      me.id,
    ])
    return json({ patientId: person.patient_id })
  }
  if (typeof id !== 'string') deny()
  const [member] = await q('select role from family.members where patient_id=$1 and account=$2 for share', [
    id,
    me.id,
  ])
  if (!member) deny()
  if (member.role === 'owner') {
    if (a === 'members')
      return json(
        await q(
          `select account,role,coalesce(login,'尾号 '||right(phone,4),'长辈设备') as name, joined from family.members join family.accounts on account=id where patient_id=$1 order by joined`,
          [id],
        ),
      )
    if (a === 'revoke') {
      await q("delete from family.members where patient_id=$1 and account=$2 and role!='owner'", [
        id,
        b.account,
      ])
      return json({})
    }
    if (a === 'invite' && ['elder', 'family'].includes(b.role)) {
      const code = randomBytes(8).toString('hex').slice(0, 12).toUpperCase()
      await q(
        `insert into family.invites values ($1,$2,$3,now()+interval '15 minutes')
        on conflict(patient_id,role) do update set token=excluded.token, expires=excluded.expires`,
        [hash(code), id, b.role],
      )
      return json({ code, role: b.role })
    }
  }
  if (a === 'settings')
    return json(
      Object.fromEntries(
        (await q('select key,value from family.settings where patient_id=$1', [id])).map((r) => [
          r.key,
          r.value,
        ]),
      ),
    )
  if (a === 'saveSetting') {
    const key = clean(b.key, 100)
    const shared = /^(questions|lastchat|medlog:\d{4}-\d\d-\d\d|reminderlog:\d{4}-\d\d-\d\d|outbox)$/.test(
      key,
    )
    if (!shared && (elder || !/^(meds|items|visit|caregivers|contacts|reminders|sms)$/.test(key))) deny()
    const v = b.value
    if (key === 'visit' || key === 'lastchat') {
      if (typeof v !== 'string' || (v && !/^\d{4}-\d\d-\d\d$/.test(v))) fail()
    } else if (key.startsWith('medlog:') || key === 'sms' || key === 'reminders') {
      if (!v || typeof v !== 'object' || Array.isArray(v)) fail()
    } else {
      if (!Array.isArray(v) || v.some((x) => !x || typeof x !== 'object' || Array.isArray(x))) fail()
      if (
        key === 'meds' &&
        v.some((x) => !Array.isArray(x.times) || x.times.some((t) => typeof t !== 'string'))
      )
        fail()
    }
    await q(
      'insert into family.settings values($1,$2,$3) on conflict(patient_id,key) do update set value=excluded.value',
      [id, key, JSON.stringify(b.value)],
    )
    return json({})
  }
  if (a === 'ask') return json({ text: null })
  if (!['data', 'checkin', 'measure', 'record', 'verify'].includes(a)) deny()
  if (elder && (a === 'verify' || (a === 'record' && b.row?.text_status !== 'unverified_photo'))) deny()
  const result = await handleRecords(b, (sql, args) => q(sql.replaceAll('sycare.', 'family.'), args))
  if (a === 'record' && result.ok && b.row.text_status === 'unverified_photo') {
    if (typeof b.photo !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(b.photo))
      throw new SyntaxError()
    await q('insert into family.settings values($1,$2,$3)', [
      id,
      'photo:' + b.row.record_id,
      JSON.stringify(b.photo),
    ])
  }
  return result
}

export async function familyApi(req, pool, origin = 'https://sycare.pages.dev') {
  if (
    req.method !== 'POST' ||
    req.headers.get('origin') !== origin ||
    req.headers.get('content-type') !== 'application/json'
  )
    return json({}, 403)
  let client
  try {
    const raw = await req.text()
    if (raw.length > 1100000) return json({ error: '图片过大。' }, 413)
    const body = JSON.parse(raw)
    if (!body || typeof body.action !== 'string' || (raw.length > 32000 && body.action !== 'record')) fail()
    client = await pool.connect()
    const q = async (sql, args) => (await client.query(sql, args)).rows
    await q('begin')
    try {
      const result = await route(body, q, hash(tokenOf(req)), req.headers.get('x-sycare-ip') || 'unknown')
      await q('commit')
      return result
    } catch (e) {
      // Validation failures before mutations must retain abuse counters.
      await q(e.status ? 'commit' : 'rollback')
      throw e
    }
  } catch (e) {
    if (e.status) return json({ error: e.message }, e.status)
    if (e.code === '23505' && e.constraint === 'accounts_phone_key')
      return json({ error: '该手机号已绑定其他账号。' }, 409)
    if (e instanceof SyntaxError || /^(22|23)/.test(e.code)) return json({ error: '请检查提交的内容。' }, 400)
    console.error('Family request failed', e.code || e.name)
    return json({ error: '服务暂时无法连接，请稍后重试。' }, 503)
  } finally {
    client?.release()
  }
}
