import { useState, useEffect, useRef } from 'react'
import Sidebar from '../../../components/Sidebar'
import api from '../../../api/client'
import { Send } from 'lucide-react'

const SUGGESTIONS = [
  "What's due today?",
  'Recommend a plant',
  'How often should I water?',
  'My leaves are turning yellow',
]

// Renders **bold** markdown-style text (used for plant names in
// recommendation replies) without pulling in a full markdown library.
const formatReply = (text) => {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
    }
    return part
  })
}

const Chatbot = () => {
  const [messages, setMessages] = useState([
    { role: 'bot', text: "Hey! 🌿 I'm your plant assistant. Ask me about watering, light, your plants, or say \"recommend a plant\" to get a suggestion for your space." },
  ])
  const [input, setInput]         = useState('')
  const [flowState, setFlowState] = useState(null)
  const [sending, setSending]     = useState(false)
  const [isMobile, setIsMobile]   = useState(window.innerWidth <= 768)
  const scrollRef = useRef(null)

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, sending])

  const sendMessage = async (text) => {
    const trimmed = text.trim()
    if (!trimmed || sending) return

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }])
    setInput('')
    setSending(true)

    try {
      const res = await api.post('/chat', { message: trimmed, flowState })
      const { reply, flowState: newFlowState } = res.data.data
      setMessages((prev) => [...prev, { role: 'bot', text: reply }])
      setFlowState(newFlowState)
    } catch (err) {
      setMessages((prev) => [...prev, {
        role: 'bot',
        text: err.response?.data?.message || "Sorry, something went wrong on my end. Try again in a moment.",
      }])
    } finally {
      setSending(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    sendMessage(input)
  }

  return (
    <div style={{ display:'flex', height:'100vh', overflow:'hidden', background:'var(--bg)' }}>
      <Sidebar />

      <div style={{ flex:1, display:'flex', flexDirection:'column', maxWidth: isMobile ? '100%' : '760px', margin: isMobile ? 0 : '0 auto', width:'100%', padding: isMobile ? '0 0 70px' : '32px 24px' }}>

        {/* Header */}
        <div style={{ padding: isMobile ? '20px 16px 12px' : '0 0 20px' }}>
          <p style={{ fontSize:'11px', fontWeight:'700', letterSpacing:'0.14em', textTransform:'uppercase', color:'var(--accent)', marginBottom:'6px' }}>💬 Plant Assistant</p>
          <h1 style={{ fontFamily:"'Playfair Display', serif", fontSize: isMobile ? '22px' : '28px', color:'var(--text-hero)', margin:0 }}>Ask me anything</h1>
        </div>

        {/* Messages */}
        <div ref={scrollRef} style={{ flex:1, overflowY:'auto', display:'flex', flexDirection:'column', gap:'12px', padding: isMobile ? '0 16px' : '0', paddingBottom:'12px' }}>
          {messages.map((m, i) => (
            <div key={i} style={{ display:'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
              <div style={{
                maxWidth: '80%',
                padding:'12px 16px',
                borderRadius: m.role === 'user' ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                background: m.role === 'user' ? 'var(--text-hero)' : 'var(--surface)',
                color: m.role === 'user' ? '#fff' : 'var(--text-body)',
                border: m.role === 'user' ? 'none' : '1.5px solid var(--border)',
                fontSize:'14px',
                lineHeight:'1.6',
                whiteSpace:'pre-line',
              }}>
                {formatReply(m.text)}
              </div>
            </div>
          ))}
          {sending && (
            <div style={{ display:'flex', justifyContent:'flex-start' }}>
              <div style={{ padding:'12px 16px', borderRadius:'18px 18px 18px 4px', background:'var(--surface)', border:'1.5px solid var(--border)', display:'flex', gap:'4px' }}>
                {[0,1,2].map(i => (
                  <span key={i} style={{ width:'6px', height:'6px', borderRadius:'50%', background:'var(--text-muted)', opacity:0.5, animation:`gl-bounce 1.2s ${i*0.15}s infinite` }} />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Suggestions — only show before the conversation gets going */}
        {messages.length === 1 && (
          <div style={{ display:'flex', flexWrap:'wrap', gap:'8px', padding: isMobile ? '12px 16px' : '12px 0' }}>
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => sendMessage(s)} style={{
                padding:'8px 14px', borderRadius:'50px', border:'1.5px solid var(--border)',
                background:'var(--pill)', color:'var(--accent)', fontSize:'12px', fontWeight:'600',
                cursor:'pointer', fontFamily:"'DM Sans',sans-serif",
              }}>
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <form onSubmit={handleSubmit} style={{ display:'flex', gap:'8px', padding: isMobile ? '12px 16px' : '12px 0 0' }}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a message..."
            disabled={sending}
            style={{
              flex:1, padding:'14px 18px', borderRadius:'50px',
              border:'1.5px solid var(--border)', background:'var(--surface)',
              color:'var(--text-hero)', fontSize:'14px', outline:'none',
              fontFamily:"'DM Sans',sans-serif",
            }}
          />
          <button type="submit" disabled={sending || !input.trim()} style={{
            width:'48px', height:'48px', borderRadius:'50%', border:'none',
            background:'var(--text-hero)', color:'#fff', display:'flex',
            alignItems:'center', justifyContent:'center', cursor: sending ? 'default' : 'pointer',
            opacity: sending || !input.trim() ? 0.5 : 1, flexShrink:0,
          }}>
            <Send size={18} />
          </button>
        </form>

      </div>

      <style>{`
        @keyframes gl-bounce {
          0%, 60%, 100% { transform: translateY(0); }
          30% { transform: translateY(-4px); }
        }
      `}</style>
    </div>
  )
}

export default Chatbot
