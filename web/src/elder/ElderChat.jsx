import { useEffect, useRef, useState } from 'react'
import AssistantAvatar from './AssistantAvatar'
import { ASSISTANT_NAME, SAFETY_TEXT, describeFields, interpret, safetyAfterSave } from '../lib/assistant'
import { displayPatientName, greetingWord, todayHeading, hasBloodPressure, localDate, monthDay } from '../lib/format'
import { compressImage } from '../lib/records'
import { askAI } from '../lib/ai'
import { ChevronLeft, ChevronRight, Pill, MessageCircle, Keyboard, Mic, Play, Square, Send, Volume2 } from 'lucide-react'
import Shortcuts from './Shortcuts'
import { canRead, greetings, speak, stopVoice } from '../lib/voice'

const PHOTO_TYPES = ['门诊病历', '处方', '检查报告']

const speechRecognition = () => window.SpeechRecognition || window.webkitSpeechRecognition || null

const VOICE_ERRORS = {
  'no-speech': '我没听到声音，请再点一下，靠近手机说。',
  'audio-capture': '手机的麦克风好像用不了，您可以打字告诉我。',
  'not-allowed': '麦克风还没有打开。请在浏览器设置里允许使用麦克风，或者打字告诉我。',
  'service-not-allowed': '这个浏览器不能用语音，您可以打字告诉我。',
  network: '语音暂时连不上，您可以打字告诉我。',
}

// 语音条上显示的秒数：按每秒大约 4 个字估算
const voiceSeconds = (text) => Math.max(1, Math.ceil((text || '').length / 4))

let messageId = 0
const aiMessage = (text, extra = {}) => ({ id: ++messageId, from: 'ai', text, ...extra })
const myMessage = (text, extra = {}) => ({ id: ++messageId, from: 'me', text, ...extra })

export default function ElderChat({ autoSpeak, speech, onToday, hidden, patient, context, opening, reminder, smsEnabled, onSaveEntry, onMedsTaken, onSavePhoto, onAddDoctorQuestion, onChatted }) {
  const [messages, setMessages] = useState(() => [aiMessage(opening.text)])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState('')
  const [typing, setTyping] = useState(() => !speechRecognition())
  const textInput = useRef(null)
  const [pendingRecord, setPendingRecord] = useState(null)
  // 默认同时显示文字和语音，文字可以收起。
  const [voiceFailed, setVoiceFailed] = useState(false)
  const [playingId, setPlayingId] = useState(null)
  const [collapsed, setCollapsed] = useState(() => new Set())
  const [photo, setPhoto] = useState(null)
  const fileInput = useRef(null)
  const listEnd = useRef(null)
  const recognition = useRef(null)
  const speechUnlocked = useRef(false)
  const lastSpoken = useRef(messages[0]?.id)
  const sendRef = useRef(null)

  const [showWelcome, setShowWelcome] = useState(false)
  const hasChat = messages.slice(1).some(message => !message.proactive || message.tone)
  const welcome = showWelcome || !hasChat
  const topic = context.items.find(item => item.kind === 'bp' || !item.custom)?.label || '睡眠'
  const name = displayPatientName(patient.display_name)
  const medicine = opening.topic === 'medicine'
  const latest = messages.at(-1)
  const useReminder = latest.proactive && !hasChat && !context.todayRow && !opening.urgent &&
    !context.slots.some(slot => slot.taken) && !context.measurements.some(row => row.record_date === localDate())
  const intro = useReminder ? latest.text : opening.urgent ? opening.text :
    medicine ? greetings.chat : greetings[opening.topic] || opening.bubble
  const greetingVoice = { id: useReminder ? latest.id : messages[0].id, text: intro }
  const locked = busy || thinking || listening

  useEffect(() => {
    if (!hidden && !welcome) listEnd.current?.scrollIntoView({ block: 'end' })
  }, [messages, hidden, welcome, thinking, busy])

  useEffect(() => {
    if (!autoSpeak) setPlayingId(null)
  }, [autoSpeak])

  function typeMessage(prefix = '') {
    recognition.current?.abort()
    if (prefix) setInput(prefix)
    setTyping(true)
    requestAnimationFrame(() => textInput.current?.focus())
  }

  useEffect(() => {
    const pause = () => {
      recognition.current?.abort()
      stopVoice()
    }
    const onVisibility = () => { if (document.hidden) pause() }
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('sycare:voice-settings', pause)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener('sycare:voice-settings', pause)
      pause()
    }
  }, [])

  // 新回答自动读出来。开场白不读：有些手机要老人点过一下才允许发声
  useEffect(() => {
    const last = messages.at(-1)
    if (!last || last.from !== 'ai' || last.id === lastSpoken.current) return
    lastSpoken.current = last.id
    if (autoSpeak && !hidden && !document.hidden && last.text && !listening && !document.querySelector('dialog[open]')) {
      if (welcome && last.proactive && !speechUnlocked.current) return
      play(last)
    }
  }, [messages, autoSpeak, hidden])

  // 切到别的页面就停下来，不在背后说话或听
  useEffect(() => {
    if (!hidden) return
    recognition.current?.abort()
    stopVoice()
    setPlayingId(null)
  }, [hidden])

  function play(message) {
    stopVoice()
    setVoiceFailed(false)
    setPlayingId(message.id)
    speak(message.text, speech, failed => {
      setPlayingId(null)
      if (failed) setVoiceFailed(true)
    })
  }

  function togglePlay(message) {
    unlockSpeech()
    if (playingId === message.id) {
      stopVoice()
      setPlayingId(null)
    } else play(message)
  }

  const toggleText = (id) => setCollapsed((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  const add = (...items) => {
    setShowWelcome(false)
    setMessages(current => [...current, ...items])
  }

  // 在“今天”填写后同步开场白，已经开始的对话保留原文。
  useEffect(() => {
    if (hasChat || messages[0].text === opening.text) return
    setMessages(current => [{ ...current[0], text: opening.text }, ...current.slice(1)])
  }, [opening.text, hasChat, messages])

  // 小安主动说的话（规则判断出来的提醒），和普通回答一样会读出来
  const shownReminder = useRef(null)
  useEffect(() => {
    if (!reminder || reminder.id === shownReminder.current) return
    shownReminder.current = reminder.id
    add(aiMessage(reminder.text, { proactive: true, tone: reminder.key === 'bpTrend' ? 'caution' : '' }))
  }, [reminder])
  const closeRecordActions = () => setMessages((current) => current.map((message) => (message.actions?.some((action) => action.value === 'confirm-record') ? { ...message, done: true } : message)))
  const closeActions = (id) => setMessages((current) => current.map((message) => (message.id === id ? { ...message, done: true } : message)))

  function followUp(merged) {
    if (context.items.some((item) => item.kind === 'bp') && !hasBloodPressure(merged)) return '量了血压也可以告诉我。'
    if (!merged.mood_response) return '今天心情怎么样？'
    return '还有什么想说的，随时告诉我。'
  }

  function handleSend(text = input) {
    const value = text.trim()
    if (!value || busy || thinking) return
    stopVoice()
    setInput('')
    add(myMessage(value))
    onChatted?.()

    // 语音确认：老人说"对"或"不对"，和点按钮一样。必须整句就是确认，"对，我胸口痛"不算
    if (pendingRecord) {
      if (/^(不对|不是|错了|重说|重新说)[的了呀啊吧，。！!,\s]*$/.test(value)) {
        closeRecordActions()
        setPendingRecord(null)
        add(aiMessage('好的，请再说一遍。'))
        return
      }
      if (/^((对|是|没错|保存|好的?|嗯|可以)[的了呀啊吧，。！!,\s]*)+$/.test(value)) {
        closeRecordActions()
        confirmRecord()
        return
      }
    }

    const action = interpret(value, context)

    switch (action.type) {
      case 'emergency':
      case 'crisis':
        add(aiMessage(action.text, { tone: 'urgent' }))
        break
      case 'refuse':
        add(aiMessage(action.text, { actions: [{ label: '记下来，复诊时问医生', value: 'save-question', payload: value }] }))
        break
      case 'missed_med':
        add(aiMessage(action.text, { tone: 'caution' }))
        break
      case 'meds_taken': {
        const marked = onMedsTaken()
        add(aiMessage(marked.length ? `好的，已经帮您在"今天"页打卡：${marked.join('、')}。` : '今天到点的药都已经打过卡了。'))
        break
      }
      case 'doctor_question':
        onAddDoctorQuestion(action.question)
        add(aiMessage(`记下了："${action.question}"。复诊的时候，家人在照护模式的"复诊病历"里能看到，可以一起带给医生。`))
        break
      case 'ask_doctor_question':
        typeMessage('我想问医生：')
        add(aiMessage('好的，您想问医生什么？说"我想问医生"，后面接着说问题就行。'))
        break
      case 'photo':
        startPhoto()
        break
      case 'record': {
        closeRecordActions()
        const summary = describeFields(action.fields, action.measures, action.symptoms)
        setPendingRecord(action)
        if (action.check.implausible) {
          add(aiMessage(`${SAFETY_TEXT.implausible}我听到的是：${summary}。`, {
            tone: 'caution',
            actions: [{ label: '没错，保存', value: 'confirm-record' }, { label: '我重新说', value: 'redo-record' }],
          }))
        } else {
          add(aiMessage(`我记下了：${summary}。对吗？`, {
            actions: [{ label: '对，保存', value: 'confirm-record' }, { label: '不对，我重说', value: 'redo-record' }],
          }))
        }
        break
      }
      default:
        if (action.local) add(aiMessage(action.text, { sources: action.sources }))
        else answerWithAI(value, action)
    }
  }

  async function answerWithAI(question, fallback) {
    setThinking(true)
    const text = await askAI({ patientId: patient.patient_id, question, slots: context.slots })
    setThinking(false)
    add(text ? aiMessage(text) : aiMessage(fallback.text, { sources: fallback.sources }))
  }

  async function confirmRecord() {
    if (!pendingRecord) return
    setBusy(true)
    const error = await onSaveEntry(pendingRecord)
    setBusy(false)
    if (error) {
      add(aiMessage('没有保存成功，请检查网络后再试。', {
        tone: 'caution', actions: [{ label: '重试', value: 'confirm-record' }, { label: '取消', value: 'redo-record' }],
      }))
      return
    }
    const { fields, measures } = pendingRecord
    const merged = { ...context.todayRow, ...fields, capture_status: fields.systolic_mmhg != null ? 'recorded' : context.todayRow?.capture_status }
    setPendingRecord(null)
    const safety = safetyAfterSave(fields, measures)
    if (safety) add(aiMessage(`记好了。${safety.text}`, { tone: safety.tone }))
    else add(aiMessage(`记好了，谢谢您。${followUp(merged)}`))
  }

  function startPhoto() {
    add(aiMessage('好的，请把病历放平，光线亮一点，拍清楚整页。', { actions: [{ label: '拍照或选照片', value: 'pick-photo' }] }))
  }

  async function handleFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const dataUrl = await compressImage(file)
      setPhoto({ dataUrl })
      add(myMessage('', { image: dataUrl }))
      add(aiMessage('照片收到了。这是哪一种？', { actions: PHOTO_TYPES.map((type) => ({ label: type, value: 'photo-type', payload: type })) }))
    } catch {
      add(aiMessage('这张照片打不开，请换一张再试。', { tone: 'caution' }))
    }
  }

  function askPhotoDate(type) {
    setPhoto((current) => ({ ...current, type }))
    add(myMessage(type))
    add(aiMessage('是哪天看的？', {
      actions: [
        { label: '今天', value: 'photo-date', payload: localDate() },
        { label: '昨天', value: 'photo-date', payload: localDate(-1) },
        { label: '选日期', value: 'photo-date-pick' },
      ],
    }))
  }

  function confirmPhotoDate(date) {
    if (!date) return
    setPhoto((current) => ({ ...current, date }))
    add(myMessage(monthDay(date)))
    add(aiMessage(`好的，这是${monthDay(date)}的${photo?.type}，对吗？`, {
      actions: [{ label: '对，存好', value: 'photo-save' }, { label: '不对，重新选', value: 'photo-redo' }],
    }))
  }

  async function savePhoto() {
    setBusy(true)
    const error = await onSavePhoto(photo)
    setBusy(false)
    if (error) {
      add(aiMessage('病历没有保存成功，请检查网络后再试。', {
        tone: 'caution', actions: [{ label: '重试', value: 'photo-save' }, { label: '取消', value: 'cancel-photo' }],
      }))
      return
    }
    const isPrescription = photo.type === '处方'
    setPhoto(null)
    add(aiMessage(
      `存好了，照片原样保存着。上面医生写的字我先不替您解读，复诊时护士会帮忙核对。${
        isPrescription
          ? `这张处方上的药如果和您现在吃的不一样，请先问医生或药师，不要自己改。${smsEnabled ? '已生成请家人核对的短信预览，演示版不会发送。' : '也可以请家人帮您看看用药清单。'}`
          : ''
      }`,
    ))
  }

  function handleAction(message, action) {
    closeActions(message.id)
    switch (action.value) {
      case 'confirm-record':
        confirmRecord()
        break
      case 'redo-record':
        setPendingRecord(null)
        add(aiMessage('好的，请再说一遍。'))
        break
      case 'save-question':
        onAddDoctorQuestion(action.payload)
        add(aiMessage(`记下了："${action.payload}"。复诊时可以问医生。`))
        break
      case 'pick-photo':
        fileInput.current?.click()
        break
      case 'photo-type':
        askPhotoDate(action.payload)
        break
      case 'photo-date':
        confirmPhotoDate(action.payload)
        break
      case 'photo-date-pick':
        add(aiMessage('请选日期：', { datePicker: true }))
        break
      case 'cancel-photo':
        setPhoto(null)
        break
      case 'photo-save':
        savePhoto()
        break
      case 'photo-redo':
        add(aiMessage('这是哪一种？', { actions: PHOTO_TYPES.map((type) => ({ label: type, value: 'photo-type', payload: type })) }))
        break
      default:
    }
  }

  // 第一次点按钮时先发一个空声音，之后手机才允许自动朗读
  function unlockSpeech() {
    if (speechUnlocked.current || !window.speechSynthesis) return
    speechUnlocked.current = true
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(''))
  }

  sendRef.current = handleSend

  function toggleListening() {
    if (listening) {
      recognition.current?.stop()
      return
    }
    const Recognition = speechRecognition()
    if (!Recognition) return
    unlockSpeech()
    stopVoice()

    let transcript = ''
    let failure = null
    const recognizer = new Recognition()
    recognizer.lang = 'zh-CN'
    recognizer.interimResults = true
    recognizer.onresult = (event) => {
      transcript = Array.from(event.results).map((result) => result[0].transcript).join('')
      setHeard(transcript)
    }
    recognizer.onerror = (event) => { failure = event.error }
    recognizer.onend = () => {
      setListening(false)
      setHeard('')
      if (failure === 'aborted' || document.hidden || document.querySelector('dialog[open]')) return
      if (transcript.trim()) { sendRef.current(transcript); return }
      if (failure && failure !== 'no-speech') setTyping(true)
      add(aiMessage(VOICE_ERRORS[failure] || '我没听清，请再点一下说。', { tone: 'caution' }))
    }
    recognition.current = recognizer
    setHeard('')
    setListening(true)
    try {
      recognizer.start()
    } catch {
      setListening(false)
      setTyping(true)
      add(aiMessage(VOICE_ERRORS['audio-capture'], { tone: 'caution' }))
    }
  }

  function playback(message, large = false) {
    if (!canRead(message.text)) return null
    const playing = playingId === message.id
    return (
      <button className={`voice-bar ${playing ? 'playing' : ''}`} onClick={() => togglePlay(message)} disabled={listening}
        aria-label={playing ? '停止播放' : '播放小安的语音'}>
        {playing ? <Square size={17} fill="currentColor" /> : large ? <Volume2 /> : <Play size={16} fill="currentColor" />}
        {large && (playing ? '停止播放' : '听小安说')}
        <Wave />
        {!large && <span>{voiceSeconds(message.text)}″</span>}
      </button>
    )
  }

  const shortcuts = <Shortcuts topic={topic} onPhoto={startPhoto} disabled={locked}
    onQuestion={() => typeMessage('我想问医生：')} onTrend={() => { unlockSpeech(); handleSend(`我最近${topic}怎么样？`) }} />

  return (
    <main className={`chat-screen ${welcome ? 'welcome' : 'conversation'} ${typing ? 'typing' : ''}`} hidden={hidden} aria-label={`和${ASSISTANT_NAME}说话`}>
      {welcome ? (
        <div className="welcome-hero">
          <AssistantAvatar size={246} />
          <div className="greeting-bubble">
            <time className="greeting-date" dateTime={localDate()}>{todayHeading()}</time>
            <h1>{greetingWord()}，<span>{name}</span>！</h1>
            <p className={opening.urgent ? 'urgent-copy' : undefined}>{intro}</p>
            <div className="greeting-actions">
            {playback(greetingVoice, true)}
            {hasChat && <button className="resume-chat" onClick={() => setShowWelcome(false)}><MessageCircle size={19} />继续对话</button>}
            </div>
          </div>
        </div>
      ) : (
      <>
      <button className="back-to-welcome" disabled={locked || Boolean(pendingRecord)}
        onClick={() => {
          stopVoice()
          setPlayingId(null)
          if (speechRecognition() && !input) setTyping(false)
          setShowWelcome(true)
        }}><ChevronLeft />小安首页</button>
      <div className="chat-messages" role="log" aria-label="和小安的对话">
        {messages.map((message) => (
          <div key={message.id} className={`chat-row ${message.from}`}>
            {message.from === 'ai' && <AssistantAvatar size={40} />}
            <div className={`chat-bubble ${message.tone || ''}`}>
              {message.proactive && <small className="chat-proactive">小安主动提醒</small>}
              {(() => {
                if (message.image) return <img src={message.image} alt="拍下的病历" className="chat-image" />
                const voice = message.from === 'ai' && message.text && canRead(message.text)
                const showText = !voice || message.tone === 'urgent' || !collapsed.has(message.id)
                return (
                  <>
                    {showText && <p>{message.text}</p>}
                    {voice && <div className="message-tools">
                      {playback(message)}
                      {message.tone !== 'urgent' && (
                        <button className="to-text" onClick={() => toggleText(message.id)}>{showText ? '收起文字' : '转文字'}</button>
                      )}
                    </div>}
                  </>
                )
              })()}
              {message.sources?.length > 0 && <small className="chat-sources">依据：{message.sources.slice(0, 7).join('、')}的记录</small>}
              {message.datePicker && !message.done && (
                <input
                  type="date"
                  className="chat-date"
                  max={localDate()}
                  onChange={(event) => { closeActions(message.id); confirmPhotoDate(event.target.value) }}
                />
              )}
              {message.actions && !message.done && (
                <div className="chat-actions">
                  {message.actions.map((action) => (
                    <button key={action.label} onClick={() => handleAction(message, action)} disabled={busy}>{action.label}</button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && <div className="chat-row ai"><AssistantAvatar size={40} /><div className="chat-bubble"><p>正在保存…</p></div></div>}
        {thinking && <div className="chat-row ai"><AssistantAvatar size={40} /><div className="chat-bubble"><p>小安正在想…</p></div></div>}
        <div ref={listEnd} />
      </div>
      </>

      )}
      {voiceFailed && <div className="voice-error" role="status">播放失败，请检查设备的声音设置。</div>}
      {welcome && medicine && <button className="due-reminder" onClick={onToday}>
        <Pill size={22}/><span>{opening.bubble}</span><b>去打卡</b><ChevronRight size={20}/>
      </button>}
      {!pendingRecord && shortcuts}
      <footer className="chat-input">
        {typing ? (
          <form className="chat-form" onSubmit={(event) => { event.preventDefault(); unlockSpeech(); handleSend() }}>
            {speechRecognition() && <button type="button" className="input-switch" onClick={() => setTyping(false)} aria-label="改用说话"><Mic /></button>}
            <textarea
              ref={textInput} rows="2" aria-label="给小安发消息"
              value={input}
              placeholder="在这里说说今天的情况"
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                  event.preventDefault()
                  unlockSpeech()
                  handleSend()
                }
              }}
            />
            <button type="submit" className="send-button" disabled={!input.trim() || locked}><Send size={19} />发送</button>
          </form>
        ) : (
          <>
            {listening && <p className="voice-heard" aria-live="polite">{heard || '正在听，请说…'}</p>}
            <button aria-label={listening ? '说完了，点这里' : '点一下，开始说话'} className={`voice-button ${listening ? 'listening' : ''}`} onClick={toggleListening} disabled={busy || thinking}>
              <Wave /><span className="mic-disc">{listening ? <Square fill="currentColor" /> : <Mic />}</span><Wave />
              <strong>{listening ? '说完了，点这里' : thinking ? '小安正在想…' : '点一下，开始说话'}</strong>
            </button>
            <button className="input-switch" onClick={() => typeMessage()}><Keyboard />打字输入</button>
          </>
        )}
        <input ref={fileInput} type="file" accept="image/*" capture="environment" hidden onChange={handleFile} />
      </footer>
    </main>
  )
}

function Wave() {
  return <span className="voice-waves" aria-hidden="true">{[14, 30, 20, 48, 36, 23, 61, 94, 53, 28, 58, 77, 43, 27, 46, 22, 15].map((height, i) =>
    <i key={i} style={{ height: height + '%', animationDelay: i * -0.21 + 's' }} />
  )}</span>
}
