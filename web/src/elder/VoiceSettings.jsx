import { useEffect, useState } from 'react'
import { AudioLines, Check, Play, Square, VolumeX, X } from 'lucide-react'
import { chineseVoices, sample, softSample, speak, stopVoice } from '../lib/voice'
import Sheet from './Sheet'

function voiceName({ name, lang }) {
  const region = lang.split(/[-_]/).at(-1).toUpperCase()
  const label = { CN: '普通话', TW: '台湾中文', HK: '香港中文' }[region] || lang
  const short = name.replace(/ \(Chinese .*$/, '').replace('Microsoft ', '').split(' - ')[0]
  const alias = { Tingting: '婷婷', Meijia: '美佳', Grandma: '奶奶', Grandpa: '爷爷' }[short]
  return (alias || short) + ' · ' + label
}

export default function VoiceSettings({ auto, onAuto, settings, onChange }) {
  const [open, setOpen] = useState(false)
  const [voices, setVoices] = useState(chineseVoices)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const update = () => setVoices(chineseVoices())
    window.speechSynthesis?.addEventListener('voiceschanged', update)
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', update)
  }, [])
  function change(patch) {
    stopVoice()
    setFailed(false)
    onChange({ ...settings, ...patch })
  }
  function close() {
    stopVoice()
    setOpen(false)
  }
  function preview() {
    if (playing) return stopVoice()
    setFailed(false)
    setPlaying(true)
    speak(settings.voice === 'soft' ? softSample : sample, settings, error => { setPlaying(false); setFailed(Boolean(error)) })
  }
  return <>
    <button className="voice-settings" aria-label="声音设置" aria-haspopup="dialog"
      onClick={() => {
        document.dispatchEvent(new Event('sycare:voice-settings'))
        setFailed(false)
        setVoices(chineseVoices())
        setOpen(true)
      }}>
      {auto ? <AudioLines /> : <VolumeX />}声音
    </button>
    {open && <Sheet label="小安的声音" onClose={close}>
      <section className="speech-options">
        <header><h2>小安的声音</h2><button onClick={close} aria-label="关闭"><X /></button></header>
        <button className="auto-speak" role="switch" aria-checked={auto} onClick={() => { stopVoice(); onAuto(!auto) }}>自动朗读新回复<i /></button>
        <label>朗读声音
          <select value={settings.voice} onChange={e => change({ voice: e.target.value })}>
            <option value="">小安 · 爽朗女声</option>
            <option value="soft">小安 · 温柔女声</option>
            {settings.voice && settings.voice !== 'soft' && !voices.some(v => v.voiceURI === settings.voice) &&
              <option value={settings.voice}>原音色暂不可用，使用系统普通话</option>}
            {voices.map(v => <option key={v.voiceURI} value={v.voiceURI}>{voiceName(v)}</option>)}
          </select>
        </label>
        <p>{(!settings.voice || settings.voice === 'soft') ? '常用问候用小安的录音，其他回复用手机的中文声音。' :
          '所有回复都使用您选择的声音。'}</p>
        <fieldset><legend>语速</legend><div>
          {[[0.85,'慢一点'],[1,'正常'],[1.15,'快一点']].map(([rate,label]) =>
            <button key={rate} aria-pressed={settings.rate === rate} onClick={() => change({ rate })}>{label}</button>)}
        </div></fieldset>
        {failed && <p role="alert">暂时无法播放，请检查设备的语音设置。</p>}
        <footer><button onClick={preview}>{playing ? <Square /> : <Play />}{playing ? '停止' : '试听'}</button>
          <button onClick={close}><Check />完成</button></footer>
      </section>
    </Sheet>}
  </>
}
