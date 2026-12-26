import { readFileSync } from 'node:fs'
import { parse } from 'csv-parse/sync'

const numbers = new Set(['age_years', 'systolic_mmhg', 'diastolic_mmhg', 'pulse_bpm', 'sleep_hours'])

function normalize(value, { header, column }) {
  if (header) return value
  if (!value) return null
  if (column === 'record_date') {
    // Excel 另存的 M/D/YY，不能依赖数据库或系统的日期格式。
    const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/)
    if (match) return `20${match[3]}-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}`
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw Error('无法识别记录日期')
  }
  if (numbers.has(column)) {
    if (!Number.isFinite(Number(value))) throw Error(`无效数值 ${column}`)
    return Number(value)
  }
  return column === 'is_synthetic' ? value.toLowerCase() === 'true' : value
}

export function readSeed() {
  const result = {}
  for (const table of ['patients', 'daily_checkins', 'medical_records']) {
    const data = readFileSync(new URL(`../../data/${table}.csv`, import.meta.url))
    const rows = parse(data, { columns: true, bom: true, skip_empty_lines: true, cast: normalize })
    if (!rows.length || rows.some(row => !row.is_synthetic || !/^SYN-\d{3}$/.test(row.patient_id))) {
      throw Error('仅允许导入标明为模拟资料的 SYN 档案')
    }
    result[table] = rows
  }
  return result
}
