import { ChevronRight } from 'lucide-react'

function ShortcutArt({ type }) {
  const colors = { camera: ['#68cbff', '#2673ef'], note: ['#ffcf61', '#ff9229'], trend: ['#ff9595', '#f14358'] }
  const [top, bottom] = colors[type]
  return (
    <svg viewBox="0 0 56 56" aria-hidden="true">
      <defs>
        <linearGradient id={type} x2="0.25" y2="1">
          <stop stopColor={top} /><stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      {type === 'camera' && <>
        <path d="M7 16h6l3-5q1-2 4-2h15q3 0 4 2l3 5h5q6 0 6 7v18q0 7-7 7H10q-7 0-7-7V23q0-7 4-7" fill="url(#camera)" />
        <circle cx="28" cy="31" r="13" fill="white" />
        <circle cx="28" cy="31" r="9.3" fill="#205ccd" /><circle cx="28" cy="31" r="6.5" fill="url(#camera)" />
        <circle cx="25.5" cy="28" r="2.7" fill="#e3f8ff" /><circle cx="45" cy="22" r="2.4" fill="white" />
      </>}
      {type === 'note' && <g transform="rotate(-8 28 28)">
        <rect x="8" y="6" width="35" height="44" rx="7" fill="url(#note)" />
        <path stroke="#fff" strokeWidth="3.5" strokeLinecap="round" d="M16 18h18m-18 8h12m-12 8h8" />
        <g transform="rotate(40 40 32)">
          <rect x="35" y="12" width="10" height="33" rx="4" fill="#497fe9" stroke="white" strokeWidth="1.5"/>
          <path fill="white" d="M35 19h10v3H35zm0 22h10l-5 9z"/>
        </g>
      </g>}
      {type === 'trend' && <>
        <path fill="url(#trend)" d="M28 50S3 36 3 20A13.5 13.5 0 0 1 28 13 13.5 13.5 0 0 1 53 20C53 36 28 50 28 50" />
        <path stroke="white" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" d="M11 28h9l4-9 6 17 5-10 2 2h8" />
      </>}
    </svg>
  )
}

export default function Shortcuts({ topic, onPhoto, onQuestion, onTrend, disabled }) {
  return <div className="chat-shortcuts">
    {[
      ['camera', '拍病历', '拍照存档', onPhoto],
      ['note', '记个问题', '复诊时问医生', onQuestion],
      ['trend', '最近' + topic, '听小安讲记录', onTrend],
    ].map(([type, label, hint, onClick]) =>
      <button key={type} onClick={onClick} disabled={disabled} aria-label={type === 'note' ? '记个问题，复诊时问医生' : label}>
        <ShortcutArt type={type} /><span>{label}<small>{hint}</small></span><ChevronRight size={21} />
      </button>
    )}
  </div>
}
