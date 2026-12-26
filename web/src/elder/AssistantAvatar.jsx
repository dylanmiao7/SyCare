import xiaoan from '../assets/xiaoan.webp'

export default function AssistantAvatar({ size = 64 }) {
  return <img className="assistant-avatar" src={xiaoan} width={size} height={size} alt="" />
}
