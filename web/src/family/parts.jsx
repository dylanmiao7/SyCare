import { useState } from 'react'
import { HeartPulse } from 'lucide-react'
import { hasBloodPressure, shortDate, monthDay } from '../lib/format'
import { BP_RULES } from '../lib/assistant'

export function InlineEmpty({ text }) {
  return <div className="inline-empty">{text}</div>
}

export function Sections({ value, options, onChange }) {
  return <div className="segments no-print">
    {options.map((label, index) =>
      <button key={label} aria-pressed={index === value} onClick={() => onChange(index)}>{label}</button>)}
  </div>
}

// 横坐标是最近七条记录。缺测的日期保留空位，不插值。
export function BloodPressureChart({ rows }) {
  const [date, setDate] = useState('')
  const days = rows.slice().reverse()
  const values = days.filter(hasBloodPressure)
  const selected = days.find(row => row.record_date === date) || values.at(-1)
  if (!selected) return <div className="panel"><InlineEmpty text="最近还没有完整的血压读数" /></div>
  const high = BP_RULES.highSystolic
  const max = Math.max(high, ...values.map(row => row.systolic_mmhg)) + 12
  const min = Math.min(high, ...values.map(row => row.diastolic_mmhg)) - 14
  const y = value => 96 * (max - value) / (max - min)
  const x = i => 300 * (i + .5) / days.length
  const measured = hasBloodPressure(selected)
  return <section className="bp-chart" aria-label="最近血压">
    <div className="bp-title"><HeartPulse/>血压趋势 <span>{monthDay(selected.record_date)}</span></div>
    <div className="bp-numbers" aria-live="polite">
      <strong>{measured ? <>{selected.systolic_mmhg}<b>/</b>{selected.diastolic_mmhg}</> : '未测'}</strong>
      {measured && <small>mmHg</small>}
      <div className="bp-key"><span>高压</span><span>低压</span></div>
    </div>
    <div className="bp-plot">
      <svg viewBox="0 0 300 96" preserveAspectRatio="none" aria-hidden="true">
        <path d={`M0 ${y(high)}H300`} stroke="#fff" strokeOpacity=".54" strokeDasharray="4 4"/>
        {['systolic_mmhg','diastolic_mmhg'].map((field, j) => {
          const color = j ? '#80ffe3' : '#fff'
          const path = days.map((row, i) => !hasBloodPressure(row) ? '' :
            `${i && hasBloodPressure(days[i-1]) ? 'L' : 'M'}${x(i)} ${y(row[field])}`).join(' ')
          return <g key={field}>
            <path d={path} fill="none" stroke={color} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round"/>
            {days.map((row,i) => hasBloodPressure(row) &&
              <circle key={row.record_date} cx={x(i)} cy={y(row[field])} r={selected === row ? 4.6 : 3} fill="#345aca" stroke={color} strokeWidth="2.3"/>)}
          </g>
        })}
      </svg>
      <div className="bp-dates">{days.map(row =>
        <button key={row.record_date} onClick={() => setDate(row.record_date)} aria-pressed={selected === row}
          aria-label={monthDay(row.record_date) + (hasBloodPressure(row) ? ` 高压${row.systolic_mmhg} 低压${row.diastolic_mmhg}` : ' 未测')}>
          <span>{shortDate(row.record_date)}</span>
        </button>)}</div>
    </div>
    <small>最近 {rows.length} 条记录 · 虚线为高压 {high}</small>
  </section>
}
