import { useState } from 'react'
import { CircleCheck, HeartPulse, Moon, Smile, MessageCircle, Activity, StickyNote, CalendarDays, ChevronLeft, ChevronRight, Users, Bell } from 'lucide-react'
import { hasBloodPressure, localDate, monthDay, shortDate } from '../lib/format'
import { SYMPTOM_KEY, formatValue } from '../lib/items'
import Sheet from './Sheet'
import NotifyCard from './NotifyCard'

const symbols = { 报平安: CircleCheck, 血压: HeartPulse, 睡眠: Moon, 心情: Smile, 备注: StickyNote, 想聊聊: MessageCircle }

export default function ElderHistory({ onToday, checkins, items, measurements, notifyStatus, onEnableNotifications, onOpenFamily }) {
  const [selected, setSelected] = useState('')
  const [notifications, setNotifications] = useState(false)

  function linesFor(date) {
    const row = checkins.find((checkin) => checkin.record_date === date)
    const ofDay = measurements.filter((measurement) => measurement.record_date === date)
    const lines = []
    const safe = ofDay.find(item => item.item_key === 'daily_safe')
    if (safe) lines.push(['报平安', safe.value_text + ' 已记录'])
    if (hasBloodPressure(row)) lines.push(['血压', `${row.systolic_mmhg} / ${row.diastolic_mmhg}${row.pulse_bpm ? `，心跳 ${row.pulse_bpm}` : ''}`])
    items.filter((item) => item.kind === 'number').forEach((item) => {
      const readings = ofDay.filter((measurement) => measurement.item_key === item.key && measurement.value_num != null)
      if (readings.length) lines.push([item.label, readings.map((reading) => `${reading.value_text ? `${reading.value_text} ` : ''}${formatValue(item, reading.value_num)}`).join('；')])
    })
    if (row?.sleep_hours != null) lines.push(['睡眠', `${row.sleep_hours} 小时`])
    if (row?.mood_response && row.mood_response !== '跳过') lines.push(['心情', row.mood_response])
    const symptoms = [...new Set(ofDay.filter((measurement) => measurement.item_key === SYMPTOM_KEY).flatMap((measurement) => measurement.value_text.split('、')))]
    if (symptoms.length) lines.push(['不舒服', symptoms.join('、')])
    if (row?.self_report_note) lines.push(['备注', row.self_report_note])
    if (row?.wants_to_talk === '愿意') lines.push(['想聊聊', '愿意'])
    return lines
  }

  const dates = [...new Set([...checkins, ...measurements].map(row => row.record_date))]
    .sort().reverse()
  const date = dates.includes(selected) ? selected : dates[0]
  const index = dates.indexOf(date)
  const start = Math.max(0, Math.min(index - 2, dates.length - 5))
  const visibleDates = dates.slice(start, start + 5).reverse()
  const lines = date ? linesFor(date) : []
  const label = value => value === localDate() ? '今天' : value.slice(0, 4) + '年' + monthDay(value)

  return (
    <main className="records">
      <h1>我的记录</h1>
      {date ? <section className="record-page">
        <label className="record-date">
          <CalendarDays/>{label(date)}<ChevronRight/>
          <select value={date} aria-label="选择记录日期" onChange={event => setSelected(event.target.value)}>
            {dates.map(day => <option key={day} value={day}>{label(day)}</option>)}
          </select>
        </label>
        {dates.length > 1 && <div className="date-strip" role="group" aria-label="已记录的日期">
          {visibleDates.map(day => <button key={day} aria-pressed={day === date} aria-label={label(day)} onClick={() => setSelected(day)}>
            <small>{day === localDate() ? '今天' : '周' + '日一二三四五六'[new Date(day + 'T12:00:00').getDay()]}</small>
            {shortDate(day)}
          </button>)}
        </div>}
        <dl aria-live="polite">
          {lines.map(([key, value]) => {
            const Icon = symbols[key] || Activity
            return <div key={key}><dt><Icon size={21}/>{key}</dt><dd>{value}</dd></div>
          })}
        </dl>
        {!lines.length && <p>这天没有填写具体内容。</p>}
        <div className="paging">
          <button disabled={index >= dates.length - 1} onClick={() => setSelected(dates[index + 1])}><ChevronLeft/>上一条</button>
          <button disabled={index <= 0} onClick={() => setSelected(dates[index - 1])}>下一条<ChevronRight/></button>
        </div>
      </section> : <button className="elder-primary" onClick={onToday}>记下今天的情况</button>}
      <section className="record-options">
        {notifyStatus !== 'granted' && notifyStatus !== 'trial' && <button onClick={() => setNotifications(true)}><Bell/>打开提醒<ChevronRight/></button>}
        {onOpenFamily && <button onClick={onOpenFamily}><Users/>照护模式<ChevronRight/></button>}
      </section>
      {notifications && <Sheet label="提醒设置" onClose={() => setNotifications(false)}>
        {notifyStatus === 'granted' ? <h2>提醒已打开</h2> : <NotifyCard status={notifyStatus} onEnable={onEnableNotifications} />}
        <button className="elder-secondary" onClick={() => setNotifications(false)}>返回</button>
      </Sheet>}
    </main>
  )
}
