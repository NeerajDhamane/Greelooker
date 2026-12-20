import {useState} from 'react'
import toast from 'react-hot-toast'
import api from '../../../api/client'
import {CARE_ACTIONS,collectionChanged,errorMessage,ROOMS} from '../care-api'

export default function PlantEditor({plant,onSaved}){
  const [room,setRoom]=useState(plant.room||'Living Room')
  const [nickname,setNickname]=useState(plant.nickname||'')
  const [notes,setNotes]=useState(plant.notes||'')
  const [schedules,setSchedules]=useState(()=>Object.fromEntries(CARE_ACTIONS.map(({value})=>{
    const schedule=plant.schedules?.find(item=>item.action===value)
    return [value,value==='watered'&&(!schedule||schedule.usesDefault)?'default':schedule?.intervalDays==null?'':String(schedule.intervalDays)]
  })))
  const [wateringMode,setWateringMode]=useState(schedules.watered==='default'?'default':schedules.watered===''?'off':'custom')
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const changeSchedule=(key,value)=>setSchedules(previous=>({...previous,[key]:value}))
  const save=async event=>{
    event.preventDefault();setSaving(true);setError('')
    try{
      const values=Object.fromEntries(Object.entries(schedules).map(([key,value])=>[key,value===''?null:Number(value)]))
      values.watered=wateringMode==='default'?'default':wateringMode==='off'?null:Number(schedules.watered)
      await api.put('/plants/user-plants/'+plant.id,{room,nickname,notes,revision:plant.revision??0,schedules:values})
      collectionChanged();toast.success('Plant details saved');onSaved()
    }catch(error){setError(errorMessage(error))}
    finally{setSaving(false)}
  }
  return <form className="care-form" onSubmit={save}>
    <label>Nickname (optional)<input value={nickname} maxLength={100} onChange={e=>setNickname(e.target.value)}/></label>
    <label>Room or location<input required value={room} maxLength={100} list="care-edit-rooms" onChange={e=>setRoom(e.target.value)}/></label>
    <datalist id="care-edit-rooms">{ROOMS.map(value=><option key={value}>{value}</option>)}</datalist>
    <label>Plant notes<textarea value={notes} maxLength={1000} rows={3} onChange={e=>setNotes(e.target.value)}/></label>
    <div className="care-divider"/>
    <h3>Care schedules</h3><p className="care-muted">Set the intervals that fit this plant. An empty optional schedule records care without setting a reminder.</p>
    <label>Watering schedule<select value={wateringMode} onChange={e=>{setWateringMode(e.target.value);if(e.target.value==='custom'&&schedules.watered==='default')changeSchedule('watered','')}}>
      <option value="default">Use species watering default</option><option value="custom">Custom interval</option><option value="off">No watering reminder</option>
    </select></label>
    {wateringMode==='custom'&&<label>Water every (days)<input type="number" min={1} max={3650} step={1} required value={schedules.watered} onChange={e=>changeSchedule('watered',e.target.value)}/></label>}
    {wateringMode==='default'&&<small className="care-muted">A verified catalog interval is used where available.</small>}
    <div className="care-form-grid">
      {CARE_ACTIONS.filter(item=>item.value!=='watered').map(item=><label key={item.value}>{item.label} every (days)<input type="number" min={1} max={3650} step={1} placeholder="Optional" value={schedules[item.value]} onChange={e=>changeSchedule(item.value,e.target.value)}/></label>)}
    </div>
    {error&&<p role="alert" className="care-error">{error}</p>}
    <button type="submit" className="care-button primary" disabled={saving}>{saving?'Saving…':'Save plant details'}</button>
  </form>
}
