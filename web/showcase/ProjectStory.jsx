import React, { useState } from 'react'
import { ArrowUp, AudioLines, CheckCheck, ListChecks, MessagesSquare } from 'lucide-react'
import { parseCheckin } from '../src/lib/assistant'

// Use the same Mandarin parser as Xiao’an. English is a translation for visitors.
function Example({ t }) {
  const [index, setIndex] = useState(0)
  const examples = [
    {
      title: t('睡眠', 'Sleep'),
      phrase: '我昨晚睡了七个半小时',
      translation: 'I slept for seven and a half hours last night.',
      result: entry => [entry.sleep_hours, t('小时', 'hours')],
      detail: t('小安把“七个半”换算成数字。长辈可以核对时长，听错了就重说。', 'Xiao’an converts “seven and a half” into a number. The speaker can check it or try again.'),
    },
    {
      title: t('血压', 'Blood pressure'),
      phrase: '今天高压一百二十八，低压七十六',
      translation: 'My top number was 128 today, and the bottom one was 76.',
      result: entry => [entry.systolic_mmhg + '/' + entry.diastolic_mmhg, 'mmHg'],
      detail: t('两项读数分开存放。家人可以在趋势图上选中这一天，分别核对高压和低压。', 'SyCare keeps the two readings separate. A family member can select the date on the chart to check both values.'),
    },
    {
      title: t('心情', 'Mood'),
      phrase: '今天心情不太好，想找人聊聊',
      translation: 'I’m feeling a bit low today. I’d like someone to talk to.',
      result: entry => [entry.mood_response === '不太好' && t('心情不太好','Feeling low'), entry.wants_to_talk === '愿意' && t('想聊聊', 'Wants to talk')],
      detail: t('心情和想找人聊聊是两件事。家人回看时，能看到这两个标记，也能读到长辈的原话。', 'A low mood and a wish to talk are two different things. The family view keeps both details alongside the original words.'),
    },
  ]
  const example = examples[index]
  const [value, unit] = example.result(parseCheckin(example.phrase))
  return <div className="example">
    <div className="subjects" role="group" aria-label={t('选择示例','Choose an example')}>
      {examples.map(({ title }, i) => <button key={i} aria-pressed={i === index} onClick={() => setIndex(i)}>{title}</button>)}
    </div>
    <div aria-live="polite" aria-atomic="true">
      <blockquote>“{t(example.phrase, example.translation)}”</blockquote>
      <div className="draft">
        <i className={'journal-icon journal-' + index} aria-hidden="true"/>
        <div><small>{t('等待本人确认', 'Awaiting confirmation')}</small>
          <strong className={index === 2 ? 'feeling' : ''}>{value} <span>{unit}</span></strong>
        </div>
      </div>
      <p>{example.detail}</p>
    </div>
  </div>
}

export default function ProjectStory({ t }) {
  const steps = [
    [AudioLines, t('把说话转成文字', 'Hearing the words'), t('长辈可以用普通话说出昨晚的睡眠时长。语音识别可能听错数字，也可能需要联网。想安静地记一笔时，点月亮图标就能手动调整时长。', 'The browser transcribes spoken Mandarin. It can mishear a number and may use an online service. For a quiet check-in, the moon icon opens a manual sleep control.')],
    [CheckCheck, t('把确认权留给长辈', 'Checking the numbers'), t('程序按规则识别中文数字、单位和常见说法。比如“七个半小时”要换算成 7.5 小时。小安先把结果读给长辈听或显示出来，等本人确认后才写进日记。', 'Rules look for number words, units and familiar expressions. Half an hour adds 0.5 to the total. Xiao’an shows the result and can read it aloud. The speaker decides whether to save it.')],
    [MessagesSquare, t('带着问题去复诊', 'Preparing for a visit'), t('家人可以按日期查看记录，整理复诊时想问的问题。家庭版可接入语言模型辅助问答。公开演示用模拟资料和规则回复，不调用在线大模型，也不提供诊断。', 'Families can review entries by date and prepare questions for a visit. The family app can use a language model for Q&A. This public demo uses sample records and rule-based replies. It offers no diagnosis.')],
  ]
  const tasks = [
    [t('报一次平安', 'Check in for today'), t('假设您刚吃完早饭，想记下今天平安。您会怎么做？谁会收到消息？', 'You’ve finished breakfast and want to check in for today. What would you do? Who do you think gets a message?')],
    [t('记录昨晚的睡眠', 'Log a night of sleep'), t('假设昨晚睡了七个半小时，请把它记下来。', 'Imagine you slept for seven and a half hours. Can you record that?')],
    [t('找回刚存的记录', 'Find the saved entry'), t('请找出刚才那条记录。您怎么知道它已经存好了？', 'Can you find what you just recorded? How can you tell it was saved?')],
    [t('和小安打招呼', 'Start a conversation'), t('请跟小安说声“你好”。它是怎么回您的？', 'Say hello to Xiao’an. What did you hear or see in reply?')],
  ]
  return <div className="story">
    <section id="design" className="wrap chapter split">
      <div className="question">
        <div className="byline"><i/>{t('设计出发点','THE DESIGN QUESTION')}</div>
        <h2>{t(<>说一句话，<br/>能记好一件事吗？</>, 'Could a sentence replace a form?')}</h2>
        <p>{t('“昨晚睡得怎么样？”长辈可以自然地回答，填表时却得先找到睡眠一栏，再把“七个半小时”换成数字。SyCare 让人先用熟悉的话表达，再核对小安听到了什么。', '“How did you sleep?” is an easy question to answer out loud. On a form, the same answer might require finding the right field, choosing a unit and turning “seven and a half” into a decimal. SyCare lets the speaker start with their own words.')}</p>
        <p>{t('有时候，长辈只想说一声“我挺好的”。所以每天报平安只需要点一下，填健康记录是自愿的。首页把保存时间和联系家人分开显示，让长辈知道这条记录有没有发出去。', 'Some mornings, “I’m okay” is all someone wants to say. That takes a single tap. The journal is optional. A timestamp shows that the check-in was saved, and a separate call button lets the person decide when to reach out.')}</p>
        <div className="caption">{t('切换三种示例，看看小安提取了什么。示例不会写进手机演示。', 'Choose an example to see what SyCare picks up. The app reads the original Mandarin. The English translations are here to help you follow along.')}</div>
      </div>
      <Example t={t}/>
    </section>
    <section className="approach">
      <div className="wrap chapter">
        <div className="byline"><i/>{t('技术与取舍','HOW IT WORKS')}</div>
        <h2>{t('哪些交给程序，哪些留给人？','What should the software decide?')}</h2>
        <div className="principles">
          {steps.map(([Icon,title,text],i)=><article key={i}>
            <Icon aria-hidden="true" size={32} strokeWidth={1.7}/><h3>{title}</h3><p>{text}</p>
          </article>)}
        </div>
      </div>
    </section>
    <section className="wrap chapter split study">
      <div>
        <div className="byline"><i/>{t('下一步 · 试用计划','NEXT STEP · USABILITY STUDY')}</div>
        <h2>{t(<>没有人指路，<br/>长辈能自己用吗？</>, 'Can someone use it without a hint?')}</h2>
        <p>{t('思雅计划先邀请 5 位长辈单独试用，每人约 20 分钟。征得同意后，一次只读一个任务，把手机交给对方，不指屏幕，也不替对方点。', 'SIYA plans to invite five older adults to individual sessions of about 20 minutes each. With their permission, she’ll hand over the phone and read one task at a time, without pointing to the screen.')}</p>
        <p>{t('只用虚构资料。匿名记下第一次点了哪里、在哪儿停顿、能否独立完成，以及什么时候需要帮助。改版后可以再邀请 4 位新长辈尝试相同的任务。', 'Each task uses fictional details. Anonymous notes will capture the first tap, pauses, requests for help and whether the person finished independently. After revisions, four new participants could try the same tasks.')}</p>
      </div>
      <div className="prompts">
        <h3><ListChecks aria-hidden="true"/>{t('试用时的四个任务','Four tasks for the trial')}</h3>
        <ol>{tasks.map(([name,prompt],i)=><li key={i}>
          <span aria-hidden="true">0{i+1}</span><div><b>{name}</b><p>“{prompt}”</p></div>
        </li>)}</ol>
      </div>
    </section>
    <div className="wrap endnote"><p>{t('仅用模拟资料体验。请勿输入真实健康信息。刷新网页会清除演示记录。','Use fictional details only. Refreshing this page clears the demo entries.')}</p>
      <a href="#demo">{t('回到演示','Back to demo')}<ArrowUp size={16}/></a>
    </div>
  </div>
}
