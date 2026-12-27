import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { trial, showcase, resetTrial } from './lib/trial'
import { request } from './lib/api'
import { BookOpen, ChevronDown, House, MessageCircleMore } from 'lucide-react'
import Sheet from './elder/Sheet'
import Portrait from './elder/Portrait'
import VoiceSettings from './elder/VoiceSettings'
import { displayPatientName, localDate } from './lib/format'
import { ASSISTANT_NAME, openingLine } from './lib/assistant'
import {
  addReminderLog, getAutoSpeak, saveAutoSpeak, getVoiceSettings, saveVoiceSettings, getCaregivers, getContactLog, getDoctorQuestions, getItemConfig, getLastChatDate, getMedLog, getMedications, getReminderLog, getReminderSettings,
  getSmsOutbox, getSmsSettings, getVisitDate, medSlots, queueSms,
  saveCaregivers, saveContactLog, saveDoctorQuestions, saveItemConfig, saveLastChatDate, saveMedications, savePhoto, saveReminderSettings, saveDailySetting, saveSmsSettings,
  saveVisitDate, setMedTaken,
} from './lib/localStore'
import { dueReminders, inQuietHours, nextReminder } from './lib/reminders'
import { isStandalone, notificationStatus, onNotificationClick, registerServiceWorker, requestNotifications, showNotification } from './lib/notify'
import { markRecordVerified, saveMeasurement, savePhotoRecord, saveTextRecord, saveTodayCheckin } from './lib/records'
import { SYMPTOM_KEY, resolveItems } from './lib/items'
import ElderHome from './elder/ElderHome'
import ElderHistory from './elder/ElderHistory'
import ElderChat from './elder/ElderChat'
import FamilyMode from './family/FamilyMode'

const brandIcon = document.querySelector('link[rel="icon"]')?.href

function App({ selected, onManage, onLogout }) {
  const [mode, setMode] = useState('elder')
  // 首页直接记录，切换到其他页面时保留对话。
  const [elderPage, setElderPage] = useState('today')
  const [profile, setProfile] = useState(false)
  const [installed, setInstalled] = useState(isStandalone)
  const [showInstall, setShowInstall] = useState(false)
  const [installPrompt, setInstallPrompt] = useState(null)
  useEffect(() => {
    const ready = event => {
      event.preventDefault()
      setInstallPrompt(event)
    }
    const clear = () => { setInstallPrompt(null); setInstalled(true); setShowInstall(false) }
    window.addEventListener('beforeinstallprompt', ready)
    window.addEventListener('appinstalled', clear)
    return () => {
      window.removeEventListener('beforeinstallprompt', ready)
      window.removeEventListener('appinstalled', clear)
    }
  }, [])
  const chat = useRef(null)
  const page = useRef(null)
  function showPage(id) {
    setElderPage(id)
    if (id === 'chat') setReminderBanner(null)
  }
  useEffect(() => {
    if (!showcase || window.parent === window) return
    function navigate(event) {
      if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== 'sycare:view') return
      const view = event.data.view
      if (!['today','chat','history','family'].includes(view)) return
      setProfile(false)
      setMode(view === 'family' ? 'family' : 'elder')
      showPage(view === 'family' ? 'history' : view)
    }
    window.addEventListener('message', navigate)
    window.parent.postMessage({ type: 'sycare:ready' }, location.origin)
    return () => window.removeEventListener('message', navigate)
  }, [])
  useEffect(() => {
    if (showcase && window.parent !== window)
      window.parent.postMessage({ type: 'sycare:active', view: mode === 'family' ? mode : elderPage }, location.origin)
  }, [mode, elderPage])
  // 这位老人的记录读完后才开始对话，小安的开场白才准确
  const [loadedPatientId, setLoadedPatientId] = useState('')
  const [patient, setPatient] = useState(null)
  const patientId = patient?.patient_id || ''
  const [checkins, setCheckins] = useState([])
  const [records, setRecords] = useState([])
  const [measurements, setMeasurements] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // 演示版保存在本机浏览器里的内容
  const [meds, setMeds] = useState([])
  const [itemConfig, setItemConfig] = useState([])
  const [medLog, setMedLog] = useState({})
  const [visitDate, setVisitDate] = useState('')
  const [questions, setQuestions] = useState([])
  const [sms, setSms] = useState({ notifyFamily: false })
  const [outbox, setOutbox] = useState([])
  const [caregivers, setCaregivers] = useState([])
  const [contactLog, setContactLog] = useState([])
  const [reminderSettings, setReminderSettings] = useState(null)
  const [reminderLog, setReminderLog] = useState([])
  const [reminder, setReminder] = useState(null)
  const [reminderBanner, setReminderBanner] = useState(null)
  const [notifyStatus, setNotifyStatus] = useState(notificationStatus)

  const [today, setToday] = useState(localDate)
  useEffect(() => {
    const updateDay = () => setToday(localDate())
    const timer = setInterval(updateDay, 15000)
    document.addEventListener('visibilitychange', updateDay)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', updateDay)
    }
  }, [])
  const todayRow = useMemo(() => checkins.find((row) => row.record_date === today) || null, [checkins, today])
  const items = useMemo(() => resolveItems(itemConfig), [itemConfig])
  const slots = useMemo(() => medSlots(meds).map((slot) => ({ ...slot, taken: Boolean(medLog[slot.id]) })), [meds, medLog])

  const [autoSpeak, setAutoSpeak] = useState(getAutoSpeak)
  const [speech, setSpeech] = useState(getVoiceSettings)
  const activePatient = useRef('')
  const loadPatients = useCallback(async () => {
    try {
      setPatient(trial ? (await request('patients'))[0] : selected)
    } catch {
      setError('暂时打不开长辈档案，请检查网络后重试。')
    } finally {
      setLoading(false)
    }
  }, [selected])

  const loadPatientData = useCallback(async (id) => {
    if (!id || activePatient.current !== id) return
    try {
      const data = await request('data', id)
      if (activePatient.current !== id) return
      setCheckins(data.checkins)
      setRecords(data.records)
      setMeasurements(data.measurements)
      setLoadedPatientId(id)
    } catch {
      if (activePatient.current === id) setError('暂时无法读取记录，请检查网络后重试。')
    }
  }, [])

  useEffect(() => { loadPatients() }, [loadPatients])
  useEffect(() => {
    activePatient.current = patientId
    loadPatientData(patientId)
  }, [patientId, loadPatientData, today])
  useEffect(() => { page.current?.scrollTo(0, 0); window.scrollTo(0, 0) }, [elderPage, mode])

  useEffect(() => {
    if (!patient) return
    setMeds(getMedications(patient))
    setItemConfig(getItemConfig(patient))
    setMedLog(getMedLog(patient.patient_id, today))
    setVisitDate(getVisitDate(patient.patient_id))
    setQuestions(getDoctorQuestions(patient.patient_id))
    setSms(getSmsSettings(patient.patient_id))
    setOutbox(getSmsOutbox(patient.patient_id))
    setCaregivers(getCaregivers(patient))
    setContactLog(getContactLog(patient.patient_id))
    setReminderSettings(getReminderSettings(patient.patient_id))
    setReminderLog(getReminderLog(patient.patient_id, today))
  }, [patient, today])

  // 已经允许过通知，就启动 service worker；点通知回到"问小安"
  useEffect(() => {
    if (notificationStatus() === 'granted') registerServiceWorker()
    return onNotificationClick(key => { setMode('elder'); setElderPage(key === 'daily_safe' ? 'today' : 'chat'); setReminderBanner(null) })
  }, [])

  // 主动提醒：打开时、每分钟、切回网页时，按规则看看有没有该说的话
  const reminderCheck = useRef(() => {})
  reminderCheck.current = () => {
    if (trial || !patient || !reminderSettings || loadedPatientId !== patientId || inQuietHours(reminderSettings)) return
    const due = dueReminders({ checkins, measurements, items, safetyTime: reminderSettings?.safetyTime, lastChatDate: getLastChatDate(patient.patient_id) })
    const next = nextReminder(due, reminderSettings, getReminderLog(patient.patient_id, today))
    if (!next) return
    setReminderLog(addReminderLog(patient.patient_id, today, { key: next.key, title: next.title, at: new Date().toISOString() }))
    if (next.key === 'daily_safe') {
      if (document.hidden) showNotification({ title: next.title, body: next.text, key: next.key })
      else if (elderPage !== 'today') setReminder({ ...next, id: Date.now() })
      return
    }
    setReminder({ ...next, id: Date.now() })
    // 网页在后台：弹系统通知。网页开着但不在"问小安"：页面上方显示一条，点了去听
    if (document.hidden) showNotification({ title: next.title, body: next.text, key: next.key })
    else if (elderPage !== 'chat') setReminderBanner(next)
  }

  useEffect(() => {
    const run = () => reminderCheck.current()
    // 切回网页时马上看一次；切走（包括关网页、刷新）时不看，免得提醒还没人看到就算发过了
    const onVisible = () => { if (!document.hidden) run() }
    run()
    const timer = setInterval(run, 60 * 1000)
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [loadedPatientId, patientId, checkins, measurements, reminderSettings])

  async function enableNotifications() {
    const result = await requestNotifications()
    setNotifyStatus(result)
    return result
  }

  // tag 每次不同，免得系统把同一条"试一下"合并掉不再弹出
  function testNotification() {
    return showNotification({ title: '试一下', body: '提醒已经打开了。以后有需要的时候，小安会这样提醒您。', key: `test-${Date.now()}` })
  }

  function changeReminderSettings(next) {
    saveReminderSettings(patient.patient_id, next)
    setReminderSettings(next)
  }

  function markChatted() {
    if (getLastChatDate(patient.patient_id) !== today) saveLastChatDate(patient.patient_id, today)
  }

  const opening = useMemo(
    () => (patient ? openingLine({ patient, todayRow, slots, visitDate, questions, today, items, measurements }) : { bubble: '', text: '' }),
    [patient, todayRow, slots, visitDate, questions, today, items, measurements],
  )

  const clearAlerts = () => { setError(''); setNotice('') }

  function toggleMed(slotId, taken) {
    setMedLog({ ...setMedTaken(patient.patient_id, today, slotId, taken) })
  }

  // 对话里说"药吃过了"：给已经到点、还没打卡的药打卡；都没到点就给下一次打卡
  function markDueMedsTaken() {
    const now = new Date()
    const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const open = slots.filter((slot) => !slot.taken)
    const due = open.filter((slot) => slot.time <= clock)
    const targets = due.length ? due : open.slice(0, 1)
    let log = medLog
    targets.forEach((slot) => { log = setMedTaken(patient.patient_id, today, slot.id, true) })
    setMedLog({ ...log })
    return targets.map((slot) => `${slot.time} ${slot.med.name}`)
  }

  // 首页直接填写和跟小安说，都走这里保存。
  // 血压、睡眠、心情存每日记录；其他项目和"哪里不舒服"每次存一行
  async function saveEntry({ fields = {}, measures = [], symptoms = [] }) {
    setSaving(true)
    let saveError = null
    if (Object.keys(fields).length) saveError = await saveTodayCheckin(patient, fields)
    for (const { item, value, tag } of measures) {
      if (saveError) break
      saveError = await saveMeasurement(patient, { key: item.key, label: item.label, unit: item.unit, value, text: tag || null })
    }
    if (!saveError && symptoms.length) {
      saveError = await saveMeasurement(patient, { key: SYMPTOM_KEY, label: '哪里不舒服', text: symptoms.join('、') })
    }
    // The write is acknowledged even if the subsequent refresh fails.
    const safe = measures.find(m => m.item.key === 'daily_safe')
    if (safe && !saveError) {
      setMeasurements(rows => [{ item_key: 'daily_safe', record_date: today, value_text: safe.tag }, ...rows])
    }
    await loadPatientData(patient.patient_id)
    setSaving(false)
    return saveError
  }

  async function savePhotoUpload(photo) {
    const { error: saveError, recordId } = await savePhotoRecord(patient, { recordType: photo.type, recordDate: photo.date, dataUrl: photo.dataUrl })
    if (saveError) return saveError
    if (!savePhoto(recordId, photo.dataUrl)) setNotice('病历已保存，但这台设备空间不够，原图没有存下来。')
    if (trial && photo.type === '处方' && sms.notifyFamily) {
      queueSms(patient.patient_id, `${displayPatientName(patient.display_name)}上传了一张新处方，请帮忙确认用药清单。`)
      setOutbox(getSmsOutbox(patient.patient_id))
    }
    await loadPatientData(patient.patient_id)
    return null
  }

  function addDoctorQuestion(text) {
    const next = [...questions, { id: crypto.randomUUID(), text, date: today }]
    saveDoctorQuestions(patient.patient_id, next)
    setQuestions(next)
  }

  function changeQuestions(next) {
    saveDoctorQuestions(patient.patient_id, next)
    setQuestions(next)
  }

  async function verifyRecord(record) {
    setSaving(true)
    const saveError = await markRecordVerified(record)
    setSaving(false)
    if (saveError) { setError(`没有标记成功：${saveError.message}`); return }
    setNotice('已标为已核对。')
    await loadPatientData(patient.patient_id)
  }

  async function addTextRecord(form) {
    setSaving(true)
    const saveError = await saveTextRecord(patient, form)
    setSaving(false)
    if (saveError) { setError(`保存病历失败：${saveError.message}`); return false }
    setNotice('病历文字已保存。')
    await loadPatientData(patient.patient_id)
    return true
  }

  function changeMeds(next) {
    saveMedications(patient.patient_id, next)
    setMeds(next)
    setNotice('用药清单已更新，老人的"今天"页会同步显示。')
  }

  function changeItems(next) {
    saveItemConfig(patient.patient_id, next)
    setItemConfig(next)
    setNotice('记录项目已更新，老人的"今天"页会同步显示。')
  }

  function changeVisitDate(date) {
    saveVisitDate(patient.patient_id, date)
    setVisitDate(date)
  }

  function changeCaregivers(next) {
    saveCaregivers(patient.patient_id, next)
    setCaregivers(next)
  }

  function changeContactLog(next) {
    saveContactLog(patient.patient_id, next)
    setContactLog(next)
  }

  function changeSms(next) {
    saveSmsSettings(patient.patient_id, next)
    setSms(next)
  }

  function queueDemoSms(text, skip) {
    if (skip) { setNotice(text); return }
    queueSms(patient.patient_id, text)
    setOutbox(getSmsOutbox(patient.patient_id))
  }

  if (loading) {
    return <div className="elder-status"><span className="spinner" /><p>正在打开，请稍候…</p></div>
  }

  if (!patient) {
    return (
      <div className="elder-status">
        <p>{error || '还没有长辈档案。'}</p>
        <button className="elder-primary" onClick={() => { setLoading(true); setError(''); loadPatients() }}>再试一次</button>
      </div>
    )
  }

  if (loadedPatientId !== patientId) {
    return <div className="elder-status">
      {error ? <><p role="alert">{error}</p><button className="elder-primary" onClick={() => { clearAlerts(); loadPatientData(patientId) }}>再试一次</button></>
        : <><span className="spinner" /><p>正在打开记录…</p></>}
    </div>
  }

  if (mode === 'family' && selected?.role !== 'elder') {
    return (
      <FamilyMode onManage={onManage}
        patient={patient}
        checkins={checkins}
        records={records}
        saving={saving}
        error={error}
        notice={notice}
        clearAlerts={clearAlerts}
        onExit={() => { setMode('elder'); clearAlerts() }}
        onVerify={verifyRecord}
        onAddTextRecord={addTextRecord}
        meds={meds}
        slots={slots}
        items={items}
        itemConfig={itemConfig}
        onItemsChange={changeItems}
        measurements={measurements}
        onMedsChange={changeMeds}
        visitDate={visitDate}
        onVisitDateChange={changeVisitDate}
        questions={questions}
        onQuestionsChange={changeQuestions}
        sms={sms}
        onSmsChange={changeSms}
        outbox={outbox}
        onQueueSms={queueDemoSms}
        caregivers={caregivers}
        onCaregiversChange={changeCaregivers}
        contactLog={contactLog}
        onContactLogChange={changeContactLog}
        reminderSettings={reminderSettings}
        onReminderSettingsChange={changeReminderSettings}
        reminderLog={reminderLog}
        reminderPreview={dueReminders({ checkins, measurements, items, safetyTime: reminderSettings?.safetyTime, lastChatDate: getLastChatDate(patient.patient_id) })}
        notifyStatus={notifyStatus}
        onEnableNotifications={enableNotifications}
        onTestNotification={testNotification}
      />
    )
  }

  return (
    <div className={`elder-shell page-${elderPage}`}>
      <header className="phone-header">
        <div className="app-brand"><img src={brandIcon} alt="" />SyCare</div>
        {elderPage === 'chat' ? <h1>问小安</h1> :
        <button className="my-profile" onClick={() => { setShowInstall(false); setProfile(true) }} aria-label="我的资料">
          <Portrait patient={patient} />
          {displayPatientName(patient.display_name)}<ChevronDown size={20}/>
        </button>}
        {trial && <small>演示</small>}
        <VoiceSettings auto={autoSpeak} settings={speech}
          onAuto={value => { saveAutoSpeak(value); setAutoSpeak(value) }}
          onChange={value => { saveVoiceSettings(value); setSpeech(value) }} />
      </header>
      {profile && showInstall && <Sheet label="添加到主屏幕" onClose={() => setShowInstall(false)}>
        <h2>添加到主屏幕</h2>
        <p><strong>苹果手机</strong><br/>用 Safari 打开，点“共享”，选择“添加到主屏幕”。如果看到“作为网页 App 打开”，请打开它，再点“添加”。</p>
        <p><strong>安卓手机</strong><br/>用 Chrome 打开，点右上角的三个点，选择“添加到主屏幕”，再点“安装”。</p>
        <p className="sheet-hint">在微信里打开时，请先选择“在浏览器打开”。</p>
        <button className="elder-primary" onClick={() => setProfile(false)}>知道了</button>
      </Sheet>}
      {profile && !showInstall && <Sheet label="我的资料" onClose={() => setProfile(false)}>
        <h2>我的资料</h2>
        {trial && <button className="elder-secondary" onClick={resetTrial}>重置演示</button>}
        {selected && <button className="elder-secondary" onClick={selected.role==='elder' ? onLogout : onManage}>
          {selected.role==='elder' ? '退出长辈设备' : '我的家庭'}
        </button>}
        <dl>
          <div><dt>年龄</dt><dd>{patient.age_years ? patient.age_years + ' 岁' : '未记录'}</dd></div>
          <div><dt>居住情况</dt><dd>{patient.living_arrangement || '未记录'}</dd></div>
          <div><dt>过敏情况</dt><dd>{patient.allergy_status || '未记录'}</dd></div>
          <div><dt>联系人</dt><dd>{caregivers.map(c => c.name).join('、') || patient.support_person || '未指定'}</dd></div>
          <div><dt>分享给家人</dt><dd>{patient.sharing_preference || '未记录'}</dd></div>
        </dl>
        {!showcase && !installed && <button className="elder-secondary" onClick={async () => {
          if (!installPrompt) { setShowInstall(true); return }
          setInstallPrompt(null)
          try { await installPrompt.prompt() }
          catch { setShowInstall(true) }
        }}>添加到主屏幕</button>}
        <button className="elder-primary" onClick={() => setProfile(false)}>关闭</button>
      </Sheet>}
      <div className="phone-page" ref={page}>
      {error && <div className="elder-alert" role="alert">{error}<button onClick={clearAlerts} aria-label="关闭提示">×</button></div>}
      {notice && <div className="elder-alert ok" role="status">{notice}<button onClick={clearAlerts} aria-label="关闭提示">×</button></div>}
      {elderPage === 'today' && (
        <ElderHome
          setContacts={selected?.role === 'elder' ? null : async next => {
            await saveDailySetting(patientId, 'caregivers', next)
            setCaregivers(next)
          }}
          plan={reminderSettings}
          caregivers={caregivers}
          setPlan={selected?.role === 'elder' ? null : async next => {
            await saveDailySetting(patientId, 'reminders', next)
            setReminderSettings(next)
          }}
          name={displayPatientName(patient.display_name)}
          todayRow={todayRow}
          slots={slots}
          items={items}
          measurements={measurements}
          opening={opening}
          saving={saving}
          onToggleMed={toggleMed}
          onSave={saveEntry}
          onOpenChat={() => showPage('chat')}
          onSpeak={() => { showPage('chat'); chat.current?.start() }}
        />
      )}
      {elderPage === 'history' && (
        <ElderHistory
          onToday={() => setElderPage('today')}
          checkins={checkins}
          items={items}
          measurements={measurements}
          notifyStatus={notifyStatus}
          onEnableNotifications={enableNotifications}
          onOpenFamily={selected?.role==='elder'?null:() => setMode('family')}
        />
      )}
      {loadedPatientId === patientId && (
        <ElderChat
          key={patientId}
          ref={chat}
          autoSpeak={autoSpeak}
          speech={speech}
          hidden={elderPage !== 'chat'}
          patient={patient}
          context={{ patient, checkins, records, todayRow, slots, items, measurements }}
          opening={opening}
          reminder={reminder}
          onChatted={markChatted}
          smsEnabled={trial && sms.notifyFamily}
          onSaveEntry={saveEntry}
          onMedsTaken={markDueMedsTaken}
          onSavePhoto={savePhotoUpload}
          onAddDoctorQuestion={addDoctorQuestion}
        />
      )}
      </div>
      <nav className="elder-tabs" aria-label="老人模式导航">
        {[
          ['today', '今天', House], ['chat', '问' + ASSISTANT_NAME, MessageCircleMore], ['history', '我的记录', BookOpen],
        ].map(([id, title, Icon]) => (
          <button key={id} aria-current={elderPage === id ? 'page' : undefined} onClick={() => showPage(id)}>
            <Icon aria-hidden="true" />{title}
            {id === 'chat' && reminderBanner && <i aria-label={reminderBanner.title} />}
          </button>
        ))}
      </nav>
    </div>
  )
}

export default App
