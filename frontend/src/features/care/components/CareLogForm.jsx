import {useRef,useState} from 'react'
import toast from 'react-hot-toast'
import api from '../../../api/client'
import {CARE_ACTIONS,collectionChanged,errorMessage,localDateTime} from '../care-api'

export default function CareLogForm({plant,entry,onSaved}){
  const [action,setAction]=useState(entry?.action&&CARE_ACTIONS.some(item=>item.value===entry.action)?entry.action:'watered')
  const [time,setTime]=useState(localDateTime(entry?.logged_at||new Date()))
  const [note,setNote]=useState(entry?.note||'')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const requestKey=useRef(crypto.randomUUID())
  const save=async event=>{
    event.preventDefault();setBusy(true);setError('')
    try{
      const payload={action,note,performed_at:entry&&time===localDateTime(entry.logged_at)?new Date(entry.logged_at).toISOString():new Date(time).toISOString()}
      if(entry)await api.put('/users/care-log/'+entry.id,{...payload,revision:entry.revision})
      else await api.post('/users/care-log',{...payload,user_plant_id:plant.id,request_key:requestKey.current})
      collectionChanged()
      toast.success(entry?'Care entry updated':'Care recorded')
      onSaved()
    }catch(error){setError(errorMessage(error))}
    finally{setBusy(false)}
  }
  return <form onSubmit={save} className="care-form">
    <label>Care action<select value={action} onChange={e=>setAction(e.target.value)}>{CARE_ACTIONS.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
    <label>When was it done?<input type="datetime-local" required max={localDateTime()} value={time} onChange={e=>setTime(e.target.value)}/></label>
    <label>Notes (optional)<textarea rows={3} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="What did you notice or do?"/></label>
    {error&&<p role="alert" className="care-error">{error}</p>}
    <button type="submit" className="care-button primary" disabled={busy}>{busy?'Saving…':entry?'Save care entry':'Record care'}</button>
  </form>
}
