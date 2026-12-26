import { Camera, ChevronRight, ClipboardPenLine, ChartLine } from 'lucide-react'

export default function Shortcuts({ topic, onPhoto, onQuestion, onTrend, disabled }) {
  return <div className="chat-shortcuts">
    {[
      [ChartLine, '看最近的' + topic, onTrend],
      [Camera, '拍病历', onPhoto],
      [ClipboardPenLine, '记下想问医生的事', onQuestion],
    ].map(([Icon, label, onClick]) =>
      <button key={label} onClick={onClick} disabled={disabled}>
        <Icon />{label}<ChevronRight />
      </button>
    )}
  </div>
}
