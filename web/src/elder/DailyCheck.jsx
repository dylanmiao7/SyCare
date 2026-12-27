import { useEffect, useRef, useState } from 'react'
import { Check, Clock3, Phone, MessageCircle, ChevronRight } from 'lucide-react'
import Sheet from './Sheet'
import { localDate } from '../lib/format'
import { trial } from '../lib/trial'

const clock = () => new Date().toTimeString().slice(0,5)
export default function DailyCheck({ readings, save, plan, setPlan, caregivers, setContacts }) {
  const [minute, setMinute] = useState(clock)
  const [sheet, setSheet] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  useEffect(() => {
    const tick = () => setMinute(clock())
    const timer = setInterval(tick, 15000)
    document.addEventListener('visibilitychange', tick)
    return () => {clearInterval(timer); document.removeEventListener('visibilitychange', tick)}
  }, [])
  const time = plan?.safetyTime || '09:00'
  const contacts = caregivers.map(person => ({
    ...person, phone: String(person.phone || '').replace(/[ ()-]/g,'')
  })).filter(person => /^\+?\d{5,18}$/.test(person.phone))
  const done = readings.find(row => row.record_date === localDate() && row.item_key === 'daily_safe')
  const close = () => {setSheet(''); setError('')}
  async function submit() {
    if (lock.current || done) return
    lock.current = true
    setPending(true)
    setError('')
    try {
      const failure = await save({ measures: [{item:{key:'daily_safe', label:'报平安'},value:null,tag:clock()}] })
      if (failure) setError('没有保存成功，请再试一次。')
    } finally {
      lock.current = false
      setPending(false)
    }
  }
  async function update(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      if (sheet === 'time') {
        await setPlan({...plan, safetyTime:data.get('time')})
      } else {
        const phone = data.get('phone').trim()
        if (contacts.some(person => person.phone === phone)) {
          setError('这个号码已经保存了。')
          return
        }
        const name = data.get('name').trim() || '家人'
        await setContacts([...caregivers, { id: crypto.randomUUID(), name, phone, relation: '' }])
      }
      if (sheet === 'add') setSheet('contact')
      else close()
    } catch { setError('未能保存，请检查网络后再试。') }
    finally { setPending(false) }
  }
  return <section className="peace" aria-label="每日报平安">
    <div className="peace-time">
      <strong>{done ? '今天已报平安' : minute >= time ? '今天还没报平安' : '今天报个平安吧'}</strong>
      <button onClick={()=>setSheet('time')} aria-label={'每日约定时间 ' + time}><Clock3 size={19}/>{time}<ChevronRight size={16}/></button>
    </div>
    <button className={'safe-tap'+(done?' confirmed':'')} disabled={pending || !!done} onClick={submit}>
      <span><Check strokeWidth={3.2}/></span>
      {done ? '已记录 · ' + done.value_text : pending ? '正在保存…' : '我平安'}
    </button>
    <div className="safe-feedback" role="status">{error && !sheet ? error : done ? '已保存，未自动发送短信' : '仅记录，暂不自动通知家人'}</div>
    <button className="reach" onClick={()=>setSheet(contacts.length || !setContacts ? 'contact' : 'add')}><Phone size={20}/>联系家人<ChevronRight size={19}/></button>
    {sheet && <Sheet label="报平安设置" onClose={close}>
      {sheet==='contact' ? <>
        <h2>联系家人</h2>
        {!contacts.length && <p>还没有设置家人的电话。</p>}
        {contacts.map(person => <div key={person.id}>
          <p>{person.name || '家人'} · {person.phone}</p>
          {!trial && <div className="reach-links">
            <a href={'tel:'+person.phone}><Phone/>打电话</a>
            <a href={'sms:'+person.phone}><MessageCircle/>写短信</a>
          </div>}
        </div>)}
        <p className="sheet-hint">{trial ? '演示不会拨号或发送短信。' : '请在手机上确认拨号或发送短信。'}未按时报平安时，系统不会自动联系家人。</p>
        {setContacts && <button className="elder-primary" onClick={()=>setSheet('add')}>添加联系人</button>}
      </> : sheet === 'add' ? <>
        <h2>添加家人</h2>
        <form className="peace-form" onSubmit={update}>
          <label>称呼<input name="name" placeholder="例如，女儿" maxLength={24} autoComplete="off"/></label>
          <label>联系电话<input type="tel" name="phone" required placeholder="家人的电话号码" pattern="[+]?[0-9]{5,18}" maxLength={19} autoComplete="off"/></label>
          <p className="sheet-hint">{trial ? '请只使用虚构信息。' : '请先征得家人同意。'}可在照护模式的「照护人」中修改或删除。家人不用安装 App。</p>
          {error && <p role="alert">{error}</p>}
          <button className="elder-primary" disabled={pending}>保存联系人</button>
        </form>
      </> : <>
        <h2>每日报平安</h2>
        {setPlan ? <form className="peace-form" onSubmit={update}>
          <label>每天约定时间<input type="time" name="time" required defaultValue={time}/></label>
          <p className="sheet-hint">到点后首页会显示提醒。关闭 App 后可能收不到提醒。不会自动发短信。</p>
          {error && <p role="alert">{error}</p>}
          <button className="elder-primary" disabled={pending}>保存设置</button>
        </form> : <p>每天约定 {time} 报平安。到点后在首页提示，目前不会自动发送短信。</p>}
      </>}
      <button className="elder-secondary" onClick={close}>返回</button>
    </Sheet>}
  </section>
}
