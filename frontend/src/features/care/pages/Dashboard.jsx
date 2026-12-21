import {useState} from 'react'
import {Link} from 'react-router-dom'
import {CheckCircle2,ChevronRight,Sprout} from 'lucide-react'
import toast from 'react-hot-toast'
import Sidebar from '../../../components/Sidebar'
import {useAuth} from '../../auth/useAuth'
import api from '../../../api/client'
import PhotoIdentifier from '../components/PhotoIdentifier'
import {actionLabel,collectionChanged,errorMessage,plantName,timeLabel,useCareResource} from '../care-api'
import '../care.css'

export default function Dashboard(){
  const {user}=useAuth()
  const collection=useCareResource('/plants/user-plants/me')
  const care=useCareResource('/users/care-tasks')
  const history=useCareResource('/users/care-log?limit=5')
  const [busy,setBusy]=useState({})
  const [seasonalOpen,setSeasonalOpen]=useState(false)
  const plants=Array.isArray(collection.data)?collection.data:[]
  const tasks=Array.isArray(care.data)?care.data:[]
  const logs=Array.isArray(history.data)?history.data:[]
  const complete=async task=>{
    const action=task.action||'watered'
    const key=task.userPlantId+'-'+action+'-'+Date.parse(task.dueAt)
    setBusy(previous=>({...previous,[key]:true}))
    try{
      await api.post('/users/care-log',{user_plant_id:task.userPlantId,action,expected_due_at:task.dueAt,request_key:'task-'+key})
      toast.success(actionLabel(action,true)+' '+(task.nickname||task.name));collectionChanged()
    }catch(error){toast.error(errorMessage(error));collectionChanged()}
    finally{setBusy(previous=>({...previous,[key]:false}))}
  }
  const now=new Date()
  const hour=now.getHours()
  const greeting=hour<12?'Good morning':hour<17?'Good afternoon':'Good evening'
  const scheduled=plants.filter(plant=>plant.survival!=='died'&&plant.schedules?.some(item=>item.intervalDays)).length
  return <div className="care-shell">
    <Sidebar/>
    <main className="care-main">
      <header className="care-page-heading"><div><h1>{greeting}, {user?.name||'gardener'} 🌿</h1><p>{now.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})}</p></div><Link to="/myplants" className="care-button primary">Manage plants <ChevronRight size={18}/></Link></header>
      <section aria-label="Seasonal plant care">
        <p className="care-original-label">🌦️ This month</p>
        <div className="care-seasonal">
          <button type="button" aria-expanded={seasonalOpen} onClick={()=>setSeasonalOpen(value=>!value)}><span>{now.toLocaleDateString('en-IN',{month:'long'})}</span> Seasonal plant care <span>{seasonalOpen?'▲':'▼'}</span></button>
          {seasonalOpen&&<div><p>Check the soil and light conditions for each plant before changing its routine.</p><Link to="/myplants">Review your individual care schedules</Link></div>}
        </div>
      </section>
      <div className="care-metrics care-original-metrics">
        <div><span>🌿</span><strong>{collection.loading?'—':plants.length}</strong><span>My plants</span></div>
        <div><span>💧</span><strong>{care.loading?'—':tasks.length}</strong><span>Due care tasks</span></div>
        <div><span>✅</span><strong>{collection.loading?'—':scheduled}</strong><span>Plants with schedules</span></div>
      </div>
      <section className="care-panel" aria-label="Care tasks">
        <div className="care-section-heading"><div><h2>Care tasks</h2><p>Due actions from your individual care schedules.</p></div><Link to="/myplants">Manage schedules</Link></div>
        {care.loading&&<p role="status">Loading care tasks…</p>}
        {care.error&&<p role="alert" className="care-error">{care.error} <button className="care-button secondary" onClick={collectionChanged}>Retry</button></p>}
        {!care.loading&&!care.error&&!tasks.length&&<div className="care-empty"><CheckCircle2 size={32}/><strong>No scheduled care tasks due</strong><p>Log care any time from My Plants.</p></div>}
        <div className="care-task-list">
          {tasks.map(task=>{
            const action=task.action||'watered'
            const key=task.userPlantId+'-'+action+'-'+Date.parse(task.dueAt)
            return <article key={key} className="care-task-row">
              <div><strong>{actionLabel(action)} {task.nickname||task.name}</strong><small>{task.room} · {task.daysOverdue>0?task.daysOverdue+'d overdue':'Due today'}</small></div>
              <button type="button" aria-label={'Complete '+actionLabel(action)+' for '+(task.nickname||task.name)} disabled={busy[key]} className="care-button primary" onClick={()=>void complete(task)}>{busy[key]?'Saving…':'Complete'}</button>
            </article>
          })}
        </div>
      </section>
      <section className="care-panel"><div className="care-section-heading"><div><h2>Your collection</h2><p>Latest plants in your space.</p></div><Link to="/myplants">View all</Link></div>
        {collection.error&&<p role="alert" className="care-error">{collection.error}</p>}
        {collection.loading&&<p role="status">Loading plants…</p>}
        {!collection.loading&&!collection.error&&!plants.length&&<p className="care-empty">Your collection is empty. <Link to="/myplants">Add a plant</Link></p>}
        <div className="care-mini-grid">{plants.slice(0,6).map(plant=><Link className="care-mini-plant" to="/myplants" key={plant.id}><Sprout size={25}/><div><strong>{plantName(plant)}</strong><small>{plant.room} · {plant.careText}</small></div><ChevronRight size={17}/></Link>)}</div>
      </section>
      <section className="care-panel"><div className="care-section-heading"><div><h2>Recent care</h2><p>See the actions you recorded.</p></div><Link to="/myplants">Care history</Link></div>
        {history.error&&<p role="alert" className="care-error">{history.error}</p>}
        {!history.loading&&!history.error&&!logs.length&&<p className="care-empty">No care entries yet.</p>}
        {logs.map(log=><div className="care-history-row" key={log.id}><div><strong>{actionLabel(log.action,true)} · {log.nickname||log.plant_name}</strong><small>{timeLabel(log.logged_at)}</small></div></div>)}
      </section>
      <PhotoIdentifier/>
    </main>
  </div>
}
