// 只按完整句子匹配录音。包含日期、姓名、读数的回答始终按原文合成。
export const sample = '您好，我是小安。想聊点什么呀？'
export const softSample = '您好，我是小安。您慢慢说，我在听呢。'
export const greetings = {
  bp: '今天量血压了吗？量好了，告诉我就行。',
  mood: '今天心情怎么样？昨晚睡了几个小时？随便说说就行。',
  done: '今天都记好啦。还有什么想跟我说的吗？',
  visit: '有什么想问医生的？我帮您记下来。',
  chat: '今天过得怎么样？想跟我聊点儿什么？',
}
const recordings = new Map([
  [greetings.bp, 'bp'], [greetings.mood, 'mood'], [greetings.done, 'done'],
  [greetings.visit, 'doctor'], [greetings.chat, 'chat'],
  ['这两天没看到您的记录，身体还好吗？跟我说说就行。', 'quiet'],
  ['好的，请再说一遍。', 'again'],
  ['记好了，谢谢您。今天心情怎么样？', 'saved-mood'],
  ['记好了，谢谢您。还有什么想说的，随时告诉我。', 'saved'],
])

const brightOnly = new Map([
  [sample, 'intro'],
  ['好的，请把病历放平。', 'photo'],
  ['我在呢，您说吧！', 'hello'],
  ['不客气，随时找我聊聊。', 'thanks'],
  ['记好了，谢谢您。量了血压也可以告诉我。', 'saved-bp'],
  ['我没听清，您再说一遍好吗？', 'no-speech'],
])

function recording(text, voice) {
  const clip = recordings.get(text)
  if (voice === 'soft') return text === softSample ? 'intro' : clip
  if (voice) return null
  const bright = clip || brightOnly.get(text)
  return bright ? 'bright/' + bright : null
}

function rank(voice) {
  if (/xiaoxiao|xiaoyi|晓晓|晓伊/i.test(voice.name) && /natural|neural|自然/i.test(voice.name)) return 6
  if (/natural|neural|premium|自然|增强|enhanced|siri/i.test(voice.name)) return 5
  if (/xiaoxiao|xiaoyi|google|晓晓|晓伊/i.test(voice.name)) return 3
  if (/婷婷|tingting|meijia|美佳|lilian|lili|丽丽/i.test(voice.name)) return 2
  return voice.default ? 1 : 0
}

export function chineseVoices() {
  return (window.speechSynthesis?.getVoices() || [])
    .filter(v => /^(zh|cmn)([-_]|$)/i.test(v.lang))
    .sort((a, b) => rank(b) - rank(a))
}

export function spokenText(text) {
  return text
    .replace(/(拨打|拨通|拨)\s*120(?!\d)/g, '$1幺二零')
    .replace(/(^|[^\d/])(\d{2,3})\s*\/\s*(\d{2,3})(?![\d/])/g,
      (full, prefix, high, low) => Number(high) > 12 ? prefix + '高压' + high + '，低压' + low : full)
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => Number(h) + '点' + (m === '00' ? '整' : Number(m) + '分'))
    .replace(/mmHg/gi, '毫米汞柱')
}

let active
export function stopVoice() {
  const previous = active
  active = null
  previous?.audio?.pause()
  window.speechSynthesis?.cancel()
  previous?.finish()
}

export function canRead(text, voice) {
  return Boolean(window.speechSynthesis || recording(text, voice))
}

export function speak(text, { voice, rate = 1 }, finish) {
  stopVoice()
  const current = { finish }
  active = current
  const done = (failed = false) => {
    if (active !== current) return
    active = null
    finish(failed)
  }
  function synthesize() {
    if (active !== current) return
    if (!window.speechSynthesis) return done(true)
    const list = chineseVoices()
    const chosen = list.find(v => v.voiceURI === voice) || list.find(v => /[-_](CN|Hans)(-|$)/i.test(v.lang))
    // 短回复一次读完，保留连续语调。较长的记录沿标点分段，避免设备中途停止。
    const sentences = []
    for (const part of spokenText(text).match(/[^。！？；\n]+[。！？；]?/g) || []) {
      if (sentences.length && sentences.at(-1).length + part.length <= 90) sentences[sentences.length - 1] += part
      else sentences.push(part)
    }
    function next() {
      if (active !== current) return
      if (!sentences.length) return done()
      const phrase = new SpeechSynthesisUtterance(sentences.shift())
      phrase.lang = chosen?.lang || 'zh-CN'
      if (chosen) phrase.voice = chosen
      phrase.rate = rate * 1.1
      phrase.onend = next
      phrase.onerror = () => done(true)
      window.speechSynthesis.speak(phrase)
    }
    next()
  }
  const clip = recording(text, voice)
  if (!clip) return synthesize()
  const player = new Audio(window.sycareAudio?.[clip] || (import.meta.env?.BASE_URL || '/') + 'voice/' + clip + '.mp3')
  current.audio = player
  player.playbackRate = rate
  player.onended = () => done()
  player.play().then(() => { player.onerror = synthesize }).catch(synthesize)
}
