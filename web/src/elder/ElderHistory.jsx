import { useState } from 'react'
import { CalendarDays, ChevronRight, Users, Check, Plus } from 'lucide-react'
import { hasBloodPressure, localDate, monthDay } from '../lib/format'
import { SYMPTOM_KEY, formatValue } from '../lib/items'
import NotifyCard from './NotifyCard'

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

// "我的记录"：最近 7 天，大字列表，不用图表
export default function ElderHistory({ onToday, checkins, items, measurements, notifyStatus, onEnableNotifications, onOpenFamily }) {
  const [extra, setExtra] = useState(3)
  const days = [...Array(7)].map((_, index) => localDate(-index))

  const previous = [...new Set([...checkins, ...measurements].map(row => row.record_date))]
    .filter(date => date < days.at(-1) && linesFor(date).length).sort().reverse()

  function linesFor(date) {
    const row = checkins.find((checkin) => checkin.record_date === date)
    const ofDay = measurements.filter((measurement) => measurement.record_date === date)
    const lines = []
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

  const recorded = days.filter(date => linesFor(date).length)
  return (
    <div className="elder-home">
      <header className="history-header">
        <h1>我的记录</h1>
        <p><CalendarDays size={20} />最近 7 天 · {monthDay(days.at(-1))}至{monthDay(days[0])}</p>
      </header>
      <div className="history-layout">
      <div>
      <section className="elder-card week">
        <h2>近 7 天记录了 {recorded.length} 天</h2>
        <div className="week-strip">
          {days.slice().reverse().map(date => {
            const hasData = recorded.includes(date)
            const today = days[0] === date
            return <div key={date} className={hasData ? 'has-data' : ''} aria-current={today ? 'date' : undefined}>
              <span>{today ? '今天' : WEEKDAYS[new Date(date + 'T00:00:00').getDay()].slice(-1)}</span>
              <b>{Number(date.slice(-2))}</b>
              <i aria-label={hasData ? '有记录' : '未记录'}>{hasData && <Check size={16} strokeWidth={3}/>}</i>
            </div>
          })}
        </div>
        {!recorded.includes(days[0]) && <button className="elder-secondary" onClick={onToday}><Plus size={20}/>补上今天的记录</button>}
      </section>
      <section className="elder-card history-list">
      <h2 className="history-list-title">最近的记录</h2>
      {!recorded.length && !previous.length && <p className="elder-empty">还没有记录，记下第一条后就能在这里看到。</p>}
      {[...recorded, ...previous.slice(0, extra)].map(date => {
        const index = days.indexOf(date)
        const lines = linesFor(date)
        return (
          <section className="history-day" key={date}>
            <h2>{index === 0 ? '今天' : index === 1 ? '昨天' : monthDay(date)}<small>{WEEKDAYS[new Date(`${date}T00:00:00`).getDay()]}</small></h2>
            <dl>
                {lines.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          </section>
        )
      })}
      {extra < previous.length && <button className="elder-secondary" onClick={() => setExtra(extra + 7)}>查看更早的记录</button>}
      </section>
      </div>
      <aside>
      {notifyStatus !== 'granted' && <NotifyCard status={notifyStatus} onEnable={onEnableNotifications} />}
      <section className="elder-card caregiver-entry">
        <p>家人或医生要查看、设置时，请他们点这里。</p>
        <button onClick={onOpenFamily}><Users />照护模式 <ChevronRight /></button>
      </section>
      </aside>
      </div>
    </div>
  )
}
