import { useEffect, useState } from 'react'
import { ChevronRight, Users, Plus, QrCode, LogOut, ShieldCheck, Smartphone, Copy, Check } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import App from './App'
import AssistantAvatar from './elder/AssistantAvatar'
import Portrait from './elder/Portrait'
import { request } from './lib/api'
import { loadSettings, flushSettings } from './lib/localStore'
import './account.css'

const link = new URLSearchParams(__LOCAL_DEMO__ ? '' : location.hash.slice(1))
const incoming = link.get('bind') || link.get('join') || ''
const activation = link.get('activate') || ''
if (incoming || activation) history.replaceState(null, '', location.pathname)
const titles = {
  login: '欢迎回来',
  activate: '首次激活账号',
  sms: '手机号登录',
  signup: '手机号注册',
  linkPhone: '绑定手机号',
  bind: '绑定长辈设备',
  join: '加入家庭',
  create: '为长辈建档',
  home: '我的家庭',
  members: '家庭成员',
  loading: '正在打开…',
}
const roles = { owner: '建档人', family: '家属', elder: '长辈' }
const channel =
  !__LOCAL_DEMO__ && 'BroadcastChannel' in window ? new BroadcastChannel('sycare-account') : null
const call = (action, details) => request(action, undefined, details)

export default function Account() {
  const [page, setPage] = useState('loading')
  const [user, setUser] = useState({})
  const [selected, setSelected] = useState(null)
  const [profile, setProfile] = useState(null)
  const [members, setMembers] = useState([])
  const [invite, setInvite] = useState(null)
  const [code, setCode] = useState(incoming)
  const [joinAfter, setJoinAfter] = useState(Boolean(link.get('join')))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(0)
  const [copied, setCopied] = useState(false)
  const signed = !!user.name
  const auth = ['login', 'activate', 'sms', 'signup'].includes(page)
  const phonePurpose = { sms: 'login', signup: 'signup', linkPhone: 'link' }[page]

  function go(next) {
    setError('')
    setPage(next)
    setInvite(null)
    setCopied(false)
    window.scrollTo(0, 0)
  }
  async function run(fn) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(e.message || '请检查网络再试一次。')
    } finally {
      setBusy(false)
    }
  }
  async function open(p) {
    await flushSettings()
    const data = await request('settings', p.patient_id)
    loadSettings(p.patient_id, data)
    setSelected(p)
  }
  async function home(initial = false) {
    await flushSettings()
    go('loading')
    setSelected(null)
    loadSettings('')
    const data = await call('home')
    setUser(data)
    if (data.elder && data.patients.length) return open(data.patients[0])
    if (initial && activation && !data.name) return go('activate')
    if (initial && activation && data.name) {
      go('home')
      setError('请先退出当前账号，再打开自己的激活卡。')
      return
    }
    if (initial && link.get('bind') && !data.name) return go('bind')
    if (initial && link.get('bind') && data.name) {
      go('home')
      setError('请在长辈自己的设备上扫码。当前设备已登录家属账号。')
      return
    }
    if (!data.name) return go(data.sms ? 'sms' : 'login')
    go(joinAfter && !data.elder ? 'join' : 'home')
  }
  async function logout() {
    if (user.elder && !confirm('退出后需要家人重新生成邀请码，确定退出？')) return
    await flushSettings()
    await call('logout')
    channel?.postMessage('logout')
    location.replace(location.pathname)
  }
  async function manage(p) {
    setMembers(await request('members', p.patient_id))
    setProfile(p)
    go('members')
  }
  useEffect(() => {
    run(() => home(true))
    const reset = () => location.reload()
    // Opening an invite in an existing tab only changes the fragment.
    const followInvite = () => {
      if (/^#(activate|bind|join)=/.test(location.hash)) reset()
    }
    window.addEventListener('hashchange', followInvite)
    const sync = () => setError('这次修改未同步，请检查网络并重新打开档案。')
    channel?.addEventListener('message', reset)
    window.addEventListener('access-ended', reset)
    window.addEventListener('sync-error', sync)
    return () => {
      window.removeEventListener('hashchange', followInvite)
      channel?.removeEventListener('message', reset)
      window.removeEventListener('access-ended', reset)
      window.removeEventListener('sync-error', sync)
    }
  }, [])
  useEffect(() => {
    if (!selected) return
    const check = async () => {
      if (document.hidden) return
      try {
        const data = await call('home')
        if (data.name !== user.name || !data.patients?.some((p) => p.patient_id === selected.patient_id))
          location.reload()
      } catch {
        /* Network errors are handled on the next request. */
      }
    }
    const timer = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [selected, user])
  useEffect(() => {
    if (sent) {
      const t = setTimeout(() => setSent(sent - 1), 1000)
      return () => clearTimeout(t)
    }
  }, [sent])

  function submit(e) {
    e.preventDefault()
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    run(async () => {
      if (page === 'activate') {
        if (fields.password !== fields.confirm) throw Error('两次密码不一致，请再确认一次。')
        delete fields.confirm
      }
      if (phonePurpose) {
        await call('sms', { ...fields, purpose: phonePurpose, confirmNew: fields.confirmNew === 'on' })
      } else if (page === 'create') {
        await call(page, { ...fields, age: Number(fields.age) })
      } else if (page === 'bind' || page === 'join') {
        await call(page, { code: code.trim() })
        setJoinAfter(false)
        setCode('')
        if (page === 'join') {
          setUser(await call('home'))
          go('home')
          return
        }
      } else {
        await call(page, fields)
      }
      if (auth || page === 'bind') channel?.postMessage('login')
      await home()
    })
  }
  if (selected)
    return (
      <>
        {error && (
          <button className="sync-failure" onClick={() => setError('')}>
            {error} ×
          </button>
        )}
        <App selected={selected} onManage={() => run(() => home())} onLogout={() => run(logout)} />
      </>
    )
  const qrUrl =
    invite &&
    location.origin +
      location.pathname +
      '#' +
      (invite.role === 'elder' ? 'bind' : 'join') +
      '=' +
      invite.code
  return (
    <main className="account">
      <section className="entry">
        <header>
          <strong>SyCare</strong>
          <h1>{titles[page]}</h1>
          <p>
            {signed
              ? page === 'members'
                ? profile.display_name + '的档案'
                : user.name
              : page === 'bind'
                ? '用家人给的长辈邀请码'
                : '和小安一起，照顾家人'}
          </p>
          <AssistantAvatar size={128} />
        </header>
        <fieldset disabled={busy}>
          {page === 'loading' && !busy && <button onClick={() => run(() => home(true))}>重新连接</button>}
          {(auth || page === 'linkPhone') && (
            <>
              {joinAfter && <p>已收到家庭邀请，请先登录。家属邀请码仅用于加入家庭。</p>}
              <form onSubmit={submit} key={page}>
                {phonePurpose ? (
                  <>
                    <label>
                      中国大陆手机号
                      <input
                        name="phone"
                        type="tel"
                        autoComplete="tel-national"
                        required
                        pattern="1[3-9][0-9]{9}"
                        placeholder="11 位手机号"
                      />
                    </label>
                    <div className="otp">
                      <input
                        name="code"
                        aria-label="短信验证码"
                        autoComplete="one-time-code"
                        inputMode="numeric"
                        required
                        pattern="[0-9]{6}"
                        placeholder="6 位验证码"
                      />
                      <button
                        type="button"
                        disabled={sent > 0}
                        onClick={(e) => {
                          const phone = e.currentTarget.form.elements.phone.value
                          run(async () => {
                            await call('sendSms', { phone, purpose: phonePurpose })
                            setSent(60)
                          })
                        }}
                      >
                        {sent ? sent + ' 秒' : '获取验证码'}
                      </button>
                    </div>
                    {page === 'linkPhone' ? (
                      <>
                        <label>
                          确认原账号密码
                          <input
                            name="password"
                            type="password"
                            required
                            maxLength={128}
                            autoComplete="current-password"
                            placeholder="请输入当前账号密码"
                          />
                        </label>
                        <small>绑定后，可用手机号或原账号密码登录。现有档案和家庭权限保持不变。</small>
                      </>
                    ) : page === 'signup' ? (
                      <>
                        <small>
                          已用激活卡创建账号？请返回账号登录，在“我的家庭”绑定手机号，避免建两个账号。
                        </small>
                        <label className="new-account-check">
                          <input type="checkbox" name="confirmNew" required />
                          我还没有账号，确认创建新账号
                        </label>
                      </>
                    ) : (
                      <small>仅登录已注册或绑定的手机号。已有账号请先用密码登录，再到“我的家庭”绑定。</small>
                    )}
                  </>
                ) : (
                  <>
                    {page === 'activate' && (
                      <>
                        <small>每张激活卡只能使用一次。请设置自己的账号名和密码，激活后用账号登录。</small>
                        <label>
                          专属激活码
                          <input
                            name="activation"
                            required
                            defaultValue={activation}
                            maxLength={40}
                            autoComplete="off"
                            placeholder="填写卡片上的激活码"
                          />
                        </label>
                      </>
                    )}
                    <label>
                      {page === 'activate' ? '设置账号名' : '家属账号'}
                      <input
                        name="name"
                        autoComplete="username"
                        required
                        minLength={4}
                        maxLength={32}
                        placeholder="字母开头，至少 4 位"
                      />
                    </label>
                    <label>
                      密码
                      <input
                        name="password"
                        type="password"
                        autoComplete={page === 'login' ? 'current-password' : 'new-password'}
                        required
                        minLength={10}
                        maxLength={128}
                        placeholder="至少 10 位"
                      />
                    </label>
                    {page === 'activate' && (
                      <>
                        <label>
                          确认密码
                          <input
                            name="confirm"
                            type="password"
                            autoComplete="new-password"
                            required
                            minLength={10}
                            maxLength={128}
                            placeholder="再输入一次密码"
                          />
                        </label>
                        <small>请保存好账号和密码，目前暂不支持自助找回。</small>
                      </>
                    )}
                  </>
                )}
                <button className="primary">
                  {busy
                    ? '请稍候…'
                    : page === 'activate'
                      ? '激活并登录'
                      : page === 'sms'
                        ? '验证并登录'
                        : page === 'linkPhone'
                          ? '确认绑定手机号'
                          : page === 'signup'
                            ? '验证并注册'
                            : '登录'}
                </button>
              </form>
              {auth && (
                <>
                  <div className="choices">
                    {page !== 'login' && <button onClick={() => go('login')}>账号登录</button>}
                    {!user.sms && page !== 'activate' && (
                      <button onClick={() => go('activate')}>有激活卡？首次激活</button>
                    )}
                    {user.sms && page !== 'signup' && (
                      <button onClick={() => go('signup')}>新用户注册</button>
                    )}
                    {user.sms && page !== 'sms' && <button onClick={() => go('sms')}>手机验证码登录</button>}
                  </div>
                  <button
                    className="bind"
                    onClick={() => {
                      setCode('')
                      setJoinAfter(false)
                      go('bind')
                    }}
                  >
                    <QrCode />
                    我是长辈，输入邀请码
                    <ChevronRight />
                  </button>
                </>
              )}
            </>
          )}
          {page === 'home' && (
            <>
              {!user.patients.length && (
                <p>
                  {user.elder
                    ? '这台设备已解除绑定，请退出后重新绑定。'
                    : '还没有长辈档案。你可以新建一份，或用家人发来的邀请码加入。'}
                </p>
              )}
              {user.patients.map((p) => (
                <article key={p.patient_id}>
                  <button className="person" onClick={() => run(() => open(p))}>
                    <Portrait patient={p} />
                    <span>
                      {p.display_name}
                      <small>
                        {p.age_years} 岁 · {roles[p.role]}
                      </small>
                    </span>
                    <ChevronRight />
                  </button>
                  {p.role === 'owner' && (
                    <button onClick={() => run(() => manage(p))}>
                      <Users size={18} />
                      邀请与管理成员
                    </button>
                  )}
                </article>
              ))}
              {!user.elder && (
                <>
                  <button className="primary" onClick={() => go('create')}>
                    <Plus />
                    为长辈建档
                  </button>
                  <button className="bind" onClick={() => go('join')}>
                    <QrCode />
                    输入家属邀请码
                  </button>
                </>
              )}
              {user.canLinkPhone && (
                <button onClick={() => go('linkPhone')}>
                  <Smartphone size={18} />
                  绑定手机号
                </button>
              )}
              {user.linkedPhone && <small>已绑定手机尾号 {user.linkedPhone}</small>}
              <button onClick={() => run(logout)}>
                <LogOut size={18} />
                退出登录
              </button>
            </>
          )}
          {page === 'create' && (
            <form onSubmit={submit}>
              <label>
                长辈称呼
                <input name="name" maxLength={24} required placeholder="如 王奶奶" />
              </label>
              <div className="pair">
                <label>
                  年龄
                  <input type="number" name="age" min="1" max="120" required placeholder="岁" />
                </label>
                <label>
                  性别
                  <select name="gender">
                    <option value="">暂不填写</option>
                    <option>女</option>
                    <option>男</option>
                  </select>
                </label>
              </div>
              <label>
                既往情况（选填）
                <textarea name="history" rows="2" maxLength={500} placeholder="如 高血压、糖尿病" />
              </label>
              <small>
                请先征得长辈同意。档案与记录将保存在新加坡，已绑定成员可查看。试运行期间请勿填写真实敏感资料。
              </small>
              <button className="primary">保存档案</button>
            </form>
          )}
          {['bind', 'join'].includes(page) && (
            <form onSubmit={submit}>
              <label>
                {page === 'bind' ? '长辈' : '家属'}邀请码
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ''))}
                  required
                  minLength={12}
                  maxLength={12}
                  placeholder="输入 12 位邀请码"
                />
              </label>
              <p>
                {page === 'bind'
                  ? '绑定后，这台设备可查看和填写长辈记录。请只在自己的设备上操作。'
                  : '加入后，你可以查看和填写这位长辈的健康记录、调整照护设置。'}
              </p>
              <button className="primary">{page === 'bind' ? '确认绑定' : '确认加入家庭'}</button>
            </form>
          )}
          {page === 'members' && (
            <>
              {members.map((m) => (
                <div className="member" key={m.account}>
                  <span>
                    {m.name}
                    <small>
                      {roles[m.role]} · {new Date(m.joined).toLocaleString('zh-CN')}
                    </small>
                  </span>
                  {m.role !== 'owner' && (
                    <button
                      onClick={() =>
                        run(async () => {
                          if (confirm('解除绑定后，对方将无法继续访问这份档案。确定解除？')) {
                            await request('revoke', profile.patient_id, { account: m.account })
                            await manage(profile)
                          }
                        })
                      }
                    >
                      解除绑定
                    </button>
                  )}
                </div>
              ))}
              {invite && (
                <div className="qr">
                  <strong>{roles[invite.role]}专用邀请码</strong>
                  <QRCodeSVG value={qrUrl} size={174} marginSize={2} />
                  <b>{invite.code}</b>
                  <button
                    onClick={() =>
                      run(async () => {
                        await navigator.clipboard.writeText(invite.code)
                        setCopied(true)
                      })
                    }
                  >
                    {copied ? <Check /> : <Copy />}
                    {copied ? '已复制' : '复制邀请码'}
                  </button>
                  <small>
                    请让{roles[invite.role]}扫码或输入邀请码。15
                    分钟内有效，只能用一次。重新生成会替换同类旧码。
                  </small>
                </div>
              )}
              {['elder', 'family'].map((role) => (
                <button
                  className={role === 'elder' ? 'primary' : 'bind'}
                  key={role}
                  onClick={() =>
                    run(async () => {
                      setCopied(false)
                      setInvite(await request('invite', profile.patient_id, { role }))
                    })
                  }
                >
                  {role === 'elder' ? <Smartphone /> : <Users />}
                  {role === 'elder' ? '绑定长辈设备' : '邀请其他家属'}
                </button>
              ))}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          {!auth && page !== 'home' && page !== 'loading' && (
            <button
              onClick={() => {
                setJoinAfter(false)
                go(signed ? 'home' : 'login')
              }}
            >
              返回{signed ? '我的家庭' : '登录'}
            </button>
          )}
        </fieldset>
        {!signed && (
          <footer>
            <ShieldCheck size={17} />
            家庭档案仅限已授权成员访问<a href="https://sycare-web.pages.dev/" target="_blank" rel="noopener">访问 SyCare 网站</a><a href="./trial/">体验内测版</a>
          </footer>
        )}
      </section>
    </main>
  )
}
