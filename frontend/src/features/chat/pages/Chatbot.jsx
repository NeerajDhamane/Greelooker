import { useEffect, useState } from 'react'
import Sidebar from '../../../components/Sidebar'
import ChatPanel from '../components/ChatPanel'

const Chatbot = () => {
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768)
  useEffect(() => {
    const resize = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  return (
    <div style={{ display:'flex', height:'100vh', overflow:'hidden', background:'var(--bg)' }}>
      <Sidebar />
      <div style={{ flex:1, minWidth:0, display:'flex', flexDirection:'column', maxWidth:isMobile ? '100%' : '760px',
        margin:isMobile ? 0 : '0 auto', width:'100%', padding:isMobile ? '20px 16px 80px' : '32px 24px' }}>
        <header style={{ paddingBottom:'20px' }}>
          <p style={{ fontSize:'11px', fontWeight:'700', letterSpacing:'0.14em', textTransform:'uppercase', color:'var(--accent)', marginBottom:'6px' }}>💬 Plant Assistant</p>
          <h1 style={{ fontFamily:"'Playfair Display', serif", fontSize:isMobile ? '22px' : '28px', color:'var(--text-hero)', margin:0 }}>Ask me anything</h1>
        </header>
        <ChatPanel />
      </div>
    </div>
  )
}

export default Chatbot
