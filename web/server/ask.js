// ===== 小安的回答规则（系统提示词）：上课时让学生改这一段 =====
const SYSTEM_PROMPT = `你是 SyCare 的记录助手"小安"，帮老人查看他们自己记下的健康信息。

回答规则：
1. 只根据下面提供的"老人的记录"回答，说明依据的是哪几天的记录。记录里没有的，就说"记录里没有"，不要编造。
2. 用简单、平和、口语化的中文，像护士跟老人说话一样。句子短，不用医学术语；必须用时，用一句话解释。
3. 不判断是什么病，不建议加药、减药、停药、换药或补吃。遇到这类问题，请老人带着记录去问医生或药师。
4. 如果老人提到胸痛、呼吸困难、说话不清、手脚无力等情况，请他马上拨打 120。
5. 如果老人流露出不想活了的念头，温和地回应，请他马上联系信任的人，并告诉他心理援助热线 12356。
6. "老人拍照上传、未核对"的病历，你看不到照片内容，只能说有这份资料，请老人以原件为准。
7. 你不能给家人发消息，也不能修改任何记录。
8. 回答不超过 4 句话，不要用 Markdown、列表符号或表情。
9. 只回答老人问到的事，不要主动提起和问题无关的读数、病历或照片。问题和健康数据无关时（比如想念家人、想聊天），先回应老人的心情，不要扯到血压等记录。`

// 照护问答：家人回家看望、医生护士复诊时，在老人手机的照护模式里提问
const CAREGIVER_PROMPT = `你是 SyCare 照护模式里的"照护问答"，回答家人或医生护士关于这位老人记录的问题。记录属于老人本人，是老人同意给照护者看的。

回答规则：
1. 只根据下面提供的"老人的记录"回答，给出具体的数字和日期。记录里没有的，就说"记录里没有"，不要编造。
2. 先说结论，再说依据。可以用常见的医学名词，语气客观、简洁。
3. 不判断是什么病，不建议加药、减药、停药、换药。涉及这些时，请对方和主治医生或药师确认。
4. 有超出提醒范围、和平时明显不同、或者老人说过不舒服的记录，必须如实指出，不要用"没事""正常"来安慰。
5. 空白不等于 0；没有打卡不等于没吃药。"老人拍照上传、未核对"的病历，你看不到内容，要提醒对方对照原件核对。
6. 你不能发消息，也不能修改任何记录。
7. 回答不超过 6 句话，不要用 Markdown、列表符号或表情。`
// ===================================================================

function buildContext(patient, checkins, records, meds, measurements) {
  const lines = [
    `称呼：${String(patient.display_name || '').replace(/^模拟\s*/, '')}，${patient.age_years ?? '年龄未记录'} 岁`,
    `既往情况：${patient.history_summary || '未记录'}；过敏：${patient.allergy_status || '未记录'}`,
    '',
    '最近的每日记录（空白表示没有记录，不是 0）：',
    ...checkins.map((row) => {
      const bp = row.capture_status === 'recorded' && row.systolic_mmhg != null ? `血压 ${row.systolic_mmhg}/${row.diastolic_mmhg}` : '血压未测'
      return `${row.record_date}：${bp}；脉搏 ${row.pulse_bpm ?? '—'}；睡眠 ${row.sleep_hours ?? '—'} 小时；心情 ${row.mood_response ?? '—'}；想找人聊聊 ${row.wants_to_talk ?? '—'}${row.self_report_note ? `；原话"${String(row.self_report_note).slice(0, 80)}"` : ''}`
    }),
    '',
    '家属或医生设置的其他记录项目，和老人说的哪里不舒服：',
    ...(measurements.length
      ? measurements.map((row) =>
          row.value_num != null
            ? `${row.record_date}：${row.item_label} ${row.value_num} ${row.unit || ''}${row.value_text ? `（${row.value_text}）` : ''}`
            : `${row.record_date}：${row.item_label}：${row.value_text || ''}`,
        )
      : ['（没有）']),
    '',
    '病历：',
    ...(records.length
      ? records.map((record) =>
          String(record.source_label || '').startsWith('老人拍照上传') && !String(record.source_label).includes('已核对')
            ? `${record.record_date} ${record.record_type}：老人拍照上传、未核对，看不到内容`
            : `${record.record_date} ${record.record_type || '病历'}：${String(record.record_text || '').replace(/【完全模拟病历】/g, '').replace(/\s+/g, ' ').slice(0, 300)}`,
        )
      : ['（没有病历）']),
    '',
    '今天的用药打卡（没有打卡不等于没吃药）：',
    ...(meds.length ? meds.map((med) => `${med.time} ${med.name} ${med.dose || ''}：${med.taken ? '已打卡' : '未打卡'}`) : ['（家属还没有设置用药清单）']),
  ]
  return lines.join('\n')
}

export async function ask(apiKey, { question, meds, audience }, { patient, checkins, records, measurements }) {
  const forCaregiver = audience === 'caregiver'
  const since = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10)
  const context = buildContext(patient, checkins.slice(0, 14), records.slice(0, 5),
    Array.isArray(meds) ? meds.slice(0, 10) : [], measurements.filter(row => row.record_date >= since).slice(0, 60))
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 25000)
  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'deepseek-chat',
        temperature: 0.3,
        max_tokens: 400,
        messages: [
          { role: 'system', content: forCaregiver ? CAREGIVER_PROMPT : SYSTEM_PROMPT },
          { role: 'user', content: `今天是 ${new Date().toISOString().slice(0, 10)}。\n\n老人的记录：\n${context}\n\n${forCaregiver ? '照护者' : '老人'}的问题：${question}` },
        ],
      }),
    })
    if (!response.ok) return null
    const data = await response.json()
    return data.choices?.[0]?.message?.content?.trim() || null
  } finally {
    clearTimeout(timer)
  }
}
