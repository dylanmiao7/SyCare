import { useEffect, useRef } from 'react'

export default function Sheet({ label, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog className="profile-sheet" ref={ref} aria-label={label} onCancel={onClose}
      onClick={event => { if (event.target === ref.current) onClose() }}>
      <div>{children}</div>
    </dialog>
  )
}
