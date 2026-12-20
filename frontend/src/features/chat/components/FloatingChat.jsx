import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MessageCircle, X } from 'lucide-react'
import { useChat } from '../useChat'
import ChatPanel from './ChatPanel'
import './floating-chat.css'

const bottomBarRoutes = ['/dashboard', '/recommend', '/myplants', '/settings', '/accessories', '/gifting']

const FloatingChat = ({ signedIn }) => {
  const { open, show, close, unread } = useChat()
  const { pathname } = useLocation()
  const trigger = useRef(null)
  const closeButton = useRef(null)
  useEffect(() => {
    if (!open) return
    closeButton.current?.focus()
    const onKey = event => {
      if (event.key === 'Escape') { close(); trigger.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])
  const dismiss = () => { close(); trigger.current?.focus() }
  return (
    <div className={`gl-chat-widget${bottomBarRoutes.includes(pathname) ? ' gl-chat-above-nav' : ''}`}>
      {open && <section className="gl-chat-window" role="dialog" aria-label="Plant Assistant">
        <header className="gl-chat-header">
          <strong>Plant Assistant</strong>
          <button ref={closeButton} type="button" aria-label="Close chat" onClick={dismiss}><X size={20} /></button>
        </header>
        {signedIn ? <ChatPanel compact /> : <div style={{ padding:'16px 0' }}>
          <p>Log in to chat about your plants.</p><Link to="/login" onClick={dismiss}>Log in</Link>
        </div>}
      </section>}
      <button ref={trigger} type="button" className="gl-chat-trigger" aria-label={open ? 'Close plant assistant' : 'Open plant assistant'}
        aria-expanded={open} onClick={open ? dismiss : show}>
        {open ? <X size={24} /> : <MessageCircle size={24} />}{unread && !open && <span className="gl-chat-unread" />}
      </button>
    </div>
  )
}

export default FloatingChat
