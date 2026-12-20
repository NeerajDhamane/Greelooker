import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import api from '../../../api/client'

export default function AiConsent(){
  const [consent,setConsent]=useState(null)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    let active=true
    api.get('/users/ai-consent').then(({data})=>{
      if(active&&typeof data.data?.enabled==='boolean')setConsent(data.data)
    }).catch(()=>{if(active)setMessage('Could not load your privacy preference. Refresh to try again.')})
    return ()=>{active=false}
  },[])
  const save=async enabled=>{
    setSaving(true)
    setMessage('')
    try{
      const {data}=await api.put('/users/ai-consent',{enabled,noticeVersion:consent.noticeVersion})
      setConsent(data.data)
      setMessage(enabled?'AI learning enabled.':'AI learning disabled.')
    }catch{setMessage('Could not update your preference. Please try again.')}
    finally{setSaving(false)}
  }
  return <div style={{display:'grid',gap:12}}>
    <p>Help improve our local AI by allowing it to learn from your plant preferences, recommendation votes, collection additions and survival check-ins. When enabled, these signals can personalize your recommendations and contribute to future model training.</p>
    <label style={{display:'flex',alignItems:'center',gap:10}}>
      <input type="checkbox" checked={consent?.enabled===true} disabled={!consent||saving} onChange={event=>void save(event.target.checked)}/>
      Allow optional AI personalization and learning
    </label>
    <p>You can turn this off at any time. Plant recommendations, care tracking and photo identification remain available. Future training exports exclude your data after you withdraw.</p>
    <Link to="/privacy" style={{textDecoration:'underline'}}>Read how GreeLooker handles your data</Link>
    {message&&<p role="status">{message}</p>}
  </div>
}
