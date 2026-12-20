import { useState } from 'react'
import api from '../../../api/client'
import toast from 'react-hot-toast'

export default function RecommendationFeedback({ plant }) {
  const requestId = plant.recommendationRequestId
  const storageKey = `gl_feedback_${requestId}_${plant.id}`
  const [vote,setVote] = useState(() => {
    try { return Number(sessionStorage.getItem(storageKey)) || 0 } catch { return 0 }
  })
  const [saving,setSaving] = useState(false)
  const submit = async value => {
    setSaving(true)
    try {
      const next = vote === value ? 0 : value
      await api.put('/recommend/feedback',{request_id:String(requestId),plant_id:plant.id,vote:next})
      setVote(next)
      try { sessionStorage.setItem(storageKey,String(next)) } catch { /* Storage is optional. */ }
    } catch { toast.error('Could not save your feedback. Please try again.') }
    finally { setSaving(false) }
  }
  if (!requestId) return null
  return <div style={{ display:'flex',flexWrap:'wrap',gap:6,alignItems:'center' }} aria-label={`Feedback for ${plant.name}`}>
    <span style={{ fontSize:12 }}>Was this helpful?</span>
    {[['Helpful',1],['Not helpful',-1]].map(([label,value]) => <button key={value} type="button" aria-label={`${label} for ${plant.name}`} aria-pressed={vote===value} disabled={saving} onClick={()=>submit(value)} style={{ border:'1px solid var(--border)',borderRadius:12,padding:'5px 8px',background:vote===value?'var(--pill)':'var(--surface)',color:'var(--text-body)',fontSize:12 }}>{label}</button>)}
  </div>
}
