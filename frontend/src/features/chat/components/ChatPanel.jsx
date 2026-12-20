import { useEffect, useRef, useState } from 'react'
import { Send, Paperclip, Camera } from 'lucide-react'
import { useChat } from '../useChat'
import RecommendationAction from './RecommendationAction'
import { PHOTO_TYPES } from '../../care/photo-api'

const suggestions = ["What's due today?", 'Recommend a plant', 'How often should I water?', 'My leaves are turning yellow']

function formatReply(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => part.startsWith('**') && part.endsWith('**')
    ? <strong key={index}>{part.slice(2, -2)}</strong> : part)
}

const ChatPanel = ({ compact = false }) => {
  const { messages, sending, sendMessage, sendPhoto } = useChat()
  const [input, setInput] = useState('')
  const [photo, setPhoto] = useState(null)
  const [photoError, setPhotoError] = useState('')
  const fileRef = useRef(null)
  const cameraRef = useRef(null)
  useEffect(() => {
    if (!photo) return
    return () => URL.revokeObjectURL(photo.preview)
  }, [photo])
  const choosePhoto = event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!PHOTO_TYPES.includes(file.type) || file.size > 5*1024*1024) {
      setPhotoError('Choose a JPEG, PNG or WebP photo up to 5 MB.')
      return
    }
    setPhotoError('')
    setPhoto({file,preview:URL.createObjectURL(file)})
  }
  const scrollRef = useRef(null)
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, sending])
  const send = value => {
    if (!value.trim() || sending) return
    setInput('')
    void sendMessage(value)
  }
  return (
    <div style={{ display:'flex', flexDirection:'column', flex:1, minHeight:0, gap:'8px' }}>
      <div ref={scrollRef} role="log" aria-live="polite" aria-label="Chat messages"
        style={{ flex:1, overflowY:'auto', display:'flex', flexDirection:'column', gap:'12px', paddingBottom:'12px' }}>
        {messages.map(message => (
          <div key={message.id} style={{ display:'flex', justifyContent: message.role === 'user' ? 'flex-end' : 'flex-start' }}>
            <div style={{ maxWidth:'85%', padding:'12px 16px',
              borderRadius: message.role === 'user' ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
              background: message.role === 'user' ? 'var(--text-hero)' : 'var(--surface)',
              color: message.role === 'user' ? '#fff' : 'var(--text-body)',
              border: message.role === 'user' ? 'none' : '1.5px solid var(--border)',
              fontSize:'14px', lineHeight:'1.6', whiteSpace:'pre-line' }}>
              {formatReply(message.text)}
              {message.identifications?.map(plant => <RecommendationAction key={plant.scientificName} plant={plant} messageId={message.id} added={message.added?.includes(plant.id)} />)}
              {message.recommendations?.map(plant => <RecommendationAction key={plant.id} plant={plant} messageId={message.id} added={message.added?.includes(plant.id)} />)}
            </div>
          </div>
        ))}
        {sending && <div role="status" style={{ color:'var(--text-muted)', fontSize:'13px' }}>Plant Assistant is typingâ€¦</div>}
      </div>
      {messages.length === 1 && <div style={{ display:'flex', flexWrap:'wrap', gap:'8px' }}>
        {suggestions.map(suggestion => <button key={suggestion} onClick={() => send(suggestion)} style={{
          padding:'8px 14px', borderRadius:'50px', border:'1.5px solid var(--border)', background:'var(--pill)',
          color:'var(--accent)', fontSize:'12px', fontWeight:'600', cursor:'pointer',
        }}>{suggestion}</button>)}
      </div>}
      {photoError && <p role="alert">{photoError}</p>}
      {photo && <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
        <img src={photo.preview} alt="Selected plant photo" style={{width:76,height:76,objectFit:'cover',borderRadius:8}} />
        <button type="button" disabled={sending} onClick={() => { void sendPhoto(photo.file); setPhoto(null) }}>Send photo</button>
        <button type="button" onClick={() => setPhoto(null)}>Remove photo</button>
      </div>}
      <input hidden ref={fileRef} type="file" accept={PHOTO_TYPES.join(',')} onChange={choosePhoto} />
      <input hidden ref={cameraRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={choosePhoto} />
      <form onSubmit={event => { event.preventDefault(); send(input) }} style={{ display:'flex', gap:'8px', paddingTop:'4px' }}>
        <button type="button" aria-label="Attach plant photo" disabled={sending} onClick={() => fileRef.current?.click()}><Paperclip size={18} /></button>
        <button type="button" aria-label="Take plant photo" disabled={sending} onClick={() => cameraRef.current?.click()}><Camera size={18} /></button>
        <input aria-label="Chat message" value={input} onChange={event => setInput(event.target.value)}
          placeholder="Type a message..." maxLength={500} disabled={sending} style={{ flex:1, minWidth:0, padding:'12px 16px',
            borderRadius:'50px', border:'1.5px solid var(--border)', background:'var(--surface)', color:'var(--text-hero)', fontSize:'14px' }} />
        <button type="submit" aria-label="Send message" disabled={sending || !input.trim()} style={{ width:'44px', height:'44px',
          borderRadius:'50%', border:'none', background:'var(--text-hero)', color:'#fff', display:'grid', placeItems:'center',
          opacity: sending || !input.trim() ? 0.5 : 1, cursor:'pointer', flexShrink:0 }}><Send size={18} /></button>
      </form>
      {compact && <small style={{ color:'var(--text-muted)' }}>Plant care assistant</small>}
    </div>
  )
}

export default ChatPanel
