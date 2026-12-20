import {useState} from 'react'
import {History, Pencil, Trash2} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../../api/client'
import {actionLabel,collectionChanged,errorMessage,plantName,timeLabel,useCareResource} from '../care-api'
import CareDialog from './CareDialog'
import CareLogForm from './CareLogForm'

export default function CareHistory({plants,selected,onSelect,title='Care history'}){
  const [cursor,setCursor]=useState(null)
  const [editing,setEditing]=useState(null)
  const [busy,setBusy]=useState(null)
  const params=new URLSearchParams({limit:'20'})
  if(selected)params.set('plantId',selected)
  if(cursor){params.set('before',cursor.cursorAt||cursor.logged_at);params.set('beforeId',cursor.id)}
  const resource=useCareResource('/users/care-log?'+params)
  const logs=Array.isArray(resource.data)?resource.data:[]
  const remove=async log=>{
    if(!window.confirm('Delete this care entry? The next scheduled care date may change.'))return
    setBusy(log.id)
    try{await api.delete('/users/care-log/'+log.id,{params:{revision:log.revision}});collectionChanged();toast.success('Care entry removed')}
    catch(error){toast.error(errorMessage(error))}
    finally{setBusy(null)}
  }
  return <section className="care-panel" aria-label={title}>
    <div className="care-section-heading"><div><h2><History size={19}/> {title}</h2><p>See completed care, observations and past dates.</p></div>
      <label className="care-history-filter">Plant<select value={selected||''} onChange={e=>{setCursor(null);onSelect(e.target.value)}}>
        <option value="">All plants</option>{plants.map(plant=><option key={plant.id} value={plant.id}>{plantName(plant)} · {plant.room}</option>)}
      </select></label>
    </div>
    {resource.loading&&<p role="status">Loading care history…</p>}
    {resource.error&&<p role="alert" className="care-error">{resource.error} <button className="care-button secondary" onClick={collectionChanged}>Retry</button></p>}
    {!resource.loading&&!logs.length&&!resource.error&&<p className="care-empty">No care entries yet. Record an action from your plant card.</p>}
    <div className="care-history-list">
      {logs.map(log=><article key={log.id} className="care-history-row">
        <div><strong>{actionLabel(log.action,true)} · {log.nickname||log.plant_name}</strong><small>{timeLabel(log.logged_at)}{log.room?' · '+log.room:''}</small>{log.note&&<p>{log.note}</p>}</div>
        <div className="care-history-actions">
          <button type="button" className="care-icon-button" aria-label={'Edit care entry '+log.id} onClick={()=>setEditing(log)}><Pencil size={17}/></button>
          <button type="button" className="care-icon-button danger" disabled={busy===log.id} aria-label={'Delete care entry '+log.id} onClick={()=>void remove(log)}><Trash2 size={17}/></button>
        </div>
      </article>)}
    </div>
    <div className="care-actions">{cursor&&<button type="button" className="care-button secondary" onClick={()=>setCursor(null)}>Newest entries</button>}{logs.length===20&&<button type="button" className="care-button secondary" onClick={()=>setCursor(logs.at(-1))}>Older entries</button>}</div>
    {editing&&<CareDialog title="Edit care entry" onClose={()=>setEditing(null)}><CareLogForm entry={editing} onSaved={()=>setEditing(null)}/></CareDialog>}
  </section>
}
