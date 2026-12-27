import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronRight, Check, CircleCheck, MessageCircleMore, RotateCcw, Smartphone, BookOpen, X } from 'lucide-react'
import morning from './morning.webp'
import ProjectStory from './ProjectStory'
import './showcase.css'

const standaloneSite = import.meta.env.MODE === 'website'
const localBase = new URL(import.meta.env.BASE_URL, location.origin)
const appBase = new URL('https://sycare.pages.dev/')
const previewUrl = new URL('trial/?showcase=1', localBase).href
const project = new URL(standaloneSite ? './' : 'showcase/', localBase)
const views = ['today','chat','history']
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
      <QRCodeSVG value={appBase.href} size={148} marginSize={3} level="M" fgColor="#14254b" title={t('扫码打开 SyCare 登录页','Scan to open SyCare sign-in')}/>
      <a className="primary" href={appBase.href} target="_blank" rel="noopener">{t('打开 SyCare','Open SyCare')}<ArrowUpRight size={18}/></a>
      <p>{t('电脑上扫码，或在手机上点上方按钮。','Scan the code or open SyCare on your phone.')}</p>
      <p><b>iPhone</b>　{t('用 Safari 打开，点「共享」→「添加到主屏幕」。若出现「作为网页 App 打开」，请开启后点「添加」。','In Safari, choose Share → Add to Home Screen. Enable Open as Web App if shown, then tap Add.')}</p>
      <p><b>Android</b>　{t('在 Chrome 菜单里选「添加到主屏幕」或「安装应用」。','In Chrome, open the menu and select Add to Home screen or Install app.')}</p>
      <small>{t('首次使用请用激活码注册，填写长辈资料。家人可以协助设置，无需另装 App。','The app is in Mandarin. First-time users need an activation code to create a profile. Family contacts don’t need to install anything.')}</small>
    </div>
  </dialog>
}

function Showcase() {
  const [en, setEn] = useState(initial.get('lang') !== 'zh')
  const [install, setInstall] = useState(false)
  const [view, setView] = useState('today')
  const [revision, setRevision] = useState(0)
  const frame = useRef(null)
  const nextView = useRef(null)
  const ready = useRef(false)
  const t = (zh, english) => en ? english : zh
  const steps = [
    [CircleCheck, t('点一下，报平安','Check in'), t('点绿色的「我平安」。按钮会显示保存时间，演示不会发送短信。','Tap the green button to say “I’m okay.” It changes to show the time you checked in.')],
    [MessageCircleMore, t('和小安聊聊','Talk to Xiao’an'), t('点蓝色示例句，看看小安能否听懂「七个半小时」。','Try the blue sample sentence about sleep. Check that Xiao’an understood 7.5 hours, then tap the blue button to save.')],
    [BookOpen, t('回看记录','Review entries'), t('查看刚才的报平安时间，点其他日期可以回看那天的健康记录。','Look for your check-in time under today’s date. Select an earlier day to read a sample journal entry.')],
  ]
  useEffect(() => {
    document.documentElement.lang = en ? 'en' : 'zh-CN'
    document.title = en ? 'SyCare · Daily check-ins for older adults | SIYA' : 'SyCare · 每日报平安 | SIYA'
    if (en) project.searchParams.delete('lang')
    else project.searchParams.set('lang','zh')
    history.replaceState(null,'',project.href + location.hash)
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
    return () => window.removeEventListener('message', sync)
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
  return <>
    <header><div className="wrap bar">
      <a className="logo" href="#top"><img src={import.meta.env.BASE_URL+'apple-touch-icon.png'} alt=""/>SyCare</a>
      <div className="jump">
        <a href="#demo">{t('体验应用','Live demo')}</a>
        <a href="#design">{t('设计思路','Behind the design')}</a>
      </div>
      <nav>
        <div className="language" role="group" aria-label={t('网站语言','Website language')}>
          <button aria-pressed={en} onClick={() => setEn(true)}>EN</button>
          <span aria-hidden="true">/</span>
          <button aria-pressed={!en} onClick={() => setEn(false)}>CN</button>
        </div>
        <button className="primary" onClick={() => setInstall(true)}><Smartphone/>{t('下载 App','Download app')}</button>
      </nav>
    </div></header>
    <main id="top">
      <section className="wrap welcome">
        <div className="lead">
          <div className="byline"><i/> SIYA <span>/</span> {t('高中生 AI 作品','STUDENT AI PROJECT')}</div>
          <h1>{t('轻轻一点，','One tap to say')}<br/><em>{t('报个平安。','“I’m okay.”')}</em></h1>
          <p>{t('SyCare 为独居长辈设计。每天点一下记下平安，也可以用普通话说说昨晚睡得怎么样，或给家人打个电话。','SyCare helps older adults living on their own check in each day, keep a health journal in Mandarin and call someone they trust.')}</p>
          <div className="hero-actions">
            <a className="primary" href="#demo">{t('试一试','Try the demo')}<ArrowRight size={21}/></a>
            <a href="#design">{t('看看设计思路','Explore the project')}<ArrowDown size={17}/></a>
          </div>
          <small>{t('免登录体验 · 演示使用虚构资料','No sign-in needed. The demo uses fictional records.')}</small>
        </div>
        <div className="scene">
          <img src={morning} fetchPriority="high" alt={t('一位长辈在湖边散步时拿起手机','An older woman checking her phone on a lakeside walk')}/>
          <div className="receipt" aria-hidden="true"><i><Check size={29} strokeWidth={3}/></i>
            <div><b>{t('今天已报平安','Checked in today')}</b><span>{t('上午 8:16 · 示例','8:16 AM · Example')}</span></div>
          </div>
        </div>
      </section>
      <section className="hero" id="demo">
        <div className="wrap stage">
          <div className="intro">
            <div className="byline"><i/>{t('手机体验','INTERACTIVE DEMO')}</div>
            <h2>{t('试试长辈的一天','Try a morning check-in')}</h2>
            <p className="summary">{t('直接点手机里的按钮，试着报平安、和小安说话、找回今天的记录。重置后可以重新体验。','Use the phone to try the Mandarin app. Follow the English prompts below, or explore on your own.')}</p>
            <div className="tour">
              {steps.map(([Icon,name,hint],i)=>{
                const active = view===views[i]
                return <button key={i} aria-pressed={active} onClick={()=>select(views[i])}>
                  <i><Icon/></i><span><b>{name}</b>{active && <small>{hint}</small>}</span><ChevronRight/>
                </button>
              })}
            </div>
            <details className="missed">
              <summary>{t('如果忘了报平安呢？','What if I miss a check-in?')}</summary>
              <p>{t('打开首页就能看到是否已过约定时间。家人无需安装 App，长辈可以点「联系家人」，自己拨号或发短信。目前没有自动通知或紧急救援服务。','After the chosen time, the home screen shows that today’s check-in is still due. You can call or text a contact from your phone. They don’t need the app. SyCare doesn’t send automatic alerts or dispatch help.')}</p>
            </details>
          </div>
          <p className="mobile-hint">{steps[Math.max(0,views.indexOf(view))][2]}</p>
          <div className="display">
            <div className="halo" aria-hidden="true"/>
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
      <ProjectStory t={t}/>
    </main>
    <footer className="wrap">
      <a href={previewUrl} target="_blank" rel="noopener">{t('全屏体验','Full demo')}<ArrowUpRight size={16}/></a>
      <a href={appBase.href}>{t('登录 App','App sign-in')}<ArrowUpRight size={16}/></a>
    </footer>
    {install && <Install t={t} close={()=>setInstall(false)}/>}
  </>
}

createRoot(document.getElementById('root')).render(<Showcase/>)
