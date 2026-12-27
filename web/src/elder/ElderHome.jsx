import { useState } from 'react'
import { Activity, Check, ChevronRight, Keyboard, Mic, Plus } from 'lucide-react'
import AssistantAvatar from './AssistantAvatar'
import Sheet from './Sheet'
import DailyCheck from './DailyCheck'
import './check.css'
import RecordSheet from './RecordSheet'
import { greetingWord, hasBloodPressure, localDate, todayHeading } from '../lib/format'
import { SYMPTOMS, SYMPTOM_KEY, formatValue, todayReading } from '../lib/items'

const sleep = { key: 'sleep', label: '睡眠', kind: 'sleep' }
const moods = ['很好', '一般', '不太好']

export default function ElderHome({ name, plan, setPlan, caregivers, setContacts, todayRow, slots, items, measurements, opening, saving, onToggleMed, onSave, onOpenChat, onSpeak }) {
  const [editing, setEditing] = useState(null)
  const [saveError, setSaveError] = useState('')
  const [picked, setPicked] = useState([])
  const today = localDate()
  const symptoms = measurements.filter(row => row.item_key === SYMPTOM_KEY && row.record_date === today)
  const first = items.find(item => item.kind === 'bp') || items[0]
  const others = items.filter(item => item !== first)
  const canTalk = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  const next = slots.find(slot => !slot.taken) || slots.at(-1)
  const current = slots.length === 1 ? next : null
  const taken = slots.filter(slot => slot.taken).length

  function close() {
    setEditing(null)
    setPicked([])
    setSaveError('')
  }

  async function save(entry) {
    const error = await onSave(entry)
    if (error) setSaveError('保存失败，请稍后重试。')
    else close()
  }

  function reading(item) {
    if (item.kind === 'bp') return hasBloodPressure(todayRow) ? todayRow.systolic_mmhg + ' / ' + todayRow.diastolic_mmhg : ''
    if (item.kind === 'sleep') return todayRow?.sleep_hours != null ? todayRow.sleep_hours + ' 小时' : ''
    const row = todayReading(measurements, item.key, today)
    return row ? formatValue(item, row.value_num) : ''
  }

  const actions = [
    ...(first ? [[first, first.kind === 'bp' ? null : Activity, '记' + first.label, reading(first), 'pulse']] : []),
    [sleep, null, '记睡眠', reading(sleep), 'moon'],
    ['mood', null, '记心情', todayRow?.mood_response, 'smile'],
    ['symptoms', null, '不舒服', symptoms.length ? '已记录' : '', 'health'],
  ]

  const actionGrid = (
      <div className="daily-actions">
        {actions.map(([target, Icon, label, status, color]) =>
          <button key={target.key || target} aria-label={status ? label + '，' + status : label} className={'daily-action ' + color} onClick={() => setEditing(target)}>
            {Icon ? <Icon aria-hidden="true" /> : <i className={`health-art ${color}`} aria-hidden="true"/>}
            <strong>{label}</strong>
            {status && <span><Check size={18}/>{status}</span>}
          </button>)}
      </div>
  )

  return (
    <main className="daily safety-home">
      <section className="morning">
        <div>
          <h1>{greetingWord()}，{name}！</h1>
          <time dateTime={today}>{todayHeading()}</time>
          <button className="speak-now" onClick={onSpeak}>
            {canTalk ? <Mic/> : <Keyboard/>}{canTalk ? '和小安说话' : '给小安打字'}
          </button>
        </div>
        <AssistantAvatar size={220}/>
      </section>
      {opening.urgent && <button className="urgent-note" onClick={onOpenChat}>{opening.text}</button>}
      <DailyCheck readings={measurements} save={onSave} plan={plan} setPlan={setPlan} caregivers={caregivers} setContacts={setContacts}/>
      {next && <section className={`medicine ${taken === slots.length ? 'taken' : ''}`} aria-label="用药打卡">
        <i className="dose-art" aria-hidden="true" />
        <div className="med-details">
          <div><span>{current ? '用药打卡' : '已打卡 ' + taken + '/' + slots.length}</span><time>{next.time}</time></div>
          <strong>{next.med.name}</strong> <span>{next.med.dose}</span>
        </div>
        {current ? <button className="check-medicine" aria-pressed={current.taken}
          onClick={() => current.taken ? setEditing({ undo: current }) : onToggleMed(current.id, true)}>
          {current.taken ? <><Check size={20}/>已吃</> : '吃过了'}
        </button> : <button className="check-medicine" onClick={() => setEditing('meds')}>看全部</button>}
      </section>}
      <div className="daily-title"><h2>健康记录</h2></div>
      <button className="open-journal" onClick={() => setEditing('journal')}>
        <Activity/>记录健康<ChevronRight/>
      </button>
      {actionGrid}
      {editing === 'journal' && <Sheet label="健康记录" onClose={close}>
        <h2>健康记录</h2>
        {actionGrid}
        <button className="elder-secondary" onClick={close}>返回</button>
      </Sheet>}
      {others.length > 0 && <button className="more-items" onClick={() => setEditing(others.length === 1 ? others[0] : 'more')}>
        <Plus />{others.length === 1 ? '记' + others[0].label : '更多记录项目'}<ChevronRight/>
      </button>}
      {editing?.kind && <RecordSheet item={editing} todayRow={todayRow} onSave={onSave} onClose={close} />}
      {editing === 'more' && <Sheet label="更多记录项目" onClose={close}>
        <h2>更多记录项目</h2>
        {others.map(item => <button key={item.key} className="sheet-choice" onClick={() => setEditing(item)}>
          {item.label}<span>{reading(item)}</span><ChevronRight/>
        </button>)}
        <button className="elder-secondary" onClick={close}>返回</button>
      </Sheet>}
      {editing === 'meds' && <Sheet label="今天的药" onClose={close}>
        <h2>今天的药</h2>
        {slots.map(slot => <button key={slot.id} className="sheet-choice" aria-pressed={slot.taken}
          onClick={() => slot.taken ? setEditing({ undo: slot }) : onToggleMed(slot.id, true)}>
          {slot.time} {slot.med.name} {slot.med.dose}<span>{slot.taken ? '已吃' : '吃过了'}</span>
        </button>)}
        <button className="elder-secondary" onClick={close}>完成</button>
      </Sheet>}
      {editing?.undo && <Sheet label="撤销打卡" onClose={close}>
        <h2>刚才点错了吗？</h2>
        <p>{editing.undo.time} 的{editing.undo.med.name}已打卡。</p>
        <button className="elder-primary" onClick={() => { onToggleMed(editing.undo.id, false); close() }}>撤销打卡</button>
        <button className="elder-secondary" onClick={close}>保留打卡</button>
      </Sheet>}
      {editing === 'mood' && <Sheet label="记心情" onClose={close}>
        <h2>今天心情怎么样？</h2>
        {moods.map(value => <button key={value} className="sheet-choice" disabled={saving}
          aria-pressed={todayRow?.mood_response === value} onClick={() => save({ fields: { mood_response: value } })}>
          {value}{todayRow?.mood_response === value && <Check/>}
        </button>)}
        {saveError && <p role="alert">{saveError}</p>}
        <button className="elder-secondary" onClick={close}>取消</button>
      </Sheet>}
      {editing === 'symptoms' && <Sheet label="记录不舒服" onClose={close}>
        <h2>哪里不舒服？</h2>
        <p className="emergency-note">胸口痛、喘不上气、说话不清、手脚突然没力气，请马上拨打 120。</p>
        {symptoms.length > 0 && <p>今天记了{symptoms.map(row => row.value_text).join('、')}</p>}
        <div className="symptom-grid">
          {SYMPTOMS.map(symptom => <button key={symptom} aria-pressed={picked.includes(symptom)}
            onClick={() => setPicked(current => current.includes(symptom) ? current.filter(value => value !== symptom) : [...current, symptom])}>
            {symptom}
          </button>)}
        </div>
        {saveError && <p role="alert">{saveError}</p>}
        <button className="elder-primary" disabled={saving || !picked.length} onClick={() => save({ symptoms: picked })}>
          {saving ? '正在保存…' : '记下来'}
        </button>
        <button className="elder-secondary" onClick={onOpenChat}>其他情况，告诉小安</button>
        <button className="elder-secondary" onClick={close}>返回</button>
      </Sheet>}
    </main>
  )
}
