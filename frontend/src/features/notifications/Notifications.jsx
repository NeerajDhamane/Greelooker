import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {Bell} from 'lucide-react'
import api from '../../api/client'

export default function Notifications(){
  const [state,setState]=useState(null)
  const [before,setBefore]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    let active=true
    api.get('/notifications',{params:before?{before}:undefined}).then(response=>{
      if(active){setState(response.data.data);setError('')}
    }).catch(()=>{if(active)setError('Could not load notifications.')})
    return ()=>{active=false}
  },[before,revision])
  const mark=async id=>{
    setBusy(true);setError('')
    try{
      await api.put(id?'/notifications/'+id+'/read':'/notifications/read-all')
      setRevision(previous=>previous+1)
      window.dispatchEvent(new Event('gl-notifications-read'))
    }catch(err){setError(err.response?.data?.message||'Could not update notifications')}
    finally{setBusy(false)}
  }
  return <main style={{maxWidth:760,margin:'0 auto',padding:'76px 20px 100px',color:'var(--text-hero)'}}>
    <Link to="/dashboard">Dashboard</Link> · <Link to="/settings">Notification settings</Link>
    <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',justifyContent:'space-between'}}>
      <h1>Notifications {state?.unread>0&&<small style={{fontSize:14,color:'var(--accent)'}}>({state.unread} unread)</small>}</h1>
      <button type="button" disabled={busy||!state?.unread} onClick={()=>void mark(null)}>Mark all as read</button>
    </div>
    {!state&&!error&&<p role="status">Loading notifications…</p>}
    {error&&<p role="alert">{error}</p>}
    {state&&<>
      {!state.notifications.length&&<div style={{padding:28,border:'1px solid var(--border)',borderRadius:14,textAlign:'center'}}><Bell/><p>No notifications yet.</p></div>}
      {state.notifications.map(item=><article key={item.id} style={{padding:18,border:'1px solid var(--border)',borderRadius:14,background:item.readAt?'var(--surface)':'var(--pill)',marginBottom:12,display:'grid',gap:8}}>
        <strong>{item.title}</strong><small>{new Date(item.createdAt).toLocaleString('en-IN')}</small><p style={{margin:0}}>{item.body}</p>
        <div style={{display:'flex',gap:12,flexWrap:'wrap'}}><Link to={item.link}>View details</Link>{!item.readAt&&<button type="button" disabled={busy} onClick={()=>void mark(item.id)}>Mark as read</button>}</div>
      </article>)}
      <div style={{display:'flex',gap:12}}>{before&&<button onClick={()=>setBefore(null)}>Newest</button>}{state.next&&<button onClick={()=>setBefore(state.next)}>Older notifications</button>}</div>
    </>}
  </main>
}
