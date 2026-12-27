import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowDown, ArrowUpRight, Check, ChevronRight, Copy, Globe2, HeartPulse, MessageCircleMore, RotateCcw, Smartphone, Users, X } from 'lucide-react'
import './showcase.css'

const standaloneSite = import.meta.env.MODE === 'website'
const localBase = new URL(import.meta.env.BASE_URL, location.origin)
const appBase = standaloneSite ? new URL('https://sycare.pages.dev/') : localBase
const trialUrl = new URL('trial/', appBase).href
const previewUrl = new URL('trial/?showcase=1', localBase).href
const project = new URL(standaloneSite ? './' : 'showcase/', localBase)
const views = ['today','chat','family']
const initial = new URLSearchParams(location.search)

function Install({ t, close }) {
  const ref = useRef(null)
  useEffect(() => {
    const sheet = ref.current
    sheet.showModal()
    return () => sheet.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="install-heading" onCancel={close} onClick={e => { if (e.target === ref.current) close() }}>
    <div className="sheet">
      <button className="close" aria-label={t('关闭','Close')} onClick={close}><X/></button>
      <h2 id="install-heading">{t('安装 SyCare 网页 App','Install the SyCare web app')}</h2>
      <QRCodeSVG value={trialUrl} size={148} marginSize={3} level="M" fgColor="#14254b" title={t('扫码打开免登录体验版','Scan to open the demo')}/>
      <a className="primary" href={trialUrl} target="_blank" rel="noopener">{t('打开免登录体验版','Open demo app')}<ArrowUpRight size={18}/></a>
      <p>{t('电脑上扫码，或在手机上点上方按钮。','Scan the code or open the demo on your phone.')}</p>
      <p><b>iPhone</b>　{t('用 Safari 打开，点「共享」→「添加到主屏幕」。若出现「作为网页 App 打开」，请开启后点「添加」。','In Safari, choose Share → Add to Home Screen. Enable Open as Web App if shown, then tap Add.')}</p>
      <p><b>Android</b>　{t('在 Chrome 菜单里选「添加到主屏幕」或「安装应用」。','In Chrome, open the menu and select Add to Home screen or Install app.')}</p>
      <small>{t('安装的是网页版应用，图标名为「SyCare 内测」。仅用模拟资料，记录保存在这台设备上。','This web app appears as “SyCare 内测”. Use fictional details only. Demo entries stay on this device.')}</small>
    </div>
  </dialog>
}

function Showcase() {
  const [en, setEn] = useState(initial.get('lang') !== 'zh')
  const [install, setInstall] = useState(false)
  const [copied, setCopied] = useState(false)
  const [view, setView] = useState('today')
  const [revision, setRevision] = useState(0)
  const frame = useRef(null)
  const nextView = useRef(null)
  const ready = useRef(false)
  const timer = useRef(null)
  const t = (zh, english) => en ? english : zh
  const steps = [
    [HeartPulse, t('长辈的一天','Daily check-in'), t('点「记睡眠」，试着记录昨晚睡了多久。','Choose the moon (记睡眠), adjust the hours and tap 保存 to save.')],
    [MessageCircleMore, t('和小安聊聊','Talk to Xiao’an'), t('点蓝色示例句，看小安如何听懂「七个半小时」。','Tap the blue example to convert “seven and a half hours” into 7.5. Confirm with 对，保存.')],
    [Users, t('换到家人的视角','Caregiver view'), t('点选日期看血压，再展开「每天的记录」核对睡眠。','Pick a date for a reading. Open the calendar row 每天的记录 to check sleep.')],
  ]
  useEffect(() => {
    document.documentElement.lang = en ? 'en' : 'zh-CN'
    document.title = en ? 'SyCare · A health journal for older adults | SIYA' : 'SyCare · 长辈健康助手 | SIYA'
    if (en) project.searchParams.delete('lang')
    else project.searchParams.set('lang','zh')
    history.replaceState(null,'',project.href + location.hash)
    setCopied(false)
  }, [en])
  // Keep the embedded app at a phone viewport even on short laptop screens.
  useEffect(() => {
    const box = frame.current.parentElement
    const fit = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect
      const scale = Math.min(width / 375, height / 750)
      if (scale > 0) Object.assign(frame.current.style, {
        width: width / scale + 'px', height: height / scale + 'px', transform: 'scale(' + scale + ')'
      })
    })
    fit.observe(box)
    return () => fit.disconnect()
  }, [revision])
  function send(id) {
    frame.current?.contentWindow.postMessage({ type:'sycare:view', view:id }, location.origin)
  }
  useEffect(() => {
    function sync(event) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'sycare:ready') {
        ready.current = true
        if (nextView.current) send(nextView.current)
        nextView.current = null
      }
      if (event.data?.type === 'sycare:active') setView(event.data.view)
    }
    window.addEventListener('message', sync)
    return () => { window.removeEventListener('message',sync); clearTimeout(timer.current) }
  }, [])
  function select(id) {
    setView(id)
    if (ready.current) send(id)
    else nextView.current = id
    if (matchMedia('(max-width: 800px)').matches) frame.current.parentElement.scrollIntoView({block:'center'})
  }
  function reset() {
    ready.current = false
    nextView.current = null
    setView('today')
    setRevision(i => i+1)
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(project.href)
      clearTimeout(timer.current)
      setCopied(true)
      timer.current = setTimeout(() => setCopied(false),2400)
    } catch { window.prompt(t('复制作品链接','Copy the project link'),project.href) }
  }
  const notes = [
    [t('如何少填一张表？','Can we skip the form?'),t('长辈说“我昨晚睡了七个半小时”，小安把它整理成 7.5 小时。先显示结果，让本人确认或重说，确认后才写进记录。','“I slept seven and a half hours” becomes a proposed entry of 7.5 hours. The speaker can confirm or try again before anything is saved.')],
    [t('家人怎么核对？','What can families verify?'),t('长辈端一次只问一件事。照护端把最近七条记录放在一起，保留缺测空位。家人可以按日期核对读数，把想问的问题带去复诊。','Older adults see one task at a time. The caregiver chart keeps gaps for missing readings. Families can check each date and prepare questions for a visit.')],
    [t('AI 在哪里参与？','Where does AI fit?'),t('语音识别把说话转成文字，程序用规则提取数值。家庭版可连接大模型整理记录。公开演示只使用模拟档案和规则问答，不调用在线大模型，也不提供诊断。','Speech recognition produces a transcript. Rules extract the values. The family app can use a language model to summarize records. This demo uses synthetic data and rule-based replies, without a live language model or medical diagnosis.')],
  ]
  return <>
    <header><div className="wrap bar">
      <a className="logo" href="#demo"><img src={import.meta.env.BASE_URL+'apple-touch-icon.png'} alt=""/>SyCare</a>
      <nav>
        <button onClick={() => setEn(!en)}><Globe2/>{t('EN','中文')}</button>
        <button onClick={copy} aria-label={t('复制作品链接','Copy project link')} title={t('复制作品链接','Copy project link')}>
          {copied ? <Check/> : <Copy/>}<span>{copied ? t('已复制','Copied') : t('复制链接','Copy link')}</span>
        </button>
        <button className="primary" onClick={() => setInstall(true)}><Smartphone/>{t('下载 App','Download app')}</button>
      </nav>
    </div></header>
    <main>
      <section className="hero" id="demo">
        <div className="wrap stage">
          <div className="intro">
            <div className="byline"><i/> SIYA <span>/</span> {t('高中生 AI 作品','STUDENT AI PROJECT')}</div>
            <h1>{t('长辈说一句，','One simple check-in.')}<br/><em>{t('家人看得懂。','A clearer picture.')}</em></h1>
            <p className="summary">{t('SyCare 是为长辈和家人设计的健康记录助手。用一句日常对话记下睡眠、血压和心情，复诊时也能一起回看。','SyCare is a Mandarin health journal for older adults. A conversation about sleep, blood pressure or mood becomes a record families can review together.')}</p>
            <div className="tour">
              {steps.map(([Icon,name,hint],i)=>{
                const active = view===views[i] || (i===0 && view==='history')
                return <button key={i} aria-pressed={active} onClick={()=>select(views[i])}>
                  <i><Icon/></i><span><b>{name}</b>{active && <small>{hint}</small>}</span><ChevronRight/>
                </button>
              })}
            </div>
            <a className="read" href="#design"><ArrowDown size={16}/>{t('了解设计思路','Behind the design')}</a>
          </div>
          <p className="mobile-hint">{steps[Math.max(0,views.indexOf(view))][2]}</p>
          <div className="display">
            <div className="halo" aria-hidden="true"><i/><i/></div>
            <div className="device">
              <iframe ref={frame} key={revision} title={t('SyCare 可操作的手机演示','Interactive SyCare demo in Mandarin')}
                src={previewUrl} />
            </div>
            <div className="under">
              <span><i/>{t('可直接操作 · 模拟数据','Live demo · Sample data')}</span>
              <button onClick={reset}><RotateCcw size={15}/>{t('重置演示','Reset')}</button>
            </div>
          </div>
        </div>
      </section>
      <section id="design" className="wrap design">
        <h2>{t('从一句话，到一条可核对的记录','From a sentence to a verifiable record')}</h2>
        <div className="notes">{notes.map(([title,text],i)=><article key={i}>
          <span>0{i+1}</span><h3>{title}</h3><p>{text}</p>
        </article>)}</div>
        <div className="fine">{t('仅供作品演示，请勿输入真实健康信息。操作记录在刷新后清除。语音识别可能使用浏览器的联网服务。','Please use fictional details. Refreshing clears the demo. Browser speech recognition may use online services.')}</div>
      </section>
    </main>
    <footer className="wrap"><a href={en ? 'https://myoung.ai/#works' : 'https://myoung.ai/?lang=zh#works'} target="_blank" rel="noopener">Myoung.ai <ArrowUpRight size={16}/></a>
      <a href={previewUrl} target="_blank" rel="noopener">{t('全屏体验','Full demo')}<ArrowUpRight size={16}/></a>
      <a href={appBase.href}>{t('家庭账号登录','Family sign-in')}<ArrowUpRight size={16}/></a>
    </footer>
    {install && <Install t={t} close={()=>setInstall(false)}/>}
  </>
}

createRoot(document.getElementById('root')).render(<Showcase/>)
