import {useState} from 'react'
import {Droplets,MapPin,Sprout,NotebookPen,Pencil,History,Trash2} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../../api/client'
import {actionLabel,collectionChanged,dateLabel,errorMessage,plantName} from '../care-api'

export default function PlantCard({plant,onEdit,onLog,onHistory}){
  const [busy,setBusy]=useState(false)
  const [imageFailed,setImageFailed]=useState(false)
  const survival=plant.survival
  const deceased=survival==='died'
  const schedules=plant.schedules||[]
  const water=schedules.find(item=>item.action==='watered')
  const due=schedules.filter(item=>['due','overdue'].includes(item.state))
  const checkIn=async status=>{
    setBusy(true)
    try{await api.put('/plants/user-plants/'+plant.id+'/check-in',{status});collectionChanged();toast.success('Plant check-in saved')}
    catch(error){toast.error(errorMessage(error))}
    finally{setBusy(false)}
  }
  const remove=async()=>{
    if(!window.confirm('Remove '+plantName(plant)+' from My Plants? Its care history will also be removed.'))return
    setBusy(true)
    try{await api.delete('/plants/user-plants/'+plant.id);collectionChanged();toast.success('Plant removed')}
    catch(error){toast.error(errorMessage(error))}
    finally{setBusy(false)}
  }
  return <article className="care-plant-card">
    <div className="care-card-heading">
      {plant.imageUrl&&!imageFailed?<img className="care-plant-image" src={plant.imageUrl} onError={()=>setImageFailed(true)} alt="" loading="lazy"/>:<div className="care-plant-symbol"><Sprout size={29}/></div>}
      <div className="care-plant-title"><h3>{plantName(plant)}</h3>{plant.nickname&&<small>{plant.name}</small>}<span className="care-room"><MapPin size={14}/>{plant.room||'Location not set'}</span></div>
      <span className={'care-badge '+(deceased?'muted':due.length?'warning':'')}>{deceased?'Plant died':due.length?due.length+' due':schedules.some(item=>item.intervalDays)?'On schedule':'Unscheduled'}</span>
    </div>
    {plant.scientificName&&<p className="care-scientific">{plant.scientificName}</p>}
    {!deceased&&<div className="care-schedule-water"><Droplets size={18}/><div><strong>{water?.careText||plant.careText||'Watering schedule not set'}</strong>{water?.lastPerformedAt&&<small>Last watered {dateLabel(water.lastPerformedAt)}</small>}</div></div>}
    {!deceased&&schedules.filter(item=>item.action!=='watered'&&item.intervalDays!==null).map(item=><div className="care-schedule-row" key={item.action}><span>{actionLabel(item.action)}</span><small>{item.careText}</small></div>)}
    {plant.notes&&<p className="care-plant-note">{plant.notes}</p>}
    <div className="care-card-actions">
      <button type="button" className="care-button primary" disabled={deceased} onClick={()=>onLog(plant)}><NotebookPen size={16}/> Log care</button>
      <button type="button" className="care-button secondary" onClick={()=>onEdit(plant)}><Pencil size={15}/> Edit</button>
      <button type="button" className="care-button secondary" onClick={()=>onHistory(plant)}><History size={15}/> History</button>
    </div>
    {plant.checkInDue&&<div className="care-checkin">
      <small>30-day check-in</small>
      <button type="button" aria-pressed={survival==='alive'} disabled={busy} onClick={()=>void checkIn('alive')}>Yes, alive</button>
      <button type="button" aria-pressed={survival==='died'} disabled={busy} onClick={()=>void checkIn('died')}>Plant died</button>
    </div>}
    <button type="button" className="care-remove" disabled={busy} onClick={()=>void remove()}><Trash2 size={14}/> Remove plant</button>
  </article>
}
