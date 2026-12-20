import { useCallback, useEffect, useRef, useState } from 'react'
import { ChatContext } from './chat-context'
import api from '../../api/client'
import { identifyPlant } from '../care/photo-api'

const greeting = { id: 'welcome', role: 'bot', text: 'Hey! 🌿 I’m your plant assistant. Ask me about watering, light, your plants, or say "recommend a plant" to get a suggestion for your space.' }
const chatStorageKey = id => `gl_chat_${id}`

function readHistory(id) {
  if (id == null) return { messages: [greeting], flowState: null }
  try {
    const saved = JSON.parse(sessionStorage.getItem(chatStorageKey(id)))
    if (Array.isArray(saved?.messages) && saved.messages.length && saved.messages.every(m => typeof m.text === 'string' && ['user', 'bot'].includes(m.role))) return saved
  } catch { /* Storage may be unavailable or contain stale data. */ }
  return { messages: [greeting], flowState: null }
}

export const ChatProvider = ({ userId, children }) => {
  const [history, setHistory] = useState(() => readHistory(userId))
  const [sending, setSending] = useState(false)
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(false)
  const openRef = useRef(false)
  const busy = useRef(false)

  useEffect(() => {
    if (userId == null) return
    try { sessionStorage.setItem(chatStorageKey(userId), JSON.stringify(history)) } catch { /* Chat still works without storage. */ }
  }, [history, userId])

  const sendMessage = async (value) => {
    const message = value.trim()
    if (!message || busy.current) return
    busy.current = true
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    setHistory(prev => ({ ...prev, messages: [...prev.messages, { id, role: 'user', text: message }].slice(-100) }))
    setSending(true)
    try {
      const res = await api.post('/chat', { message, flowState: history.flowState })
      const { reply, flowState, recommendations } = res.data.data
      setHistory(prev => ({ flowState, messages: [...prev.messages, { id: `${id}-reply`, role: 'bot', text: reply, recommendations }].slice(-100) }))
      if (!openRef.current) setUnread(true)
    } catch (err) {
      setHistory(prev => ({ ...prev, messages: [...prev.messages, { id: `${id}-error`, role: 'bot', text: err.response?.data?.message || 'Sorry, something went wrong on my end. Try again in a moment.' }].slice(-100) }))
    } finally { busy.current = false; setSending(false) }
  }

  const sendPhoto = async file => {
    if (busy.current) return
    busy.current = true
    setSending(true)
    const id = `photo-${Date.now()}-${Math.random().toString(36).slice(2)}`
    setHistory(prev => ({ ...prev, messages: [...prev.messages, { id, role:'user', text:'Photo submitted for identification' }].slice(-100) }))
    try {
      const result = await identifyPlant(file)
      const identifications = result.predictions.map(plant => ({ ...plant, id: plant.plantId }))
      const text = result.status === 'identified'
        ? 'These are the possible matches. Select the plant that matches your photo before adding it.'
        : 'I could not confidently identify this plant. Try a clear photo of the leaves or flowers.'
      setHistory(prev => ({ ...prev, messages: [...prev.messages, { id: id+'-reply', role:'bot', text, identifications }].slice(-100) }))
      if (!openRef.current) setUnread(true)
    } catch (error) {
      setHistory(prev => ({ ...prev, messages: [...prev.messages, { id:id+'-error', role:'bot', text:error.response?.data?.message || 'Photo identification failed. Please try again.' }].slice(-100) }))
    } finally { busy.current = false; setSending(false) }
  }

  const markAdded = (messageId, plantId) => setHistory(prev => ({ ...prev, messages: prev.messages.map(message => message.id === messageId
    ? { ...message, added: [...(message.added || []), plantId] } : message) }))
  const show = useCallback(() => { openRef.current = true; setOpen(true); setUnread(false) }, [])
  const close = useCallback(() => { openRef.current = false; setOpen(false) }, [])
  return <ChatContext.Provider value={{ ...history, sending, sendMessage, sendPhoto, markAdded, open, show, close, unread }}>
    {children}
  </ChatContext.Provider>
}
